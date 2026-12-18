import PaginationControls from "../components/common/PaginationControls";
import { usePagination, pageBounds } from "../hooks/usePagination";
import "../styles/pages/Log.css";
import "../styles/search/Toolbar.css";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useWatchlist } from "../contexts/UserWatchlistContext";
import { useBookTbr } from "../contexts/UserBookTbrContext";
import { getBookInfo } from "../utils/bookInfo";
import SortByMenu from "../components/filters/SortByMenu";
import ReleaseYearFilter from "../components/filters/ReleaseYearFilter";
import DateAddedFilter from "../components/filters/DateAddedFilter";
import Loader from "../components/layout/Loader";
import { useImdbRatings } from "../contexts/ImdbRatingsContext";
import { useLetterboxdRatings } from "../contexts/LetterboxdRatingsContext";
import { useGoodreadsRatings } from "../contexts/GoodreadsRatingsContext";
import ExtraFiltersPanel from "../components/filters/ExtraFiltersPanel";
import { useDebouncedValue } from "../utils/useDebouncedValue";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { WatchlistRow, TbrRow, QueueRow } from "../components/watchlist/CompactRows";
import "../styles/watchlist/Watchlist.css";
import {
  isTV,
  movieYear,
  bookYear,
  compareNums,
  yearInRange,
  addedInRange,
  imdbRatingFor,
  imdbVotesFor,
  letterboxdRatingFor,
  letterboxdCountFor,
  goodreadsRatingFor,
  goodreadsCountFor,
} from "../utils/mediaFilters";

const SORT_OPTIONS = [
  { value: "date", label: "Date Added" },
  { value: "year", label: "Release Date" },
  { value: "imdb", label: "IMDb Rating" },
  { value: "imdbVotes", label: "IMDb Votes" },
  { value: "letterboxd", label: "Letterboxd Rating" },
  { value: "letterboxdCount", label: "Letterboxd Votes" },
  { value: "goodreads", label: "Goodreads Rating" },
  { value: "goodreadsCount", label: "Goodreads Votes" },
];

