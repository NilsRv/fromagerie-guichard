import { useEffect, useRef, useState } from "react";
import { googleReviewsUrl } from "../reviews";
import "../styles/trustindex-reviews.css";

type WidgetInstance = { widget?: HTMLElement; destroy: () => void };
type TrustindexWindow = Window & {
  tiWidgetInstances?: WidgetInstance[];
  renderTrustindexWidgets?: () => void;
};

let library: Promise<void> | undefined;
function loadTrustindexLibrary() {
  if ((window as TrustindexWindow).renderTrustindexWidgets)
    return Promise.resolve();
  library ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.trustindex.io/loader.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      library = undefined;
      reject(new Error("Trustindex indisponible"));
    };
    document.head.append(script);
  });
  return library;
}
type ReviewWidget = HTMLElement & {
  reviewTargetWidth?: number;
  TrustindexWidget?: { resize: () => void };
  TrustindexSliderWidget?: {
    autoPlayTimeout: number;
    autoPlayInterval?: number;
  };
};

function configureReviews(widget: ReviewWidget) {
  if (widget.dataset.layoutId !== "15") return;
  widget.setAttribute("data-review-target-width", "400");
  widget.setAttribute("data-pager-autoplay-timeout", "0");
  widget.querySelector(".ti-next")?.setAttribute("aria-label", "Avis suivant");
  widget
    .querySelector(".ti-prev")
    ?.setAttribute("aria-label", "Avis précédent");
  // Trustindex may initialise synchronously from its cached stylesheet. Keep
  // its live configuration in sync as well as the generated data attributes.
  if (widget.TrustindexWidget) {
    widget.reviewTargetWidth = 400;
    const slider = widget.TrustindexSliderWidget;
    if (slider) {
      slider.autoPlayTimeout = 0;
      clearInterval(slider.autoPlayInterval);
    }
    widget.TrustindexWidget.resize();
  }
}

