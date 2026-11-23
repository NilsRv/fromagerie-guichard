import { useLayoutEffect, useRef } from "react";

function resize(field: HTMLTextAreaElement) {
  field.style.height = "auto";
  const style = getComputedStyle(field);
  const borders =
    parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
  const max = parseFloat(style.maxHeight) || Infinity;
  const min = parseFloat(style.minHeight) || 0;
  const height = field.scrollHeight + borders;
  field.style.height = `${Math.max(min, Math.min(max, height))}px`;
  field.style.overflowY = height > max ? "auto" : "hidden";
}

// Respect each textarea’s CSS height limits, including unlimited checkout notes.
export function useAutoResizeTextarea(value: string, expanded = true) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (ref.current) resize(ref.current);
  }, [value, expanded]);
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field) return;
    let width = field.getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      const nextWidth = field.getBoundingClientRect().width;
      if (nextWidth !== width) {
        width = nextWidth;
        resize(field);
      }
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, []);
  return ref;
}
