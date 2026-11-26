import { useLayoutEffect, useRef } from "react";

/** Small scroll-driven offsets; the untransformed frame remains the anchor. */
export function usePhotoParallax() {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const section = ref.current;
    if (!section) return;
    const frames = [
      ...section.querySelectorAll<HTMLElement>(".selection-photo"),
    ];
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let animationFrame = 0;
    const update = () => {
      animationFrame = 0;
      const viewportHeight = window.innerHeight;
      // Read all geometry before writing styles to avoid forced layout loops.
      const offsets = frames.map((frame) => {
        if (reducedMotion.matches) return 0;
        const bounds = frame.getBoundingClientRect();
        if (bounds.bottom < -32 || bounds.top > viewportHeight + 32)
          return null;
        return Math.max(
          -1,
          Math.min(
            1,
            (viewportHeight / 2 - bounds.top - bounds.height / 2) /
              ((viewportHeight + bounds.height) / 2),
          ),
        );
      });
      frames.forEach((frame, index) => {
        const offset = offsets[index];
        if (offset !== null)
          frame.style.setProperty("--photo-progress", offset.toFixed(4));
      });
    };
    const schedule = () => {
      if (!animationFrame) animationFrame = requestAnimationFrame(update);
    };
    const configure = () => {
      window.removeEventListener("scroll", schedule);
      if (!reducedMotion.matches)
        window.addEventListener("scroll", schedule, { passive: true });
      update();
    };
    configure();
    window.addEventListener("resize", schedule);
    reducedMotion.addEventListener("change", configure);
    return () => {
      cancelAnimationFrame(animationFrame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reducedMotion.removeEventListener("change", configure);
      frames.forEach((frame) => frame.style.removeProperty("--photo-progress"));
    };
  }, []);
  return ref;
}