function Watchlist() {
  const {
    userWatchlist,
    userWatchlistLoaded,
    watchlistQueue,
    applyQueueRanks,
    removeFromQueue,
  } = useWatchlist();
  const { userBookTbr, userBookTbrLoaded } = useBookTbr();
  const { ratings: imdbRatings } = useImdbRatings();
  const { ratings: lbRatings } = useLetterboxdRatings();
  const { ratings: grRatings } = useGoodreadsRatings();

  const navigate = useNavigate();
  const location = useLocation();
  const [searchTerm, setSearchTerm] = useState(
    location.state?.searchTerm || "",
  );
  // Debounced copy used for the (expensive) list/queue filtering so it doesn't
  // recompute on every keystroke; the input itself stays on searchTerm.
  const debouncedSearch = useDebouncedValue(searchTerm);
  const [mediaTypeFilter, setMediaTypeFilter] = useState(
    location.state?.mediaTypeFilter || "all",
  );
  const [newSeasonFilter, setNewSeasonFilter] = useState(false);
  // Split layout: Up Next pinned in a side column when there's room for two
  // columns next to the sidebar; below that the two sit behind tabs.
  const isDesktop = useMediaQuery("(min-width: 1100px)");
  const [wlTab, setWlTab] = useState(() => {
    try {
      return sessionStorage.getItem("watchlist-tab") || "queue";
    } catch {
      return "queue";
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem("watchlist-tab", wlTab);
    } catch {
      /* ignore */
    }
  }, [wlTab]);
  const [sortKey, setSortKey] = useState(location.state?.sortKey || "date");
  const [sortDir, setSortDir] = useState(location.state?.sortDir || "desc");
  const [yearFrom, setYearFrom] = useState(location.state?.yearFrom || "");
  const [yearTo, setYearTo] = useState(location.state?.yearTo || "");
  const [addedFrom, setAddedFrom] = useState(location.state?.addedFrom || "");
  const [addedTo, setAddedTo] = useState(location.state?.addedTo || "");
  const [genreFilter, setGenreFilter] = useState(location.state?.genreFilter || "all");
  const pag = usePagination(
    [
      debouncedSearch,
      genreFilter,
      mediaTypeFilter,
      newSeasonFilter,
      sortKey,
      sortDir,
      yearFrom,
      yearTo,
      addedFrom,
      addedTo,
    ].join("|"),
  );
  const [filtersOpen, setFiltersOpen] = useState(() => {
    const s = location.state || {};
    return (
      (s.genreFilter && s.genreFilter !== "all") ||
      s.yearFrom ||
      s.yearTo ||
      s.addedFrom ||
      s.addedTo ||
      (s.sortKey && s.sortKey !== "date") ||
      (s.sortDir && s.sortDir !== "desc")
    );
  });

  const activeFilterCount =
    (newSeasonFilter ? 1 : 0) +
    (genreFilter !== "all" ? 1 : 0) +
    (yearFrom || yearTo ? 1 : 0) +
    (addedFrom || addedTo ? 1 : 0) +
    (sortKey !== "date" || sortDir !== "desc" ? 1 : 0);

  const goToRatings = () => {
    navigate("/ratings", {
      state: {
        debouncedSearch,
        genreFilter,
        mediaTypeFilter,
        sortKey,
        sortDir,
        yearFrom,
        yearTo,
        addedFrom,
        addedTo,
      },
    });
  };

  const goToLog = () => {
    navigate("/log", {
      state: {
        debouncedSearch,
        genreFilter,
        mediaTypeFilter,
        sortKey,
        sortDir,
        yearFrom,
        yearTo,
        addedFrom,
        addedTo,
      },
    });
  };

  //thin wrappers around the shared helpers so call sites stay short
  const yearMatchesFilter = (y) => yearInRange(y, yearFrom, yearTo);
  const addedMatchesFilter = (d) => addedInRange(d, addedFrom, addedTo);
  const compareNumeric = (a, b) => compareNums(a, b, sortDir);
  const imdbRatingOf = (mo) => imdbRatingFor(imdbRatings, mo);
  const imdbVotesOf = (mo) => imdbVotesFor(imdbRatings, mo);
  const lbRatingOf = (mo) => letterboxdRatingFor(lbRatings, mo);
  const lbCountOf = (mo) => letterboxdCountFor(lbRatings, mo);
  //live goodreads rating/votes for a book row; movies/tv null out and sink
  const grRatingOf = (row) => goodreadsRatingFor(grRatings, row);
  const grCountOf = (row) => goodreadsCountFor(grRatings, row);

  const yearRange = useMemo(() => {
    const years = [];
    userWatchlist.forEach((w) => {
      const y = movieYear(w);
      if (y != null) years.push(y);
    });
    userBookTbr.forEach((t) => {
      const y = bookYear(t);
      if (y != null) years.push(y);
    });
    const now = new Date().getFullYear();
    const max = years.length ? Math.max(now + 5, Math.max(...years)) : now + 5;
    return { min: 1500, max };
  }, [userWatchlist, userBookTbr]);

  const availableGenres = useMemo(() => {
    const set = new Set();
    userWatchlist.forEach((w) => {
      (w.movie_object?.interests || []).forEach((g) => set.add(g));
    });
    return Array.from(set).sort();
  }, [userWatchlist]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  const needsMovieData =
    mediaTypeFilter === "all" ||
    mediaTypeFilter === "moviesAndTV" ||
    mediaTypeFilter === "movies" ||
    mediaTypeFilter === "tv";
  const needsBookData =
    mediaTypeFilter === "all" || mediaTypeFilter === "books";

  const isLoading =
    (needsMovieData && !userWatchlistLoaded) ||
    (needsBookData && !userBookTbrLoaded);

  // Set of watchlist ids that currently live in the queue. These are pulled out
  // of the main list and shown in the highlighted queue section at the top.
  const queuedIds = useMemo(
    () =>
      new Set(
        watchlistQueue
          .filter((q) => q.watchlist_id != null)
          .map((q) => q.watchlist_id),
      ),
    [watchlistQueue],
  );

  // Book TBR ids that currently live in the queue (pulled out of the main list).
  const queuedBookIds = useMemo(
    () =>
      new Set(
        watchlistQueue
          .filter((q) => q.book_tbr_id != null)
          .map((q) => q.book_tbr_id),
      ),
    [watchlistQueue],
  );

  //which movie/tv queue category a watchlist item belongs to
  const queueCategoryOf = (m) => (isTV(m) ? "tv" : "movies");

  // The metric a queue row sorts on for the active sort key, scoped to its media
  // type. Mirrors the main list/combinedAll getters: books have no imdb/lb value
  // and movies/TV have no goodreads value, so those return null and sink.
  const queueSortValue = (item, category) => {
    const isBook = category === "books";
    switch (sortKey) {
      case "year":
        return isBook
          ? bookYear(item.book)
          : movieYear({ movie_object: item.movie });
      case "imdb":
        return isBook ? null : imdbRatingOf(item.movie);
      case "imdbVotes":
        return isBook ? null : imdbVotesOf(item.movie);
      case "letterboxd":
        return isBook ? null : lbRatingOf(item.movie);
      case "letterboxdCount":
        return isBook ? null : lbCountOf(item.movie);
      case "goodreads":
        return isBook ? grRatingOf(item.book) : null;
      case "goodreadsCount":
        return isBook ? grCountOf(item.book) : null;
      default:
        return null;
    }
  };

  // Queue rows joined with their watchlist/book data, grouped by category. The
  // same search/genre/year/date/new-season filters as the main list are applied
  // here, and each group is ordered by the active sort *within its media type*.
  // For the default Date sort the manual queue_rank order is kept (that's the
  // "up next" priority); explicit sorts reorder each group, with queue_rank
  // breaking ties so the manual order still shows through equal values.
  const queueByCategory = useMemo(() => {
    const groups = { movies: [], tv: [], books: [] };
    const term = debouncedSearch.trim().toLowerCase();
    watchlistQueue
      .slice()
      .sort(
        (a, b) =>
          (a.queue_rank ?? Number.MAX_SAFE_INTEGER) -
          (b.queue_rank ?? Number.MAX_SAFE_INTEGER),
      )
      .forEach((q) => {
        if (q.book_tbr_id != null) {
          const entry = userBookTbr.find((b) => b.id === q.book_tbr_id);
          if (!entry) return;
          // books drop out of the genre / new-season filters entirely, the same
          // way they do in the main TBR list
          if (newSeasonFilter) return;
          if (genreFilter !== "all") return;
          if (term) {
            const info = getBookInfo(entry);
            const title = (info.title || "").toLowerCase();
            const author = (info.author || "").toLowerCase();
            if (!title.includes(term) && !author.includes(term)) return;
          }
          if (!yearMatchesFilter(bookYear(entry))) return;
          if (!addedMatchesFilter(entry.created_at)) return;
          groups.books.push({
            queue_id: q.id,
            queue_rank: q.queue_rank,
            book_tbr_id: q.book_tbr_id,
            book: entry,
          });
        } else if (q.watchlist_id != null) {
          const entry = userWatchlist.find((w) => w.id === q.watchlist_id);
          if (!entry) return;
          const mo = entry.movie_object;
          if (newSeasonFilter && !entry.new_season_to_watch) return;
          if (term) {
            const title = (mo?.primaryTitle || "").toLowerCase();
            if (!title.includes(term)) return;
          }
          if (genreFilter !== "all") {
            const genres = mo?.interests || [];
            if (!genres.includes(genreFilter)) return;
          }
          if (!yearMatchesFilter(movieYear(entry))) return;
          if (!addedMatchesFilter(entry.created_at)) return;
          groups[queueCategoryOf(mo)].push({
            queue_id: q.id,
            queue_rank: q.queue_rank,
            watchlist_id: q.watchlist_id,
            movie_entry_id: entry.movie_entry_id,
            movie: mo,
          });
        }
      });
    if (sortKey !== "date") {
      ["movies", "tv", "books"].forEach((category) => {
        groups[category].sort((a, b) => {
          const c = compareNumeric(
            queueSortValue(a, category),
            queueSortValue(b, category),
          );
          if (c !== 0) return c;
          return (
            (a.queue_rank ?? Number.MAX_SAFE_INTEGER) -
            (b.queue_rank ?? Number.MAX_SAFE_INTEGER)
          );
        });
      });
    }
    return groups;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    watchlistQueue,
    userWatchlist,
    userBookTbr,
    debouncedSearch,
    newSeasonFilter,
    genreFilter,
    yearFrom,
    yearTo,
    addedFrom,
    addedTo,
    sortKey,
    sortDir,
    imdbRatings,
    lbRatings,
    grRatings,
  ]);

  const queueCount =
    queueByCategory.movies.length +
    queueByCategory.tv.length +
    queueByCategory.books.length;

  const QUEUE_CATEGORY_LABELS = { movies: "Movies", tv: "TV", books: "Books" };
  const queueCategoriesToShow =
    mediaTypeFilter === "movies"
      ? ["movies"]
      : mediaTypeFilter === "tv"
        ? ["tv"]
        : mediaTypeFilter === "books"
          ? ["books"]
          : mediaTypeFilter === "moviesAndTV"
            ? ["movies", "tv"]
            : ["movies", "tv", "books"];
  const visibleQueueCount = queueCategoriesToShow.reduce(
    (n, c) => n + queueByCategory[c].length,
    0,
  );

  // Persist a new sequential ordering (1..n) for the given queue ids. Called
  // per category so each category is renumbered independently.
  const applyQueueOrder = (orderedQueueIds) => applyQueueRanks(orderedQueueIds);

  const handleQueueMove = async (category, queueId, direction) => {
    const ids = queueByCategory[category].map((q) => q.queue_id);
    const index = ids.indexOf(queueId);
    if (index === -1) return;
    const swapWith = direction === "up" ? index - 1 : index + 1;
    if (swapWith < 0 || swapWith >= ids.length) return;
    [ids[index], ids[swapWith]] = [ids[swapWith], ids[index]];
    await applyQueueOrder(ids);
  };

  const handleQueueSendTop = async (category, queueId) => {
    const ids = queueByCategory[category].map((q) => q.queue_id);
    const index = ids.indexOf(queueId);
    if (index <= 0) return;
    const [moved] = ids.splice(index, 1);
    ids.unshift(moved);
    await applyQueueOrder(ids);
  };


  const filteredWatchlist = useMemo(() => {
    if (!needsMovieData) return [];
    const filtered = userWatchlist.filter((item) => {
      if (queuedIds.has(item.id)) return false;
      if (newSeasonFilter && !item.new_season_to_watch) return false;
      const itemIsTV = isTV(item.movie_object);
      if (mediaTypeFilter === "movies" && itemIsTV) return false;
      if (mediaTypeFilter === "tv" && !itemIsTV) return false;
      if (debouncedSearch.trim()) {
        const title = item.movie_object?.primaryTitle || "";
        if (!title.toLowerCase().includes(debouncedSearch.toLowerCase()))
          return false;
      }
      if (genreFilter !== "all") {
        const genres = item.movie_object?.interests || [];
        if (!genres.includes(genreFilter)) return false;
      }
      if (!yearMatchesFilter(movieYear(item))) return false;
      if (!addedMatchesFilter(item.created_at)) return false;
      return true;
    });
    if (sortKey === "year") {
      return filtered.sort((a, b) => {
        const yc = compareNumeric(movieYear(a), movieYear(b));
        if (yc !== 0) return yc;
        return new Date(b.created_at) - new Date(a.created_at);
      });
    }
    if (sortKey === "imdb" || sortKey === "imdbVotes") {
      const valOf = sortKey === "imdb" ? imdbRatingOf : imdbVotesOf;
      return filtered.sort((a, b) => {
        const rc = compareNumeric(valOf(a.movie_object), valOf(b.movie_object));
        if (rc !== 0) return rc;
        return new Date(b.created_at) - new Date(a.created_at);
      });
    }
    if (sortKey === "letterboxd" || sortKey === "letterboxdCount") {
      const valOf = sortKey === "letterboxd" ? lbRatingOf : lbCountOf;
      return filtered.sort((a, b) => {
        const rc = compareNumeric(valOf(a.movie_object), valOf(b.movie_object));
        if (rc !== 0) return rc;
        return new Date(b.created_at) - new Date(a.created_at);
      });
    }
    return filtered.sort((a, b) =>
      sortDir === "asc"
        ? new Date(a.created_at) - new Date(b.created_at)
        : new Date(b.created_at) - new Date(a.created_at),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    userWatchlist,
    queuedIds,
    newSeasonFilter,
    mediaTypeFilter,
    debouncedSearch,
    needsMovieData,
    sortKey,
    sortDir,
    yearFrom,
    yearTo,
    addedFrom,
    addedTo,
    imdbRatings,
    lbRatings,
  ]);

  const filteredBookTbr = useMemo(() => {
    if (!needsBookData) return [];
    if (newSeasonFilter) return [];
    if (genreFilter !== "all") return [];
    const filtered = userBookTbr.filter((item) => {
      if (queuedBookIds.has(item.id)) return false;
      if (debouncedSearch.trim()) {
        const search = debouncedSearch.toLowerCase();
        const info = getBookInfo(item);
        const title = (info.title || "").toLowerCase();
        const author = (info.author || "").toLowerCase();
        if (!title.includes(search) && !author.includes(search)) return false;
      }
      if (!yearMatchesFilter(bookYear(item))) return false;
      if (!addedMatchesFilter(item.created_at)) return false;
      return true;
    });
    if (sortKey === "year") {
      return filtered.sort((a, b) => {
        const yc = compareNumeric(bookYear(a), bookYear(b));
        if (yc !== 0) return yc;
        return new Date(b.created_at) - new Date(a.created_at);
      });
    }
    if (sortKey === "goodreads" || sortKey === "goodreadsCount") {
      const valOf = sortKey === "goodreads" ? grRatingOf : grCountOf;
      return filtered.sort((a, b) => {
        const rc = compareNumeric(valOf(a), valOf(b));
        if (rc !== 0) return rc;
        return new Date(b.created_at) - new Date(a.created_at);
      });
    }
    return filtered.sort((a, b) =>
      sortDir === "asc"
        ? new Date(a.created_at) - new Date(b.created_at)
        : new Date(b.created_at) - new Date(a.created_at),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    userBookTbr,
    queuedBookIds,
    newSeasonFilter,
    debouncedSearch,
    needsBookData,
    sortKey,
    sortDir,
    yearFrom,
    yearTo,
    addedFrom,
    addedTo,
    grRatings,
  ]);

  const isAllView = mediaTypeFilter === "all";
  const isBooksView = mediaTypeFilter === "books";

  const combinedAll = useMemo(() => {
    if (!isAllView) return null;
    const movieItems = filteredWatchlist.map((item) => ({
      kind: "movie",
      id: `movie-${item.id}`,
      data: item,
      date: new Date(item.created_at),
      year: movieYear(item),
      imdb: imdbRatingOf(item.movie_object),
      imdbVotes: imdbVotesOf(item.movie_object),
      letterboxd: lbRatingOf(item.movie_object),
      letterboxdCount: lbCountOf(item.movie_object),
      goodreads: null,
      goodreadsCount: null,
    }));
    const bookItems = filteredBookTbr.map((item) => ({
      kind: "book",
      id: `book-${item.id}`,
      data: item,
      date: new Date(item.created_at),
      year: bookYear(item),
      imdb: null,
      imdbVotes: null,
      letterboxd: null,
      letterboxdCount: null,
      goodreads: grRatingOf(item),
      goodreadsCount: grCountOf(item),
    }));
    return [...movieItems, ...bookItems].sort((a, b) => {
      if (sortKey === "year") {
        const yc = compareNumeric(a.year, b.year);
        if (yc !== 0) return yc;
      } else if (sortKey === "imdb") {
        const rc = compareNumeric(a.imdb, b.imdb);
        if (rc !== 0) return rc;
      } else if (sortKey === "imdbVotes") {
        const rc = compareNumeric(a.imdbVotes, b.imdbVotes);
        if (rc !== 0) return rc;
      } else if (sortKey === "letterboxd") {
        const rc = compareNumeric(a.letterboxd, b.letterboxd);
        if (rc !== 0) return rc;
      } else if (sortKey === "letterboxdCount") {
        const rc = compareNumeric(a.letterboxdCount, b.letterboxdCount);
        if (rc !== 0) return rc;
      } else if (sortKey === "goodreads") {
        // books only; movies/TV (null) sink to the bottom either direction
        const rc = compareNumeric(a.goodreads, b.goodreads);
        if (rc !== 0) return rc;
      } else if (sortKey === "goodreadsCount") {
        const rc = compareNumeric(a.goodreadsCount, b.goodreadsCount);
        if (rc !== 0) return rc;
      } else if (sortKey === "date" && sortDir === "asc") {
        return a.date - b.date;
      }
      return b.date - a.date;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAllView, filteredWatchlist, filteredBookTbr, sortKey, sortDir, grRatings]);

  const displayCount = isAllView
    ? combinedAll.length
    : isBooksView
      ? filteredBookTbr.length
      : filteredWatchlist.length;

  const { pageStart, pageEnd } = pageBounds(pag.page, pag.pageSize, displayCount);

  if (isLoading) {
    return <Loader />;
  }

  const emptyBlock =
    displayCount === 0 && queueCount === 0 ? (
          <div className="empty-msg">
            {searchTerm
              ? `No watchlist items found for "${searchTerm}"!`
              : "No watchlist items found!"}
          </div>
    ) : null;

  const mainItems = isAllView
    ? combinedAll
    : isBooksView
      ? filteredBookTbr.map((d) => ({ kind: "book", id: `book-${d.id}`, data: d }))
      : filteredWatchlist.map((d) => ({ kind: "movie", id: `movie-${d.id}`, data: d }));

  // Month headers by date added, only when sorted by date added.
  const monthHeaders = sortKey === "date";
  const monthKey = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? "unknown"
      : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  const monthLabel = (key) => {
    if (key === "unknown") return "Date unknown";
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
  };
  const monthCounts = new Map();
  if (monthHeaders)
    mainItems.forEach((it) => {
      const k = monthKey(it.data.created_at);
      monthCounts.set(k, (monthCounts.get(k) || 0) + 1);
    });

  const listBlock = (
    <>
      <PaginationControls pag={pag} totalCount={displayCount} />
      <div className="cr-list">
        {(() => {
          let prev = null;
          return mainItems.slice(pageStart, pageEnd).map((item) => {
            const k = monthHeaders ? monthKey(item.data.created_at) : null;
            const header =
              monthHeaders && k !== prev ? (
                <div key={`m-${k}`} className="log-month wl-month">
                  <span className="log-month-label">{monthLabel(k)}</span>
                  <span className="log-month-count">
                    {monthCounts.get(k)} {monthCounts.get(k) === 1 ? "title" : "titles"}
                  </span>
                </div>
              ) : null;
            prev = k;
            return (
              <Fragment key={item.id}>
                {header}
                {item.kind === "movie" ? (
                  <WatchlistRow item={item.data} />
                ) : (
                  <TbrRow entry={item.data} />
                )}
              </Fragment>
            );
          });
        })()}
      </div>
      <PaginationControls pag={pag} totalCount={displayCount} position="bottom" />
    </>
  );

  const compactQueue = (
    <div className="wl-queue-list">
      {visibleQueueCount === 0 ? (
        <div className="wl-empty-small">
          Nothing in Up Next. Tap the + queue icon on any title to add it.
        </div>
      ) : (
        queueCategoriesToShow.map((category) => {
          const items = queueByCategory[category];
          if (!items.length) return null;
          return (
            <div key={category} className="wl-queue-group">
              {queueCategoriesToShow.length > 1 && (
                <div className="wl-queue-group-label">
                  {QUEUE_CATEGORY_LABELS[category]}
                  <span>{items.length}</span>
                </div>
              )}
              <div className="cr-list">
                {items.map((item, index) => (
                  <QueueRow
                    key={item.queue_id}
                    item={item}
                    category={category}
                    rank={index + 1}
                    isFirst={index === 0}
                    isLast={index === items.length - 1}
                    onMove={(dir) => handleQueueMove(category, item.queue_id, dir)}
                    onTop={() => handleQueueSendTop(category, item.queue_id)}
                    onRemove={() => removeFromQueue(item.queue_id)}
                  />
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
  const queueBody = compactQueue;

  const tabBar = (
    <div className="wl-tabs" role="tablist">
      {[
        ["queue", "Up Next", visibleQueueCount],
        ["list", isBooksView ? "TBR" : "Watchlist", displayCount],
      ].map(([key, label, n]) => (
        <button
          key={key}
          type="button"
          role="tab"
          data-slot="wl-tab"
          aria-selected={wlTab === key}
          className={`wl-tab${wlTab === key ? " is-active" : ""}`}
          onClick={() => setWlTab(key)}
        >
          {label}
          <span className="wl-count">{n}</span>
        </button>
      ))}
    </div>
  );

  const layoutBody = isDesktop ? (
    <div className="wl-split">
      <div className="wl-split-main">
        {emptyBlock}
        {listBlock}
      </div>
      <aside className="wl-split-side">
        <div className="wl-split-side-head">
          <h2>Up Next</h2>
          <span className="wl-count">{visibleQueueCount}</span>
        </div>
        {queueBody}
      </aside>
    </div>
  ) : (
    <>
      {tabBar}
      {wlTab === "queue" ? (
        queueBody
      ) : (
        <>
          {emptyBlock}
          {listBlock}
        </>
      )}
    </>
  );


  return (
    <div className="page-stack">
      <h1 className="page-title">
        {isBooksView ? "Your TBR list" : "Your Watchlist"}
      </h1>
      <div className="toolbar">
        <div className="toolbar-search">
          <input
            className="toolbar-input"
            type="text"
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              className="toolbar-clear"
              onClick={() => setSearchTerm("")}
              aria-label="Clear search"
            >
              {String.fromCharCode(0x2715)}
            </button>
          )}
        </div>
        <ExtraFiltersPanel
          open={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          onToggle={() => setFiltersOpen((v) => !v)}
          activeCount={activeFilterCount}
          onClear={() => {
            setGenreFilter("all");
            setYearFrom("");
            setYearTo("");
            setAddedFrom("");
            setAddedTo("");
            setSortKey("date");
            setSortDir("desc");
            setNewSeasonFilter(false);
          }}
        >
          <select
            value={genreFilter}
            onChange={(e) => setGenreFilter(e.target.value)}
          >
            <option value="all">All Genres</option>
            {availableGenres.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
          <ReleaseYearFilter
            from={yearFrom}
            to={yearTo}
            onChange={({ from, to }) => {
              setYearFrom(from);
              setYearTo(to);
            }}
            minYear={yearRange.min}
            maxYear={yearRange.max}
          />
          <DateAddedFilter
            from={addedFrom}
            to={addedTo}
            onChange={({ from, to }) => {
              setAddedFrom(from);
              setAddedTo(to);
            }}
          />
          <SortByMenu
            sortKey={sortKey}
            sortDir={sortDir}
            onChange={(k, d) => {
              setSortKey(k);
              setSortDir(d);
            }}
            options={SORT_OPTIONS}
          />
          {mediaTypeFilter !== "books" && (
            <button
              className={`toolbar-btn${newSeasonFilter ? " toolbar-btn--active" : ""}`}
              onClick={() => {
                const next = !newSeasonFilter;
                setNewSeasonFilter(next);
                if (next) setMediaTypeFilter("tv");
                else setMediaTypeFilter("all");
              }}
            >
              New Season
            </button>
          )}
        </ExtraFiltersPanel>
        <button
          className="toolbar-icon-btn"
          onClick={goToRatings}
          title="View ratings with these filters"
        >
          <img src="/images/ratings.png" alt="Go to Ratings" />
        </button>
        <button
          className="toolbar-icon-btn"
          onClick={goToLog}
          title="View log with these filters"
        >
          <img src="/images/log.png" alt="Go to Log" />
        </button>
        <span className="toolbar-count">{displayCount}</span>
      </div>
      <div className="wl-chips" role="tablist" aria-label="Media type">
        {[
          ["all", "All"],
          ["movies", "Movies"],
          ["tv", "TV"],
          ["books", "Books"],
        ].map(([v, label]) => (
          <button
            key={v}
            type="button"
            data-slot="wl-chip"
            aria-pressed={mediaTypeFilter === v && !newSeasonFilter}
            className={`wl-chip${mediaTypeFilter === v && !newSeasonFilter ? " is-active" : ""}`}
            onClick={() => {
              setMediaTypeFilter(v);
              setNewSeasonFilter(false);
            }}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          data-slot="wl-chip"
          aria-pressed={newSeasonFilter}
          className={`wl-chip${newSeasonFilter ? " is-active" : ""}`}
          onClick={() => {
            const next = !newSeasonFilter;
            setNewSeasonFilter(next);
            setMediaTypeFilter(next ? "tv" : "all");
          }}
        >
          New season
        </button>
      </div>
      {layoutBody}
    </div>
  );
}

export default Watchlist;
