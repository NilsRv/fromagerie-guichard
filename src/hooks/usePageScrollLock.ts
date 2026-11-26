import { useLayoutEffect } from "react";

const locks = new Set<symbol>();
let restoreViewport: (() => void) | undefined;

function lockViewport() {
  const root = document.documentElement;
  const overflow = root.style.overflowY;
  const overscroll = root.style.overscrollBehaviorY;
  root.style.overflowY = "hidden";
  root.style.overscrollBehaviorY = "none";
  let touch: { x: number; y: number } | undefined;
  const start = (event: TouchEvent) => {
    touch =
      event.touches.length === 1
        ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
        : undefined;
  };
  const move = (event: TouchEvent) => {
    if (!touch || event.touches.length !== 1) return;
    const next = event.touches[0];
    const dx = touch.x - next.clientX,
      dy = touch.y - next.clientY;
    touch = { x: next.clientX, y: next.clientY };
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const delta = horizontal ? dx : dy;
    if (!delta) return;
    // Safari may chain a gesture from a modal's boundary to the page.
    // Allow only an inner scroller that can consume this movement.
    for (const node of event.composedPath()) {
      if (
        !(node instanceof HTMLElement) ||
        node === root ||
        node === document.body
      )
        continue;
      const size = horizontal
        ? node.scrollWidth - node.clientWidth
        : node.scrollHeight - node.clientHeight;
      if (size <= 1) continue;
      const style = getComputedStyle(node);
      if (!/auto|scroll/.test(horizontal ? style.overflowX : style.overflowY))
        continue;
      const position = horizontal ? node.scrollLeft : node.scrollTop;
      if ((delta < 0 && position > 0) || (delta > 0 && position < size - 1))
        return;
    }
    if (event.cancelable) event.preventDefault();
  };
  document.addEventListener("touchstart", start, { passive: true });
  document.addEventListener("touchmove", move, { passive: false });
  return () => {
    document.removeEventListener("touchstart", start);
    document.removeEventListener("touchmove", move);
    root.style.overflowY = overflow;
    root.style.overscrollBehaviorY = overscroll;
  };
}

/** Lock the viewport, preserving sticky navigation and nested modal scrolling. */
export function usePageScrollLock(active = true) {
  useLayoutEffect(() => {
    if (!active) return;
    const token = Symbol("scroll-lock");
    if (!locks.size) restoreViewport = lockViewport();
    locks.add(token);
    return () => {
      locks.delete(token);
      if (!locks.size) {
        restoreViewport?.();
        restoreViewport = undefined;
      }
    };
  }, [active]);
}
