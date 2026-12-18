import { useParams, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { getMovieById, getTitleArt, getRecommendations } from "../services/api";
import { upsertMovie } from "../services/movieMetadata";
import { supabase } from "../services/supabase-client";
import PosterEditModal from "../components/media/PosterEditModal";
import { useImdbRating } from "../contexts/ImdbRatingsContext";
import "../styles/media/MediaDetails.css";
import ReleaseAndRunTime from "../components/media/ReleaseAndRunTime";
import IMDBInfo from "../components/media/IMDBInfo";
import LetterboxdInfo from "../components/media/LetterboxdInfo";
import MediaGenres from "../components/media/MediaGenres";
import MovieRatingStar from "../components/media/MovieRatingStar";
import CastList from "../components/media/CastList";
import RatingHistogram from "../components/media/RatingHistogram";
import ExternalReviews from "../components/media/ExternalReviews";
import RatingDetails from "../components/common/RatingDetails";
import ScrollStrip from "../components/layout/ScrollStrip";
import EpisodeModal from "../components/media/EpisodeModal";
import AddLog from "../components/media/AddLog";
import WatchedTick from "../components/media/WatchedTick";
import AddWatchlist from "../components/media/AddWatchlist";
import AddToList from "../components/common/AddToList";
import { useRatings } from "../contexts/UserRatingsContext";
import { useCovers } from "../contexts/UserCoversContext";
import { getRatingForMovie } from "../services/ratingsfromtable";
import { getMyListsWithMedia } from "../services/lists";
import { useAuth } from "../contexts/AuthContext";
import { getWatchStatus, saveWatchStatus } from "../services/watchStatus";
import Loader from "../components/layout/Loader";
import PeopleLinks from "../components/common/PeopleLinks";
import { formatEpisodeDate } from "../utils/localDate";

function MediaDetails() {
  const { mediaType, tmdbId } = useParams();
  const navigate = useNavigate();
  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [backdropLoaded, setBackdropLoaded] = useState(false);
  const [selectedEpisode, setSelectedEpisode] = useState(null);
  const [movieEntryId, setMovieEntryId] = useState(null);
  const [art, setArt] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [lightboxArt, setLightboxArt] = useState(null);
  const [showPosterEdit, setShowPosterEdit] = useState(false);
  const [watchStatus, setWatchStatus] = useState({});
  // Shared by the rating histogram and the reviews section below it.
  const [reviewSource, setReviewSource] = useState("imdb");
  // The viewer's own lists this title already appears on.
  const [inLists, setInLists] = useState([]);
  const { userRatings, deleteRatingHistoryEvent } = useRatings();
  const { coverFor } = useCovers();
  const { user } = useAuth();

  // Hold the loader until the live IMDb rating resolves (undefined = pending).
  // movie?.id is the tconst; if absent the hook is a no-op and imdbReady stays true.
  const imdbLive = useImdbRating(movie?.id || undefined);
  const imdbReady = !movie?.id || imdbLive !== undefined;

  useEffect(() => {
    const fetchMovieDetails = async () => {
      try {
        // Copy: getMovieById hands back a shared cached object.
        const fetched = await getMovieById(mediaType, tmdbId);
        const movie = fetched ? { ...fetched } : fetched;
        // Look up the shared entry once before first paint: it gives us the id
        // to key watch status / "everywhere" poster edits against, plus any
        // user-chosen everywhere poster. Applying the cover here (rather than in
        // a follow-up effect) avoids a flash of the TMDB poster before the
        // override loads.
        if (movie) {
          const { data: entry } = await supabase
            .from("media_entries")
            .select("id, cover_url")
            .eq("media_type", movie.media_type)
            .eq("tmdb_id", movie.tmdb_id)
            .limit(1)
            .maybeSingle();
          if (entry?.cover_url) movie.primaryImage = entry.cover_url;
          if (entry?.id) setMovieEntryId(entry.id);
          // Refresh the cached metadata in the background; keep the resolved id.
          upsertMovie(movie).then((entryId) => {
            if (entryId) setMovieEntryId(entryId);
          });
        }
        setMovie(movie);
      } catch (err) {
        setError("Failed to load movie details");
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchMovieDetails();
  }, [mediaType, tmdbId]);

  // Backdrop art collage for the bottom of the page. Fetched fresh each open,
  // never stored (one TMDB call per title view).
  useEffect(() => {
    if (tmdbId == null) return;
    let live = true;
    setArt([]);
    setRecommendations([]);
    getTitleArt(mediaType, tmdbId).then((list) => {
      if (live) setArt(Array.isArray(list) ? list : []);
    });
    getRecommendations(mediaType, tmdbId).then((list) => {
      if (live) setRecommendations(Array.isArray(list) ? list : []);
    });
    return () => {
      live = false;
    };
  }, [mediaType, tmdbId]);

  // Which of the user's own lists this title is already on.
  useEffect(() => {
    if (!user || tmdbId == null) {
      setInLists([]);
      return;
    }
    let active = true;
    getMyListsWithMedia(user.id, {
      media_type: mediaType,
      item_data: { tmdb_id: tmdbId },
    })
      .then((rows) => {
        if (active) setInLists(rows);
      })
      .catch((err) => console.error("Failed to load lists for title:", err));
    return () => {
      active = false;
    };
  }, [user, mediaType, tmdbId]);

  // Load this user's watch status for the title once we have its movies row id.
  useEffect(() => {
    if (!user || !movieEntryId || movie?.media_type !== "tv") return;
    let active = true;
    getWatchStatus(user.id, movieEntryId).then((s) => {
      if (active) setWatchStatus(s || {});
    });
    return () => {
      active = false;
    };
  }, [user, movieEntryId, movie?.media_type]);

  if (loading || !imdbReady) return <Loader />;
  if (error) return <div className="error">{error}</div>;
  if (!movie) return <div className="error">Movie not found</div>;

  const getYouTubeVideoId = (url) => {
    const regex =
      /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:[^/\n\s]+\/\S+\/|(?:v|e(?:mbed)?)\/|\S*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
    const match = url.match(regex);
    return match ? match[1] : null;
  };

  const openEpisode = (ep, season) =>
    setSelectedEpisode({
      ...ep,
      _seasonName: season.name,
      _seasonNumber: season.season_number,
    });

  // ----- Watch status helpers (TV only) -----
  const isEpisodeWatched = (seasonNumber, epNumber) =>
    (watchStatus[seasonNumber] || []).includes(epNumber);

  const seasonWatchedCount = (season) =>
    season.episodes.filter((ep) =>
      isEpisodeWatched(season.season_number, ep.episode_number)
    ).length;

  const isSeasonFullyWatched = (season) =>
    season.episodes.length > 0 &&
    seasonWatchedCount(season) === season.episodes.length;

  const persistStatus = (next) => {
    if (user && movieEntryId) saveWatchStatus(user.id, movieEntryId, next);
  };

  // Optional watched date per episode, stored alongside the watched flags in the
  // same status jsonb (under a `_dates` sibling). Null/absent is fine - recording
  // when an episode was watched is entirely optional.
  const episodeWatchedDate = (seasonNumber, epNumber) =>
    watchStatus._dates?.[seasonNumber]?.[epNumber] || null;

  const toggleEpisodeWatched = (seasonNumber, epNumber) => {
    setWatchStatus((prev) => {
      const set = new Set(prev[seasonNumber] || []);
      const dates = { ...(prev._dates || {}) };
      const seasonDates = { ...(dates[seasonNumber] || {}) };
      if (set.has(epNumber)) {
        set.delete(epNumber);
        delete seasonDates[epNumber];
      } else {
        set.add(epNumber);
      }
      const next = { ...prev };
      if (set.size === 0) delete next[seasonNumber];
      else next[seasonNumber] = Array.from(set).sort((a, b) => a - b);
      if (Object.keys(seasonDates).length === 0) delete dates[seasonNumber];
      else dates[seasonNumber] = seasonDates;
      if (Object.keys(dates).length === 0) delete next._dates;
      else next._dates = dates;
      persistStatus(next);
      return next;
    });
  };

  const setEpisodeWatchedDate = (seasonNumber, epNumber, isoDate) => {
    setWatchStatus((prev) => {
      const dates = { ...(prev._dates || {}) };
      dates[seasonNumber] = {
        ...(dates[seasonNumber] || {}),
        [epNumber]: isoDate,
      };
      const next = { ...prev, _dates: dates };
      persistStatus(next);
      return next;
    });
  };

  const clearEpisodeWatchedDate = (seasonNumber, epNumber) => {
    setWatchStatus((prev) => {
      if (!prev._dates?.[seasonNumber]?.[epNumber]) return prev;
      const dates = { ...(prev._dates || {}) };
      const seasonDates = { ...(dates[seasonNumber] || {}) };
      delete seasonDates[epNumber];
      if (Object.keys(seasonDates).length === 0) delete dates[seasonNumber];
      else dates[seasonNumber] = seasonDates;
      const next = { ...prev };
      if (Object.keys(dates).length === 0) delete next._dates;
      else next._dates = dates;
      persistStatus(next);
      return next;
    });
  };

  const toggleSeasonWatched = (season) => {
    setWatchStatus((prev) => {
      const fully =
        season.episodes.length > 0 &&
        season.episodes.every((ep) =>
          (prev[season.season_number] || []).includes(ep.episode_number)
        );
      const next = { ...prev };
      if (fully) delete next[season.season_number];
      else
        next[season.season_number] = season.episodes.map(
          (ep) => ep.episode_number
        );
      persistStatus(next);
      return next;
    });
  };

  return (
    <div className="page-container">
      {showPosterEdit && (
        <PosterEditModal
          open
          entryId={movieEntryId}
          mediaType={movie.media_type}
          tmdbId={movie.tmdb_id}
          title={movie.primaryTitle}
          currentImage={movie.primaryImage}
          onClose={() => setShowPosterEdit(false)}
        />
      )}
      {movie.backdropImageHD && (
        <div className="media-backdrop-hero">
          <img
            src={movie.backdropImageHD}
            alt=""
            aria-hidden="true"
            className={`media-backdrop-img${backdropLoaded ? " loaded" : ""}`}
            onLoad={() => setBackdropLoaded(true)}
          />
        </div>
      )}
      <div className="media-details">
        {/* Hero: poster overlapping the banner's bottom edge, with title + meta */}
        <div className="hero-row">
          <div className="hero-poster-wrap">
            <img
              className="hero-poster"
              src={
                coverFor(movieEntryId) ||
                movie.primaryImage ||
                "/images/placeholderimage.jpg"
              }
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = "/images/placeholderimage.jpg";
              }}
              alt={movie.primaryTitle}
            />
            {movie.tmdb_id != null && (
              <button
                type="button"
                className="hero-poster-edit"
                title="Change poster"
                onClick={() => setShowPosterEdit(true)}
              >
                <svg
                  width="30"
                  height="30"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                </svg>
              </button>
            )}
          </div>
          <div className="hero-info">
            <div className="title-row">
              <h1 className="title">{movie.primaryTitle}</h1>
              <div className="hero-actions">
                <div className="star-container">
                  <MovieRatingStar movie={movie}></MovieRatingStar>
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    position: "relative",
                    top: "1px",
                    marginLeft: "-3px",
                  }}
                >
                  <AddWatchlist movie={movie} needMoreDetail={false}></AddWatchlist>
                  <AddLog movie={movie} needMoreDetail={false}></AddLog>
                  <AddToList movie={movie} />
                  <WatchedTick movie={movie} />
                </div>
                {/* Rank badge only if rated 10; no controls here */}
                {(() => {
                  const rating = getRatingForMovie(userRatings, movie);
                  if (!rating || Number(rating.rating) !== 10) return null;
                  const rank = rating.ranking;
                  const badgeStyle = {
                    background:
                      rank === 1
                        ? "linear-gradient(135deg,#FFD700,#E6C200)"
                        : rank === 2
                        ? "linear-gradient(135deg,#C0C0C0,#A9A9A9)"
                        : rank === 3
                        ? "linear-gradient(135deg,#CD7F32,#B87333)"
                        : "#444",
                    color: rank ? "#000" : "#fff",
                    borderRadius: 10,
                    padding: "2px 8px",
                    fontSize: "0.85rem",
                    minWidth: 42,
                    textAlign: "center",
                  };
                  return (
                    <span style={badgeStyle}>
                      {rank ? `#${rank}` : "Unranked"}
                    </span>
                  );
                })()}
              </div>
            </div>
            <div className="subtitle">
              <ReleaseAndRunTime movie={movie} />·
              <IMDBInfo
                movie={movie}
                className="media-details-imdb"
                useLiveRating
              ></IMDBInfo>
              {movie.media_type === "movie" && (
                <>
                  ·
                  <LetterboxdInfo movie={movie} live />
                </>
              )}
            </div>
          </div>
          {movie.media_type === "movie" ? (
            <div className="director-and-writer">
              {movie.directors?.length > 0 && (
                <p>
                  <span className="bold-span">Directed by</span>{" "}
                  <PeopleLinks people={movie.directors} navigate={navigate} />
                </p>
              )}
              {movie.writers?.length > 0 && (
                <p>
                  <span className="bold-span">Written by</span>{" "}
                  <PeopleLinks people={movie.writers} navigate={navigate} />
                </p>
              )}
              {movie.budget ? (
                <p>
                  <span className="bold-span">Budget</span> $
                  {movie.budget.toLocaleString("en-US")} USD
                </p>
              ) : null}
            </div>
          ) : movie.media_type === "tv" ? (
            <div className="director-and-writer">
              {movie.creators?.length > 0 && (
                <p>
                  <span className="bold-span">Created by</span>{" "}
                  <PeopleLinks people={movie.creators} navigate={navigate} />
                </p>
              )}
            </div>
          ) : null}
        </div>

        {/* The rated date and the lists this title sits in, on their own row
            above the cast: in the hero they crowded the title block, which
            wrapped badly on narrow screens. */}
        <div className="media-details-meta-row">
          {/* Same "Rated: ..." line and history the Ratings page shows. */}
          {(() => {
            const rated = getRatingForMovie(userRatings, movie);
            if (!rated) return null;
            return (
              <RatingDetails
                title={movie.primaryTitle}
                createdAt={rated.created_at}
                updatedAt={rated.updated_at}
                previousRating={rated.previous_rating}
                dateUnknown={rated.date_unknown}
                history={rated.rating_history}
                onDeleteEvent={(idx) =>
                  deleteRatingHistoryEvent(rated.movie_entry_id, idx)
                }
              />
            );
          })()}
          {inLists.length > 0 && (
            <div className="media-details-in-lists">
              <span className="media-details-in-lists-label">In</span>
              {inLists.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className="media-details-list-chip"
                  onClick={() => navigate(`/lists/${l.id}`)}
                >
                  {l.title}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="cast-list">
          <CastList movie={movie} />
        </div>

        {/* Trailer */}
        {movie.trailer && (
          <iframe
            className="youtube-embed"
            src={`https://www.youtube.com/embed/${getYouTubeVideoId(
              movie.trailer
            )}?autoplay=1&mute=1&controls=1&loop=1&playlist=${getYouTubeVideoId(
              movie.trailer
            )}`}
            title={`${movie.primaryTitle} - Trailer`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          ></iframe>
        )}

        {/* Description + genres */}
        <div className="info-row">
          <div className="description-container">
            <p className="description">{movie.description}</p>
          </div>
          <MediaGenres movie={movie}></MediaGenres>
        </div>

        {movie.media_type === "tv" &&
          movie.seasons &&
          movie.seasons.length > 0 && (
            <div className="seasons-section">
              <p className="seasons-section-title">Seasons &amp; Episodes</p>
              {movie.seasons.map((season) => (
                <div key={season.season_number} className="season-block">
                  <div className="season-header">
                    <p className="season-name">
                      {season.name}
                      {season.air_date && (
                        <span className="season-year">
                          {" "}
                          ({season.air_date.slice(0, 4)})
                        </span>
                      )}
                    </p>
                    <span className="season-ep-count">
                      {season.episode_count} episodes
                    </span>
                    {user && season.episodes.length > 0 && (
                      <div className="season-actions">
                        {seasonWatchedCount(season) > 0 && (
                          <span className="season-progress">
                            {seasonWatchedCount(season)}/
                            {season.episodes.length} watched
                          </span>
                        )}
                        <button
                          className={`season-watch-btn${
                            isSeasonFullyWatched(season) ? " done" : ""
                          }`}
                          onClick={() => toggleSeasonWatched(season)}
                        >
                          {isSeasonFullyWatched(season)
                            ? `${String.fromCharCode(10003)} Season watched`
                            : "Mark season watched"}
                        </button>
                      </div>
                    )}
                  </div>
                  <ScrollStrip
                    className="episodes-scroll"
                    wrapClassName="md-episodes-strip"
                  >
                    {season.episodes.map((ep) => (
                      <div
                        key={ep.episode_number}
                        className={`episode-card${
                          isEpisodeWatched(
                            season.season_number,
                            ep.episode_number
                          )
                            ? " watched"
                            : ""
                        }`}
                        onClick={() => openEpisode(ep, season)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openEpisode(ep, season);
                          }
                        }}
                      >
                        {user && (
                          <button
                            className="episode-watch-toggle"
                            title={
                              isEpisodeWatched(
                                season.season_number,
                                ep.episode_number
                              )
                                ? "Mark as unwatched"
                                : "Mark as watched"
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleEpisodeWatched(
                                season.season_number,
                                ep.episode_number
                              );
                            }}
                          >
                            {String.fromCharCode(10003)}
                          </button>
                        )}
                        <img
                          className="episode-still"
                          src={ep.still || "/images/placeholderimage.jpg"}
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = "/images/placeholderimage.jpg";
                          }}
                          alt={ep.name}
                        />
                        <div className="episode-meta">
                          <p className="episode-label">
                            E{ep.episode_number}
                            {ep.runtime ? ` · ${ep.runtime}m` : ""}
                          </p>
                          <p className="episode-name">{ep.name}</p>
                          {ep.air_date && (
                            <p className="episode-date">
                              {formatEpisodeDate(ep.air_date)}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </ScrollStrip>
                </div>
              ))}
            </div>
          )}

        {/* The chart owns the IMDb/Letterboxd tabs; the reviews follow them. */}
        <RatingHistogram
          imdbId={movie.id}
          tmdbId={movie.tmdb_id}
          mediaType={movie.media_type}
          source={reviewSource}
          onSourceChange={setReviewSource}
        />
        <ExternalReviews
          imdbId={movie.id}
          tmdbId={movie.tmdb_id}
          mediaType={movie.media_type}
          source={reviewSource}
        />

        {recommendations.length > 0 && (
          <div className="md-recs-section">
            <h3 className="art-collage-title">
              If you liked this, you might like
            </h3>
            <ScrollStrip className="md-recs-strip" wrapClassName="md-recs-wrap">
              {recommendations.map((rec) => (
                <button
                  key={`${rec.media_type}-${rec.tmdb_id}`}
                  type="button"
                  className="md-rec-card"
                  onClick={() =>
                    navigate(
                      `/mediadetails/${rec.media_type}/${rec.tmdb_id}`,
                    )
                  }
                >
                  <img
                    className="md-rec-poster"
                    src={rec.primaryImage || "/images/placeholderimage.jpg"}
                    alt={rec.primaryTitle}
                    loading="lazy"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = "/images/placeholderimage.jpg";
                    }}
                  />
                  <span className="md-rec-title">{rec.primaryTitle}</span>
                  {rec.startYear && (
                    <span className="md-rec-year">{rec.startYear}</span>
                  )}
                </button>
              ))}
            </ScrollStrip>
          </div>
        )}

        {art.length > 0 && (
          <div className="art-collage-section">
            <h3 className="art-collage-title">Photos</h3>
            {["backdrop", "poster", "logo"].map((type) => {
              const items = art.filter(
                (a) => (a.type || "backdrop") === type,
              );
              if (items.length === 0) return null;
              const label = { backdrop: "Backdrops", poster: "Posters", logo: "Logos" }[type];
              return (
                <div key={type} className="art-collage-group">
                  <h4 className="art-collage-subhead">{label}</h4>
                  <div className={`art-collage art-collage-${type}`}>
                  {items.map((a) => (
                    <button
                      key={a.full}
                      type="button"
                      className="art-collage-item"
                      onClick={() => setLightboxArt(a.full)}
                    >
                      <img src={a.thumb} alt="" loading="lazy" />
                    </button>
                  ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {lightboxArt && (
        <div
          className="art-lightbox"
          onClick={() => setLightboxArt(null)}
          role="button"
          tabIndex={-1}
        >
          <img src={lightboxArt} alt="" />
        </div>
      )}

      {selectedEpisode && (
        <EpisodeModal
          episode={selectedEpisode}
          onClose={() => setSelectedEpisode(null)}
          canEdit={!!user}
          isWatched={isEpisodeWatched(
            selectedEpisode._seasonNumber,
            selectedEpisode.episode_number
          )}
          onToggleWatched={() =>
            toggleEpisodeWatched(
              selectedEpisode._seasonNumber,
              selectedEpisode.episode_number
            )
          }
          watchedDate={episodeWatchedDate(
            selectedEpisode._seasonNumber,
            selectedEpisode.episode_number
          )}
          onSetDate={(iso) =>
            setEpisodeWatchedDate(
              selectedEpisode._seasonNumber,
              selectedEpisode.episode_number,
              iso
            )
          }
          onClearDate={() =>
            clearEpisodeWatchedDate(
              selectedEpisode._seasonNumber,
              selectedEpisode.episode_number
            )
          }
        />
      )}
    </div>
  );
}

export default MediaDetails;
