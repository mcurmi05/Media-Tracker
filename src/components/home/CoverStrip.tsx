import { useCallback, useEffect, useRef, useState } from "react";
import "../../styles/pages/Home.css";

// Shared Home building blocks: a section card, the horizontal poster strip
// and its spinner. Pulled out of Home.tsx so the Home widgets can reuse them.

export function Spinner({ className = "" }) {
  return <span className={`hp-spinner ${className}`.trim()} aria-hidden="true" />;
}

export function Section({ label, hint, children, panel, className = "", action }) {
  return (
    <section
      className={`hp-section${panel ? " hp-section-panel" : ""}${
        className ? ` ${className}` : ""
      }`}
    >
      <div className="hp-section-head">
        <h2>{label}</h2>
        {hint && <span className="hp-section-hint">{hint}</span>}
        {action && <div className="hp-section-action">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export function CoverStrip({ tiles, empty, loading, fill }) {
  const stripRef = useRef(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateArrows = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 0);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    updateArrows();
    el.addEventListener("scroll", updateArrows, { passive: true });
    window.addEventListener("resize", updateArrows);
    // Translate vertical wheel scrolling into horizontal movement of the strip.
    const onWheel = (e) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("scroll", updateArrows);
      window.removeEventListener("resize", updateArrows);
      el.removeEventListener("wheel", onWheel);
    };
  }, [updateArrows, tiles.length]);

  const scrollByDir = (dir) => {
    const el = stripRef.current;
    if (!el) return;
    const amount = Math.max(220, el.clientWidth * 0.8);
    el.scrollBy({ left: dir * amount, behavior: "smooth" });
  };

  if (!tiles.length) {
    if (loading)
      return (
        <div className="hp-strip-loading">
          <Spinner />
        </div>
      );
    return <p className="hp-empty">{empty}</p>;
  }

  const tileEls = tiles.map((t, i) => (
    <div
      key={`${t.key || "x"}-${i}`}
      className="cv-tile"
      onClick={t.onClick}
      style={{ cursor: t.onClick ? "pointer" : "default" }}
    >
      <div className="cv-poster">
        <img
          src={t.cover || "/images/placeholderimage.jpg"}
          alt={t.title || ""}
          // Only the first few posters are visible on load; the rest of the
          // strip waits until it's scrolled near.
          loading={i < 8 ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={i < 4 ? "high" : "auto"}
          width="108"
          height="162"
          // In the fill grid every frame is an identical 2:3 box, so let book
          // covers fill it like the movie posters do — otherwise a "contain"
          // cover that isn't exactly 2:3 letterboxes and looks mis-sized.
          style={{ objectFit: fill ? "cover" : t.fit || "cover" }}
          onError={(e) => {
            e.target.onerror = null;
            e.target.src = "/images/placeholderimage.jpg";
          }}
        />
        {t.rank != null && (
          <span className={`cv-rank cv-rank-${t.rank}`}>{t.rank}</span>
        )}
        {t.badge != null && <span className="cv-badge">{t.badge}</span>}
      </div>
    </div>
  ));

  // fill mode: lay the tiles out as a grid that always spans the full column
  // width (each tile = an equal fraction of the column, no horizontal scroll).
  if (fill) {
    return <div className="hp-grid">{tileEls}</div>;
  }

  return (
    <div className="hp-strip-wrap">
      {canLeft && (
        <button
          type="button"
          className="hp-strip-arrow hp-strip-arrow-left"
          onClick={() => scrollByDir(-1)}
          aria-label="Scroll left"
        >
          {String.fromCharCode(0x2039)}
        </button>
      )}
      <div className="hp-strip" ref={stripRef}>
        {tileEls}
      </div>
      {canRight && (
        <button
          type="button"
          className="hp-strip-arrow hp-strip-arrow-right"
          onClick={() => scrollByDir(1)}
          aria-label="Scroll right"
        >
          {String.fromCharCode(0x203a)}
        </button>
      )}
    </div>
  );
}

