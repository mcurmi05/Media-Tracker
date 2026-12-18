import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

// Shared list paging: a page-size cap (number or "all") plus prev/next paging.
// `resetKey` should encode the active filters/sort so the page snaps back to 1
// whenever the list is resized or reordered. Same behaviour as the Log page.
//
// The hook only holds state (so it can be called before any early return); the
// count-dependent bounds are derived separately via pageBounds() at render time
// once the filtered list length is known.
// Page + page size per history entry, so Back from a details page lands on
// the same page of the list (scroll position is restored by App's
// ScrollManager on top of that).
const remembered = new Map<string, { page: number; pageSize: number | "all" }>();

export function usePagination(resetKey: string, initialPageSize: number | "all" = 50) {
  const { key: entryKey } = useLocation();
  const saved = remembered.get(entryKey);
  const [pageSize, setPageSize] = useState<number | "all">(saved?.pageSize ?? initialPageSize);
  const [page, setPage] = useState(saved?.page ?? 0);

  useEffect(() => {
    remembered.set(entryKey, { page, pageSize });
  }, [entryKey, page, pageSize]);

  // Any filter/sort/page-size change sends the user back to page 1. Compares
  // against the last seen values (not a "first run" flag, which StrictMode's
  // double effect run would trip) so a restored page isn't reset on mount.
  const last = useRef({ resetKey, pageSize });
  useEffect(() => {
    if (last.current.resetKey === resetKey && last.current.pageSize === pageSize) return;
    last.current = { resetKey, pageSize };
    setPage(0);
  }, [resetKey, pageSize]);

  return { page, setPage, pageSize, setPageSize };
}

export function pageBounds(
  page: number,
  pageSize: number | "all",
  totalCount: number,
) {
  const totalPages =
    pageSize === "all" ? 1 : Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pageStart = pageSize === "all" ? 0 : safePage * pageSize;
  const pageEnd = pageSize === "all" ? Infinity : pageStart + pageSize;
  const shownFrom = totalCount === 0 ? 0 : pageStart + 1;
  const shownTo = Math.min(
    pageSize === "all" ? totalCount : pageStart + pageSize,
    totalCount,
  );
  return { totalPages, safePage, pageStart, pageEnd, shownFrom, shownTo };
}
