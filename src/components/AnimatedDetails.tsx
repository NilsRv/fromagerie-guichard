import type { MouseEvent, ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export function AnimatedDetails({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const animation = useRef<Animation>(null);
  const textAnimation = useRef<Animation>(null);
  const target = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const cancelAnimations = useCallback(() => {
    animation.current?.cancel();
    textAnimation.current?.cancel();
    animation.current = null;
    textAnimation.current = null;
  }, []);
  useEffect(() => cancelAnimations, [cancelAnimations]);
  function toggle(e: MouseEvent<HTMLElement>) {
    e.preventDefault();
    const element = details.current;
    const text = content.current;
    const summary = element?.querySelector("summary");
    if (!element || !text || !summary) return;
    const wasOpen = element.open;
    const height = element.getBoundingClientRect().height;
    const opacity = getComputedStyle(text).opacity;
    cancelAnimations();
    const opening = !target.current;
    target.current = opening;
    setExpanded(opening);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      element.open = opening;
      element.style.overflow = "";
      return;
    }
    element.open = true;
    const summaryHeight = summary.getBoundingClientRect().height;
    const style = getComputedStyle(element);
    const borderHeight =
      parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
    const end =
      summaryHeight +
      (opening ? text.getBoundingClientRect().height : 0) +
      borderHeight;
    element.style.overflow = "hidden";
    animation.current = element.animate(
      [{ height: `${height}px` }, { height: `${end}px` }],
      { duration: 420, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
    );
    textAnimation.current = text.animate(
      [
        { opacity: opening && !wasOpen ? 0 : opacity },
        { opacity: opening ? 1 : 0 },
      ],
      {
        duration: opening ? 300 : 220,
        delay: opening ? 80 : 0,
        fill: "both",
        easing: "ease-in-out",
      },
    );
    animation.current.onfinish = () => {
      element.open = opening;
      element.style.overflow = "";
      cancelAnimations();
    };
  }
  return (
    <details ref={details} className="plateau-composition">
      <summary aria-expanded={expanded} onClick={toggle}>
        {title}
        <ChevronDown size={18} />
      </summary>
      <div ref={content}>{children}</div>
    </details>
  );
}
