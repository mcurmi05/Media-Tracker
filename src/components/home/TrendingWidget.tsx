import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useCache } from "../../contexts/PopularMoviesCacheContext";
import { useCovers } from "../../contexts/UserCoversContext";
import { useImdbRating } from "../../contexts/ImdbRatingsContext";
import { useLetterboxdRating } from "../../contexts/LetterboxdRatingsContext";
import { makeNavHandlers } from "../../utils/navClick";
import { PRESS_HANDLERS } from "../../utils/pressHandlers";
import { CoverStrip, Section, Spinner } from "./CoverStrip";
import "../../styles/home/TrendingWidget.css";

const PLACEHOLDER = "/images/placeholderimage.jpg";
const STRIP_COUNT = 20;

function Ratings({ mo }) {
  const imdb = useImdbRating(mo?.id || undefined);
  const lb = useLetterboxdRating(
    mo?.media_type === "movie" ? mo?.tmdb_id : undefined,
  );
  return (
    <>
      {imdb?.rating != null && (
        <span className="tw-pill">
          <img src="/images/imdbicon.png" alt="IMDb" />
          {Number(imdb.rating).toFixed(1)}
        </span>
      )}
      {lb?.rating != null && (
        <span className="tw-pill">
          <img src="/images/letterboxdicon.png" alt="Letterboxd" />
          {Number(lb.rating).toFixed(1)}
        </span>
      )}
    </>
  );
}

// Backdrop banner for one of the top 3. Same feel as the old Trending page:
// backdrop behind, dark gradient, rank, poster and text on top.
function Banner({ mo, rank, poster }) {
  const navigate = useNavigate();
  return (
    <div
      className="tw-banner"
      style={{ backgroundImage: `url(${mo.backdropImage || mo.primaryImage})` }}
      {...PRESS_HANDLERS}
      {...makeNavHandlers(navigate, `/mediadetails/${mo.media_type}/${mo.tmdb_id}`)}
    >
      <div className="tw-banner-shade" />
      <span className="tw-rank">#{rank}</span>
      <div className="tw-banner-body">
        <img
          className="tw-banner-poster"
          src={poster || PLACEHOLDER}
          alt=""
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = PLACEHOLDER;
          }}
        />
        <div className="tw-banner-text">
          <p className="tw-banner-title">{mo.primaryTitle}</p>
          <div className="tw-banner-meta">
            {mo.startYear && <span>{mo.startYear}</span>}
            <Ratings mo={mo} />
            {(mo.interests || []).slice(0, 2).map((g) => (
              <span key={g} className="tw-genre">{g}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TrendingWidget() {
  const navigate = useNavigate();
  const { popularMovies, popularMoviesLoaded, popularTV, popularTVLoaded } =
    useCache();
  const { coverForTmdb } = useCovers();
  const [type, setType] = useState(() => {
    try {
      return localStorage.getItem("trendingMediaType") === "tv" ? "tv" : "movies";
    } catch {
      return "movies";
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("trendingMediaType", type);
    } catch {
      /* ignore */
    }
  }, [type]);

  const posterOf = (mo) => coverForTmdb(mo.media_type, mo.tmdb_id) || mo.primaryImage;

  const list = useMemo(() => {
    const raw = (type === "movies" ? popularMovies : popularTV) || [];
    const seen = new Set();
    return raw.filter((mo) => {
      if (seen.has(mo.tmdb_id)) return false;
      seen.add(mo.tmdb_id);
      return true;
    });
  }, [type, popularMovies, popularTV]);
  const loaded = type === "movies" ? popularMoviesLoaded : popularTVLoaded;

  const top = list.slice(0, 3);
  const tiles = list.slice(3, 3 + STRIP_COUNT).map((mo, i) => ({
    key: `${mo.media_type}-${mo.tmdb_id}`,
    cover: posterOf(mo),
    title: mo.primaryTitle,
    badge: `#${i + 4}`,
    onClick: () => navigate(`/mediadetails/${mo.media_type}/${mo.tmdb_id}`),
  }));

  const toggle = (
    <div className="tw-head-actions">
    <div className="tw-toggle" role="tablist" aria-label="Trending type">
      {[
        ["movies", "Movies"],
        ["tv", "TV"],
      ].map(([v, label]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={type === v}
          data-slot="tw-toggle"
          className={type === v ? "is-active" : ""}
          onClick={() => setType(v)}
        >
          {label}
        </button>
      ))}
    </div>
      <button
        type="button"
        className="hp-fav-edit"
        data-slot="tw-see-all"
        onClick={() => navigate("/trending")}
      >
        <span>Top 100</span>
        <ArrowRight size={13} />
      </button>
    </div>
  );

  return (
    <Section label="Trending" panel className="tw-section" action={toggle}>
      {!loaded && !list.length ? (
        <div className="hp-strip-loading">
          <Spinner />
        </div>
      ) : (
        <>
          {top.length > 0 && (
            <div className="tw-banners">
              {top.map((mo, i) => (
                <Banner
                  key={`${mo.media_type}-${mo.tmdb_id}`}
                  mo={mo}
                  rank={i + 1}
                  poster={posterOf(mo)}
                />
              ))}
            </div>
          )}
          <CoverStrip tiles={tiles} empty="Nothing trending right now." />
        </>
      )}
    </Section>
  );
}
