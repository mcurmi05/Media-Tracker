// Builds the "universe" magic lists draw from: every movie/TV title and book
// the user has logged, rated or watchlisted/TBR'd, de-duped, with the fields
// the rule engine filters on. This is what keeps magic lists bounded — they
// can only ever contain titles already in the user's library.

import { useEffect, useMemo, useState } from "react";
import { supabase } from "../services/supabase-client";
import { useLogs } from "../contexts/UserLogsContext";
import { useRatings } from "../contexts/UserRatingsContext";
import { useWatchlist } from "../contexts/UserWatchlistContext";
import { useBookLogs } from "../contexts/UserBookLogsContext";
import { useBookRatings } from "../contexts/UserBookRatingsContext";
import { useBookTbr } from "../contexts/UserBookTbrContext";
import { useImdbRatings } from "../contexts/ImdbRatingsContext";
import { useLetterboxdRatings } from "../contexts/LetterboxdRatingsContext";
import { useGoodreadsRatings } from "../contexts/GoodreadsRatingsContext";
import {
  isTV,
  imdbRatingFor,
  letterboxdRatingFor,
  goodreadsRatingFor,
} from "../utils/mediaFilters";
import { getBookInfo } from "../utils/bookInfo";

export function useMagicLibrary() {
  const { userLogs, userLogsLoaded } = useLogs();
  const { userRatings, userRatingsLoaded } = useRatings();
  const { userWatchlist, userWatchlistLoaded } = useWatchlist();
  const { bookLogs, bookLogsLoaded } = useBookLogs();
  const { bookRatings, bookRatingsLoaded } = useBookRatings();
  const { userBookTbr, userBookTbrLoaded } = useBookTbr();
  const { ratings: imdbTable } = useImdbRatings();
  const { ratings: lbTable } = useLetterboxdRatings();
  const { ratings: grTable } = useGoodreadsRatings();

  const ready =
    userLogsLoaded &&
    userRatingsLoaded &&
    userWatchlistLoaded &&
    bookLogsLoaded &&
    bookRatingsLoaded &&
    userBookTbrLoaded;

  const universe = useMemo(() => {
    // movies/tv keyed by media_type:tmdb_id, books by hardcover/goodreads/title
    const map = new Map();

    const upsertMovie = (mo, flag, myRating = null) => {
      if (!mo || mo.tmdb_id == null) return;
      const key = `${mo.media_type}:${mo.tmdb_id}`;
      let entry = map.get(key);
      if (!entry) {
        entry = {
          kind: isTV(mo) ? "tv" : "movie",
          mo,
          book: null,
          title: mo.primaryTitle || "",
          flags: { logged: false, rated: false, watchlisted: false },
          myRating: null,
          imdb: imdbRatingFor(imdbTable, mo),
          letterboxd: letterboxdRatingFor(lbTable, mo),
          goodreads: null,
          year: Number(mo.startYear) || null,
          directors: [
            ...(mo.directors || []),
            ...(mo.creators || []),
          ].map((p) => ({ name: p?.fullName || "", id: p?.person_id ?? null })),
          cast: (mo.cast || []).map((p) => ({
            name: p?.fullName || "",
            id: p?.person_id ?? null,
          })),
          author: null,
          genres: mo.interests || [],
        };
        map.set(key, entry);
      } else if ((mo.cast || []).length > (entry.mo.cast || []).length) {
        // Prefer the richest movie_object we've seen (logs/ratings store the
        // full one; watchlist rows can be slimmer) — and recompute the fields
        // derived from it.
        entry.mo = mo;
        entry.imdb = imdbRatingFor(imdbTable, mo);
        entry.letterboxd = letterboxdRatingFor(lbTable, mo);
        entry.directors = [...(mo.directors || []), ...(mo.creators || [])].map(
          (p) => ({ name: p?.fullName || "", id: p?.person_id ?? null }),
        );
        entry.cast = (mo.cast || []).map((p) => ({
          name: p?.fullName || "",
          id: p?.person_id ?? null,
        }));
        entry.genres = mo.interests || [];
      }
      entry.flags[flag] = true;
      if (myRating != null) entry.myRating = Number(myRating);
    };

    const upsertBook = (row, flag, myRating = null) => {
      const b = getBookInfo(row);
      if (!b.title) return;
      const key = `book:${b.hardcover_id || b.goodreads_link || `${b.title}:${b.author}`}`;
      let entry = map.get(key);
      if (!entry) {
        entry = {
          kind: "book",
          mo: null,
          book: row.book_entries || b,
          title: b.title,
          flags: { logged: false, rated: false, watchlisted: false },
          myRating: null,
          imdb: null,
          letterboxd: null,
          goodreads: goodreadsRatingFor(grTable, row),
          year: Number(b.release_year) || null,
          directors: [],
          cast: [],
          author: b.author || null,
          genres: [],
        };
        map.set(key, entry);
      }
      entry.flags[flag] = true;
      if (myRating != null) entry.myRating = Number(myRating);
    };

    userLogs.forEach((l) => upsertMovie(l.movie_object, "logged"));
    userRatings.forEach((r) => upsertMovie(r.movie_object, "rated", r.rating));
    userWatchlist.forEach((w) => upsertMovie(w.movie_object, "watchlisted"));
    bookLogs.forEach((l) => upsertBook(l, "logged"));
    bookRatings.forEach((r) => upsertBook(r, "rated", r.book_rating));
    userBookTbr.forEach((t) => upsertBook(t, "watchlisted"));

    return Array.from(map.values());
  }, [
    userLogs,
    userRatings,
    userWatchlist,
    bookLogs,
    bookRatings,
    userBookTbr,
    imdbTable,
    lbTable,
    grTable,
  ]);

  // Library rows only carry the top 3 cast (see SLIM_ENTRY_JOIN), so the full
  // cast for "Cast contains" rules is fetched here, once per session.
  const [castVersion, setCastVersion] = useState(0);
  const movieKeys = useMemo(
    () =>
      universe
        .filter((e) => e.mo && e.mo.tmdb_id != null)
        .map((e) => `${e.mo.media_type}:${e.mo.tmdb_id}`),
    [universe],
  );
  const missing = movieKeys.filter((k) => !castCache.has(k));
  const missingKey = missing.join(",");

  useEffect(() => {
    if (!ready || !missingKey) return;
    let cancelled = false;
    loadFullCast(missingKey.split(",")).then(() => {
      if (!cancelled) setCastVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, missingKey]);

  const fullUniverse = useMemo(
    () =>
      universe.map((e) => {
        const cast = e.mo && castCache.get(`${e.mo.media_type}:${e.mo.tmdb_id}`);
        return cast ? { ...e, cast } : e;
      }),
    // castVersion bumps when the cache fills in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [universe, castVersion],
  );

  return { universe: fullUniverse, ready: ready && missing.length === 0 };
}

// "media_type:tmdb_id" -> [{ name, id }]. Module level so it survives page
// changes; titles that fail to load are cached as [] so ready can't hang.
const castCache = new Map();
const inflight = new Map();
const CAST_CHUNK = 200;

async function loadFullCast(keys) {
  const todo = keys.filter((k) => !castCache.has(k) && !inflight.has(k));
  const byType = { movie: [], tv: [] };
  todo.forEach((k) => {
    const [type, id] = k.split(":");
    if (byType[type]) byType[type].push(Number(id));
    else castCache.set(k, []);
  });
  const jobs = [];
  for (const [type, ids] of Object.entries(byType)) {
    for (let i = 0; i < ids.length; i += CAST_CHUNK) {
      const slice = ids.slice(i, i + CAST_CHUNK);
      const job = supabase
        .from("media_entries")
        .select("tmdb_id, cast:details->cast_members")
        .eq("media_type", type)
        .in("tmdb_id", slice)
        .then(({ data, error }) => {
          if (error) console.error("full cast fetch failed", error);
          (data || []).forEach((row) => {
            castCache.set(
              `${type}:${row.tmdb_id}`,
              (row.cast || []).map((p) => ({
                name: p?.fullName || "",
                id: p?.person_id ?? null,
              })),
            );
          });
          // Anything not returned (or errored) still counts as loaded.
          slice.forEach((id) => {
            const k = `${type}:${id}`;
            if (!castCache.has(k)) castCache.set(k, []);
            inflight.delete(k);
          });
        });
      slice.forEach((id) => inflight.set(`${type}:${id}`, job));
      jobs.push(job);
    }
  }
  // Also wait on chunks another caller already started.
  keys.forEach((k) => inflight.has(k) && jobs.push(inflight.get(k)));
  await Promise.all(jobs);
}
