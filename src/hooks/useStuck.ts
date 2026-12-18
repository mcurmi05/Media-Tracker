import { useEffect, useRef, useState } from "react";

// True while a position: sticky element is actually pinned (its top has
// reached `offset`px from the viewport top). Lets a sticky bar stay invisible
// chrome until it's stuck, then grow a background so content scrolls under it.
export function useStuck<T extends HTMLElement>(offset = 56) {
  const ref = useRef<T | null>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    let raf = 0;
    const check = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        setStuck(window.scrollY > 0 && el.getBoundingClientRect().top <= offset + 0.5);
      });
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [offset]);
  return { ref, stuck };
}
