import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Lenis from "lenis";
import { routeName } from "../../shared/routes";
export function useShopNavigation() {
  const [path, setPath] = useState(routeName);
  const lenis = useRef<Lenis>(null);
  const activeRoute = useRef(path);
  const scrollPositions = useRef(new Map<string, number>());
  activeRoute.current = path;
  const pageAnimation = useRef<Animation>(null);
  const showPage = useCallback((destination: string, position: number) => {
    pageAnimation.current?.cancel();
    pageAnimation.current = null;
    flushSync(() => setPath(destination));
    // Mount first: the new document height must exist before restoring scroll.
    lenis.current?.resize();
    lenis.current?.scrollTo(position, { immediate: true });
    window.scrollTo({ top: position, behavior: "instant" });
    const main = document.getElementById("main");
    if (!main || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    // Only animate opacity: fixed/sticky children retain their positioning.
    const animation = main.animate([{ opacity: 0.6 }, { opacity: 1 }], {
      duration: 260,
      easing: "cubic-bezier(0.2, 0, 0.2, 1)",
    });
    pageAnimation.current = animation;
    animation.onfinish = () => {
      animation.cancel();
      if (pageAnimation.current === animation) pageAnimation.current = null;
    };
  }, []);
  const navigate = useCallback(
    (to: string) => {
      if (routeName() === to) {
        if (to === "/") {
          const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
          if (lenis.current && !reduce.matches)
            lenis.current.scrollTo(0, {
              duration: 1.2,
              easing: (t: number) => 1 - Math.pow(1 - t, 4),
              lerp: 0,
            });
          else window.scrollTo({ top: 0, behavior: "instant" });
        }
        return;
      }
      scrollPositions.current.set(path, window.scrollY);
      history.pushState({ from: path }, "", to);
      showPage(to, 0);
      document.getElementById("main")?.focus({ preventScroll: true });
    },
    [path, showPage],
  );
  useEffect(() => {
    const previousRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    const pop = () => {
      scrollPositions.current.set(activeRoute.current, window.scrollY);
      const destination = routeName();
      showPage(destination, scrollPositions.current.get(destination) ?? 0);
    };
    window.addEventListener("popstate", pop);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!reduce.matches) {
      lenis.current = new Lenis({
        autoRaf: true,
        duration: 1.05,
        smoothWheel: true,
        anchors: true,
      });
    }
    // Match the smooth-scroll lifecycle to the viewport lock used by the menu.
    // Overflow alone cannot stop an already-running programmatic animation.
    const syncScrollLock = () => {
      if (document.documentElement.style.overflowY === "hidden")
        lenis.current?.stop();
      else lenis.current?.start();
    };
    const scrollLock = new MutationObserver(syncScrollLock);
    scrollLock.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style"],
    });
    syncScrollLock();
    return () => {
      scrollLock.disconnect();
      pageAnimation.current?.cancel();
      history.scrollRestoration = previousRestoration;
      window.removeEventListener("popstate", pop);
      lenis.current?.destroy();
    };
  }, [showPage]);

  return { path, navigate };
}
