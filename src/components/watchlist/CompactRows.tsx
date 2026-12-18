import { memo } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronUp,
  ChevronDown,
  ChevronsUp,
  X,
  ListPlus,
  ListMinus,
  Sparkles,
} from "lucide-react";
import { supabase } from "../../services/supabase-client";
import { useWatchlist } from "../../contexts/UserWatchlistContext";
import { useCovers } from "../../contexts/UserCoversContext";
import { useImdbRating } from "../../contexts/ImdbRatingsContext";
import { useLetterboxdRating } from "../../contexts/LetterboxdRatingsContext";
import { movieCoverFor, bookCoverFor } from "../../utils/coverImage";
import { getBookInfo } from "../../utils/bookInfo";
import { bookDetailsRouteForBook } from "../../utils/goodreads";
import { isTV } from "../../utils/mediaFilters";
import { tmdbSized } from "../../utils/posterSrc";
import AddLog from "../media/AddLog";
import AddWatchlist from "../media/AddWatchlist";
import AddToList from "../common/AddToList";
import AddBookLogButton from "../books/AddBookLogButton";
import AddBookWatchlist from "../books/AddBookWatchlist";
import "../../styles/watchlist/CompactRows.css";

const PLACEHOLDER = "/images/placeholderimage.jpg";

function Poster({ src, alt, fit = "cover" }) {
  return (
    <img
      className="cr-poster"
      src={tmdbSized(src, "w154") || src || PLACEHOLDER}
      alt={alt || ""}
      loading="lazy"
      decoding="async"
      style={{ objectFit: fit }}
      onError={(e) => {
        e.currentTarget.onerror = null;
        e.currentTarget.src = PLACEHOLDER;
      }}
    />
  );
}

function ScreenRatings({ mo }) {
  const imdb = useImdbRating(mo?.id || undefined);
  const lb = useLetterboxdRating(mo?.media_type === "movie" ? mo?.tmdb_id : undefined);
  return (
    <span className="cr-ratings">
      {imdb?.rating != null && (
        <span className="cr-rating">
          <img src="/images/imdbicon.png" alt="IMDb" />
          {Number(imdb.rating).toFixed(1)}
        </span>
      )}
      {lb?.rating != null && (
        <span className="cr-rating">
          <img src="/images/letterboxdicon.png" alt="Letterboxd" />
          {Number(lb.rating).toFixed(1)}
        </span>
      )}
    </span>
  );
}

