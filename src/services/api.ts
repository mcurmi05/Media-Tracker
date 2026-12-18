import type {
  MediaType,
  NormalizedBook,
  NormalizedMediaListItem,
  SearchResult,
} from "../types/media";

// Thin client wrappers around the /api/tmdb serverless proxy. The TMDB key
// lives only on the server; the proxy maps TMDB responses into the app's
// internal movie_object shape, so callers get the same shape as before.

const API = "/api/tmdb";
const HARDCOVER_API = "/api/hardcover";

async function requestJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  const body = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(body?.error || `Request failed (${response.status})`);
  }
  return body;
}

// A failed proxy call answers with an { error } object, not a list. Returning
// that would cache it as the trending data and break every caller that expects
// an array, so only an actual array counts as a result.
const getTrending = async (action: string) => {
  try {
    const response = await fetch(`${API}?action=${action}`);
    const body = await response.json();
    if (!response.ok || !Array.isArray(body)) {
      throw new Error(body?.error || `Request failed (${response.status})`);
    }
    return body;
  } catch (error) {
    console.error(error);
  }
};

export const getPopularMovies = () => getTrending("trending-movies");

export const getPopularTV = () => getTrending("trending-tv");

export const searchMovies = async (
  query: string,
  mediaType?: MediaType,
): Promise<NormalizedMediaListItem[]> => {
  try {
    const typeParam = mediaType
      ? `&mediaType=${encodeURIComponent(mediaType)}`
      : "";
    const results = await requestJson<{
      results: NormalizedMediaListItem[];
    }>(
      `${API}?action=search&query=${encodeURIComponent(query)}${typeParam}`,
    );
    return results.results;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const searchMoviesFIRSTFIVEONLY = async (
  query: string,
  mediaType?: MediaType,
): Promise<NormalizedMediaListItem[]> => {
  try {
    const typeParam = mediaType
      ? `&mediaType=${encodeURIComponent(mediaType)}`
      : "";
    const results = await requestJson<{
      results: NormalizedMediaListItem[];
    }>(
      `${API}?action=search&query=${encodeURIComponent(query)}${typeParam}`,
    );
    return (results.results || []).slice(0, 5);
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// People (directors/actors/writers) search. Person hits carry a `person_id`
// so callers can tell them apart from title results.
export const searchPeople = async (query: string) => {
  try {
    const results = await requestJson<{ results: unknown[] }>(
      `${API}?action=search&query=${encodeURIComponent(query)}&mediaType=person`,
    );
    return results.results || [];
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const searchPeopleFIRSTFIVEONLY = async (query: string) => {
  const results = await searchPeople(query);
  return results.slice(0, 5);
};

// Full person page: bio + credits grouped as knownFor / acting / crewByDept.
export const getPersonById = async (personId: string | number) => {
  const response = await fetch(
    `${API}?action=person&personId=${encodeURIComponent(personId)}`,
  );
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
};

export const searchBooksHardcover = async (
  query: string,
): Promise<NormalizedBook[]> => {
  const data = await requestJson<{ results: NormalizedBook[] }>(
    `${HARDCOVER_API}?action=search&query=${encodeURIComponent(query)}`,
  );
  return data.results || [];
};

export const searchBooksHardcoverFIRSTFIVEONLY = async (
  query: string,
): Promise<NormalizedBook[]> => {
  const data = await requestJson<{ results: NormalizedBook[] }>(
    `${HARDCOVER_API}?action=search&query=${encodeURIComponent(query)}&limit=5`,
  );
  return (data.results || []).slice(0, 5);
};

function normalizedTitle(item: { title?: string; primaryTitle?: string }) {
  return String(item.title || item.primaryTitle || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function combinedMatchScore(item: SearchResult, query: string) {
  const title = normalizedTitle(item);
  const target = normalizedTitle({ title: query });
  if (!title || !target) return 0;
  // Log-scaled prominence (TMDB vote count / Hardcover reader count) breaks
  // ties within a match tier, so "interstellar" ranks the Nolan film above
  // the same-named book instead of deferring to group order.
  const votes =
    ("numVotes" in item ? item.numVotes : null) ??
    ("users_count" in item ? item.users_count : null) ??
    0;
  const prominence = Math.log10((votes || 0) + 1);
  let base = 0;
  if (title === target) base = 100;
  else if (title.startsWith(target)) base = 70;
  else if (title.includes(target)) base = 50;
  else {
    const words = target.split(" ");
    const titleWords = new Set(title.split(" "));
    base = words.reduce(
      (score, word) => score + (titleWords.has(word) ? 10 : 0),
      0,
    );
  }
  return base ? base + prominence : 0;
}

export function combineSearchResults(
  query: string,
  ...groups: SearchResult[][]
): SearchResult[] {
  return groups
    .flatMap((items, groupIndex) =>
      (items || []).map((item, resultIndex) => ({
        item,
        score:
          combinedMatchScore(item, query) -
          resultIndex * 0.01 -
          groupIndex * 0.0001,
      })),
    )
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}

export const getBookByHardcoverId = async (
  hardcoverId: string | number,
): Promise<NormalizedBook> =>
  requestJson<NormalizedBook>(
    `${HARDCOVER_API}?action=book&id=${encodeURIComponent(hardcoverId)}`,
  );

// Fetch a full title by TMDB id + media type ("movie" | "tv"). Returns the
// complete movie_object including the resolved IMDb id (tconst).
// Title details are big (TV pulls every season) and the same title gets asked
// for by many cards at once, so share one request per title and keep the
// result for a while. Failures aren't cached.
const TITLE_TTL_MS = 10 * 60 * 1000;
const titleCache = new Map<string, { at: number; promise: Promise<any> }>();

export const getMovieById = (
  mediaType: MediaType,
  tmdbId: string | number,
) => {
  const key = `${mediaType}:${tmdbId}`;
  const hit = titleCache.get(key);
  if (hit && Date.now() - hit.at < TITLE_TTL_MS) return hit.promise;

  const promise = fetch(
    `${API}?action=title&mediaType=${encodeURIComponent(
      mediaType,
    )}&tmdbId=${encodeURIComponent(tmdbId)}`,
  )
    .then((response) => {
      if (!response.ok) throw new Error(`title ${key}: ${response.status}`);
      return response.json();
    })
    .catch((error) => {
      titleCache.delete(key);
      console.error(error);
      return undefined;
    });
  titleCache.set(key, { at: Date.now(), promise });
  return promise;
};

// Poster options for a title, for the log poster picker. Returns [{ thumb, full }].
export const getTitleImages = async (
  mediaType: MediaType,
  tmdbId: string | number,
) => {
  try {
    const response = await fetch(
      `${API}?action=images&mediaType=${encodeURIComponent(
        mediaType,
      )}&tmdbId=${encodeURIComponent(tmdbId)}`,
    );
    if (!response.ok) return [];
    return await response.json();
  } catch (error) {
    console.error(error);
    return [];
  }
};

// Backdrop art (wide stills) for a title, for the media details collage.
// Returns [{ thumb, full }]. Not stored - fetched fresh when a page opens.
export const getTitleArt = async (
  mediaType: MediaType,
  tmdbId: string | number,
) => {
  try {
    const response = await fetch(
      `${API}?action=art&mediaType=${encodeURIComponent(
        mediaType,
      )}&tmdbId=${encodeURIComponent(tmdbId)}`,
    );
    if (!response.ok) return [];
    return await response.json();
  } catch (error) {
    console.error(error);
    return [];
  }
};

// TMDB recommendations for a title. Returns minimal movie_objects (same shape
// as trending list items). Used on the media details page and aggregated on the
// home page.
// Recommendations per title, shared for the session (Home's "Picked for you"
// asks for the same seeds every visit). Failures aren't cached.
const recCache = new Map<string, Promise<any[]>>();

export const getRecommendations = (
  mediaType: MediaType,
  tmdbId: string | number,
) => {
  const key = `${mediaType}:${tmdbId}`;
  const hit = recCache.get(key);
  if (hit) return hit;
  const promise = fetch(
    `${API}?action=recommendations&mediaType=${encodeURIComponent(
      mediaType,
    )}&tmdbId=${encodeURIComponent(tmdbId)}`,
  )
    .then((response) => {
      if (!response.ok) throw new Error(`recs ${key}: ${response.status}`);
      return response.json();
    })
    .catch((error) => {
      recCache.delete(key);
      console.error(error);
      return [];
    });
  recCache.set(key, promise);
  return promise;
};

// Cover options for a book (Hardcover editions). Returns [{ thumb, full }].
export const getBookCovers = async (hardcoverId: string | number) => {
  try {
    const response = await fetch(
      `${HARDCOVER_API}?action=covers&id=${encodeURIComponent(hardcoverId)}`,
    );
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data?.results) ? data.results : [];
  } catch (error) {
    console.error(error);
    return [];
  }
};

// Resolve { tmdb_id, media_type } from an IMDb tconst (legacy/back-compat
// paths and the backfill). Returns null if TMDB has no match.
export const findByImdbId = async (imdbId: string) => {
  try {
    const response = await fetch(
      `${API}?action=find&imdbId=${encodeURIComponent(imdbId)}`,
    );
    return await response.json();
  } catch (error) {
    console.error(error);
  }
};