function useTrustindexWidget(widgetId: string, readySelector: string) {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<
    "waiting" | "loading" | "ready" | "error"
  >("waiting");
  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let started = false;
    let disposed = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    const ready = (event: Event) => {
      const widget = (event as CustomEvent<{ widget: WidgetInstance }>).detail
        ?.widget.widget;
      if (
        !widget ||
        !container.contains(widget) ||
        !container.querySelector(readySelector)
      )
        return;
      clearTimeout(timeout);
      configureReviews(widget as ReviewWidget);
      if (!disposed) setStatus("ready");
    };
    window.addEventListener("widget-ready", ready);
    const keyboard = (event: KeyboardEvent) => {
      if (
        event.key === " " &&
        event.target instanceof HTMLElement &&
        event.target.matches(".ti-next, .ti-prev")
      ) {
        event.preventDefault();
        if (!event.repeat) event.target.click();
      }
    };
    let wheelDistance = 0;
    let lastWheel = 0;
    let lastStep = 0;
    let drag:
      { id: number; x: number; y: number; captured: boolean } | undefined;
    let suppressClick = false;
    const step = (direction: number) => {
      container
        .querySelector<HTMLElement>(direction > 0 ? ".ti-next" : ".ti-prev")
        ?.click();
    };
    const isTrack = (target: EventTarget | null) =>
      target instanceof Element &&
      !!target.closest(".ti-reviews-container-wrapper");
    const wheel = (event: WheelEvent) => {
      if (!isTrack(event.target) || event.ctrlKey) return;
      const delta =
        event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
      if (
        !delta ||
        (!event.shiftKey && Math.abs(event.deltaY) > Math.abs(delta))
      )
        return;
      event.preventDefault();
      const now = performance.now();
      if (
        now - lastWheel > 180 ||
        Math.sign(delta) !== Math.sign(wheelDistance)
      )
        wheelDistance = 0;
      lastWheel = now;
      wheelDistance += delta * (event.deltaMode === 1 ? 16 : 1);
      if (Math.abs(wheelDistance) >= 32 && now - lastStep > 450) {
        step(wheelDistance);
        wheelDistance = 0;
        lastStep = now;
      }
    };
    const pointerDown = (event: PointerEvent) => {
      if (
        event.pointerType !== "mouse" ||
        event.button !== 0 ||
        !isTrack(event.target)
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest("a, button, [role='button']")
      )
        return;
      suppressClick = false;
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        captured: false,
      };
    };
    const pointerMove = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      if (
        !drag.captured &&
        Math.abs(dx) > 8 &&
        Math.abs(dx) > Math.abs(event.clientY - drag.y)
      ) {
        drag.captured = true;
        container.setPointerCapture(event.pointerId);
        container.classList.add("is-dragging");
      }
      if (drag.captured) event.preventDefault();
    };
    const pointerEnd = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      if (drag.captured) {
        suppressClick = true;
        if (
          event.type !== "pointercancel" &&
          Math.abs(event.clientX - drag.x) > 32
        )
          step(drag.x - event.clientX);
        if (container.hasPointerCapture(event.pointerId))
          container.releasePointerCapture(event.pointerId);
      }
      drag = undefined;
      container.classList.remove("is-dragging");
    };
    const click = (event: MouseEvent) => {
      if (suppressClick && event.isTrusted) {
        suppressClick = false;
        event.preventDefault();
        event.stopPropagation();
      }
    };
    container.addEventListener("wheel", wheel, { passive: false });
    container.addEventListener("pointerdown", pointerDown);
    container.addEventListener("pointermove", pointerMove);
    container.addEventListener("pointerup", pointerEnd);
    container.addEventListener("pointercancel", pointerEnd);
    container.addEventListener("click", click, true);
    container.addEventListener("keydown", keyboard);
    async function load() {
      if (started || disposed) return;
      started = true;
      setStatus("loading");
      timeout = setTimeout(() => {
        controller.abort();
        if (!disposed) setStatus("error");
      }, 15000);
      try {
        const [, html] = await Promise.all([
          loadTrustindexLibrary(),
          fetch(
            `https://cdn.trustindex.io/widgets/${widgetId.slice(0, 2)}/${widgetId}/content.html`,
            {
              signal: controller.signal,
            },
          ).then((response) => {
            if (!response.ok) throw new Error("Avis indisponibles");
            return response.text();
          }),
        ]);
        if (disposed || controller.signal.aborted) return;
        const template = document.createElement("template");
        template.innerHTML = html;
        const widget =
          template.content.querySelector<ReviewWidget>(".ti-widget");
        if (!widget) throw new Error("Widget Trustindex invalide");
        // Keep the published widget intact; only disable its second lazy-load
        // gate so arriving at the section never requires another touch.
        widget.setAttribute("data-lazy-load-disabled", "1");
        widget.setAttribute("data-delay-load", "0");
        configureReviews(widget);
        container!.append(template.content);
        (window as TrustindexWindow).renderTrustindexWidgets?.();
      } catch {
        clearTimeout(timeout);
        controller.abort();
        if (!disposed) setStatus("error");
      }
    }
    // Warm the widget after the initial render, before a fast mobile scroll.
    const preload = setTimeout(() => void load(), 1200);
    const intersection = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          intersection.disconnect();
          void load();
        }
      },
      { rootMargin: "1200px" },
    );
    intersection.observe(container);
    return () => {
      disposed = true;
      controller.abort();
      clearTimeout(preload);
      window.removeEventListener("widget-ready", ready);
      intersection.disconnect();
      clearTimeout(timeout);
      container.removeEventListener("keydown", keyboard);
      container.removeEventListener("wheel", wheel);
      container.removeEventListener("pointerdown", pointerDown);
      container.removeEventListener("pointermove", pointerMove);
      container.removeEventListener("pointerup", pointerEnd);
      container.removeEventListener("pointercancel", pointerEnd);
      container.removeEventListener("click", click, true);
      // Trustindex keeps carousel instances globally. Dispose only ours when
      // the landing unmounts, so navigating back cannot retain old sliders.
      const trustindex = window as TrustindexWindow;
      const instances = trustindex.tiWidgetInstances ?? [];
      const owned = instances.filter(
        (instance) => instance.widget && container.contains(instance.widget),
      );
      owned.forEach((instance) => instance.destroy());
      if (owned.length)
        trustindex.tiWidgetInstances = instances.filter(
          (instance) => !owned.includes(instance),
        );
      container.replaceChildren();
    };
  }, [widgetId, readySelector]);
  return { host, status };
}

export function TrustindexReviews() {
  const { host, status } = useTrustindexWidget(
    "fd06dea8631261654856c479ec8",
    ".ti-widget[data-trustindex-widget] .ti-review-item",
  );
  const badge = useTrustindexWidget(
    "f0a9891861c7616a534676a15a6",
    ".ti-widget[data-trustindex-widget] .ti-header",
  );
  return (
    <section
      className="google-reviews google-reviews--live"
      aria-labelledby="reviews-title"
    >
      <div className="reviews-heading reviews-heading--live">
        <h2 id="reviews-title">
          vos <em>avis</em>
        </h2>
        <div
          ref={badge.host}
          className="reviews-badge"
          data-status={badge.status}
          aria-label="Note Google et distinction Trustindex"
          aria-busy={badge.status === "waiting" || badge.status === "loading"}
          hidden={badge.status === "error"}
        />
        <a
          className="reviews-all"
          href={googleReviewsUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span className="reviews-link-label">Lire les avis Google</span>
        </a>
      </div>
      <div
        className="trustindex-reviews"
        data-status={status}
        aria-busy={status === "waiting" || status === "loading"}
      >
        <div ref={host} className="trustindex-reviews-host" />
        {(status === "waiting" || status === "loading") && (
          <div
            className="reviews-loading"
            role="status"
            aria-label="Chargement des avis Google…"
          >
            {[0, 1, 2].map((index) => (
              <div
                className="reviews-loading-card"
                key={index}
                aria-hidden="true"
              >
                <span />
                <span />
                <span />
              </div>
            ))}
          </div>
        )}
        {status === "error" && (
          <p className="reviews-load-message" role="status">
            Les avis sont disponibles directement sur Google.
          </p>
        )}
      </div>
    </section>
  );
}