const fmtAdded = (d) => {
  const t = d ? new Date(d) : null;
  if (!t || Number.isNaN(t.getTime())) return null;
  return t.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

function IconBtn({ onClick, title, active = false, children, slot = "cr-icon" }) {
  return (
    <button
      type="button"
      data-slot={slot}
      className={`cr-icon${active ? " is-active" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      title={title}
      aria-label={title}
      aria-pressed={active}
    >
      {children}
    </button>
  );
}

// Stops row navigation when tapping one of the existing icon widgets.
const Stop = ({ children }) => (
  <span className="cr-stop" onClick={(e) => e.stopPropagation()}>
    {children}
  </span>
);

/* ---------- main watchlist: movie / tv ---------- */

export const WatchlistRow = memo(function WatchlistRow({ item }) {
  const navigate = useNavigate();
  const covers = useCovers();
  const { watchlistQueue, addToQueue, removeFromQueue, updateNewSeason } = useWatchlist();
  const mo = item.movie_object;
  const tv = isTV(mo);
  const queueEntry = watchlistQueue.find((q) => q.watchlist_id === item.id);
  const newSeason = !!item.new_season_to_watch;

  async function toggleNewSeason() {
    const next = !newSeason;
    updateNewSeason(item.id, next);
    const { error } = await supabase
      .from("user_saves")
      .update({ new_season_to_watch: next })
      .eq("id", item.id);
    if (error) {
      console.error("new season toggle failed", error);
      updateNewSeason(item.id, !next);
    }
  }

  return (
    <div
      className="cr-row"
      role="link"
      tabIndex={0}
      onClick={() => navigate(`/mediadetails/${mo.media_type}/${mo.tmdb_id}`)}
      onKeyDown={(e) => {
        if (e.key === "Enter") navigate(`/mediadetails/${mo.media_type}/${mo.tmdb_id}`);
      }}
    >
      <Poster src={movieCoverFor(covers, mo, item.movie_entry_id)} alt={mo?.primaryTitle} />
      <div className="cr-main">
        <div className="cr-title" title={mo?.primaryTitle}>
          <span className="cr-title-text">{mo?.primaryTitle}</span>
          {newSeason && <span className="cr-badge cr-badge--season">New season</span>}
        </div>
        <div className="cr-meta">
          {mo?.startYear && <span>{mo.startYear}</span>}
          <span>{tv ? "TV" : "Movie"}</span>
          {(mo?.interests || []).slice(0, 2).map((g) => (
            <span key={g} className="cr-genre">{g}</span>
          ))}
        </div>
        <div className="cr-sub">
          <ScreenRatings mo={mo} />
          {fmtAdded(item.created_at) && (
            <span className="cr-added">Added {fmtAdded(item.created_at)}</span>
          )}
        </div>
      </div>
      <div className="cr-actions">
        <IconBtn
          onClick={() => (queueEntry ? removeFromQueue(queueEntry.id) : addToQueue(item.id))}
          title={queueEntry ? "Remove from Up Next" : "Add to Up Next"}
          active={!!queueEntry}
        >
          {queueEntry ? <ListMinus className="size-4" /> : <ListPlus className="size-4" />}
        </IconBtn>
        {tv && (
          <IconBtn
            onClick={toggleNewSeason}
            title={newSeason ? "Unmark new season" : "Mark new season to watch"}
            active={newSeason}
          >
            <Sparkles className="size-4" />
          </IconBtn>
        )}
        <Stop>
          <AddLog movie={mo} />
        </Stop>
        <Stop>
          <AddToList movie={mo} />
        </Stop>
        <Stop>
          <AddWatchlist movie={mo} />
        </Stop>
      </div>
    </div>
  );
});

/* ---------- main watchlist: books ---------- */

export const TbrRow = memo(function TbrRow({ entry }) {
  const navigate = useNavigate();
  const covers = useCovers();
  const { watchlistQueue, addBookToQueue, removeFromQueue } = useWatchlist();
  const info = getBookInfo(entry);
  const be = entry.book_entries || info;
  const queueEntry = watchlistQueue.find((q) => q.book_tbr_id === entry.id);
  const go = () => {
    const route = bookDetailsRouteForBook(be);
    if (route) navigate(route, { state: { book: be } });
  };
  return (
    <div className="cr-row" role="link" tabIndex={0} onClick={go} onKeyDown={(e) => e.key === "Enter" && go()}>
      <Poster src={bookCoverFor(covers, entry)} alt={info.title} fit="cover" />
      <div className="cr-main">
        <div className="cr-title" title={info.title}>
          <span className="cr-title-text">{info.title}</span>
        </div>
        <div className="cr-meta">
          {info.author && <span>{info.author}</span>}
          {info.release_year && <span>{info.release_year}</span>}
          <span>Book</span>
        </div>
        <div className="cr-sub">
          {fmtAdded(entry.created_at) && (
            <span className="cr-added">Added {fmtAdded(entry.created_at)}</span>
          )}
        </div>
      </div>
      <div className="cr-actions">
        <IconBtn
          onClick={() => (queueEntry ? removeFromQueue(queueEntry.id) : addBookToQueue(entry.id))}
          title={queueEntry ? "Remove from Up Next" : "Add to Up Next"}
          active={!!queueEntry}
        >
          {queueEntry ? <ListMinus className="size-4" /> : <ListPlus className="size-4" />}
        </IconBtn>
        <Stop>
          <AddBookLogButton book={be} />
        </Stop>
        <Stop>
          <AddToList book={be} />
        </Stop>
        <Stop>
          <AddBookWatchlist book={be} />
        </Stop>
      </div>
    </div>
  );
});

/* ---------- Up Next queue ---------- */

export const QueueRow = memo(function QueueRow({
  item,
  category,
  rank,
  isFirst,
  isLast,
  onMove,
  onTop,
  onRemove,
}) {
  const navigate = useNavigate();
  const covers = useCovers();
  const isBook = category === "books";
  const mo = item.movie;
  const info = isBook ? getBookInfo(item.book) : null;
  const be = isBook ? item.book.book_entries || info : null;
  const title = isBook ? info.title : mo?.primaryTitle;
  const cover = isBook
    ? bookCoverFor(covers, item.book)
    : movieCoverFor(covers, mo, item.movie_entry_id);
  const go = () => {
    if (isBook) {
      const route = bookDetailsRouteForBook(be);
      if (route) navigate(route, { state: { book: be } });
    } else navigate(`/mediadetails/${mo.media_type}/${mo.tmdb_id}`);
  };

  return (
    <div
      className={`cr-row cr-row--queue${rank === 1 ? " is-next" : ""}`}
      role="link"
      tabIndex={0}
      onClick={go}
      onKeyDown={(e) => e.key === "Enter" && go()}
    >
      <span className="cr-rank">{rank}</span>
      <Poster src={cover} alt={title} />
      <div className="cr-main">
        <div className="cr-title" title={title}>
          <span className="cr-title-text">{title}</span>
        </div>
        <div className="cr-meta">
          {isBook ? (
            <>
              {info.author && <span>{info.author}</span>}
              {info.release_year && <span>{info.release_year}</span>}
            </>
          ) : (
            <>
              {mo?.startYear && <span>{mo.startYear}</span>}
              <span>{isTV(mo) ? "TV" : "Movie"}</span>
            </>
          )}
        </div>
        {!isBook && (
          <div className="cr-sub">
            <ScreenRatings mo={mo} />
          </div>
        )}
      </div>
      <div className="cr-actions cr-actions--queue">
        <div className="cr-move">
          <IconBtn onClick={() => onMove("up")} title="Move up" slot="cr-move">
            <ChevronUp className="size-4" style={{ opacity: isFirst ? 0.3 : 1 }} />
          </IconBtn>
          <IconBtn onClick={() => onMove("down")} title="Move down" slot="cr-move">
            <ChevronDown className="size-4" style={{ opacity: isLast ? 0.3 : 1 }} />
          </IconBtn>
        </div>
        <IconBtn onClick={onTop} title="Send to top">
          <ChevronsUp className="size-4" style={{ opacity: isFirst ? 0.3 : 1 }} />
        </IconBtn>
        <Stop>{isBook ? <AddBookLogButton book={be} /> : <AddLog movie={mo} />}</Stop>
        <IconBtn onClick={onRemove} title="Remove from Up Next (stays on watchlist)">
          <X className="size-4" />
        </IconBtn>
      </div>
    </div>
  );
});
