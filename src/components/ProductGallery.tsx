import type { CSSProperties, PointerEvent } from "react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Photo } from "./ui";
import {
  productPhotography,
  productPhotoLabel,
} from "../../shared/product-photography";

interface GalleryPhoto {
  name: string;
  label: string;
}
interface GalleryProps {
  photos: GalleryPhoto[];
}
const plateauPhotos = productPhotography.plateau;
export function ProductGallery({
  photos = plateauPhotos,
}: Partial<GalleryProps>) {
  photos = photos.map((photo) => ({
    ...photo,
    label: productPhotoLabel(photo.name, photo.label),
  }));
  if (photos.length === 1) return <SingleProductImage photo={photos[0]} />;
  return <GalleryCarousel photos={photos} />;
}
function SingleProductImage({ photo }: { photo: GalleryPhoto }) {
  return (
    <div className="plateau-gallery plateau-gallery--single">
      <figure>
        <div className="plateau-image-stage">
          <div
            className="plateau-slides"
            role="region"
            aria-label={`Photographie : ${photo.label}`}
          >
            <div
              className="plateau-slide is-active"
              role="group"
              aria-label="Photographie 1 sur 1"
              aria-hidden={false}
            >
              <Photo
                name={photo.name}
                alt={photo.label}
                priority
                loading="eager"
                fetchPriority="high"
                draggable="false"
              />
            </div>
          </div>
        </div>
      </figure>
    </div>
  );
}
function GalleryCarousel({ photos }: GalleryProps) {
  const galleryId = useId();
  const [photo, setPhoto] = useState(0);
  const [loadedPhotos, setLoadedPhotos] = useState(() => new Set([0]));
  const carousel = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const selected = useRef(0);
  const destination = useRef<number | null>(null);
  const drag = useRef<{
    id: number;
    x: number;
    left: number;
    moved: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const reduce = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function position(index: number) {
    const element = carousel.current;
    const child = element?.children[index];
    if (!element || !(child instanceof HTMLElement)) return 0;
    return Math.min(
      element.scrollWidth - element.clientWidth,
      Math.max(
        0,
        child.offsetLeft - parseFloat(getComputedStyle(element).paddingLeft),
      ),
    );
  }
  function nearest() {
    const element = carousel.current;
    if (!element) return 0;
    return photos.reduce(
      (best, _, index) =>
        Math.abs(element.scrollLeft - position(index)) <
        Math.abs(element.scrollLeft - position(best))
          ? index
          : best,
      0,
    );
  }
  function select(index: number) {
    selected.current = index;
    setPhoto(index);
  }
  function go(index: number, instant = false) {
    const element = carousel.current;
    if (!element) return;
    const next = Math.max(0, Math.min(photos.length - 1, index));
    loadPhoto(next);
    select(next);
    destination.current = next;
    element.scrollTo({
      left: position(next),
      behavior: instant || reduce() ? "instant" : "smooth",
    });
  }
  function loadPhoto(index: number) {
    setLoadedPhotos((loaded) =>
      loaded.has(index) ? loaded : new Set([...loaded, index]),
    );
  }
  function updatePhoto() {
    const element = carousel.current;
    if (!element) return;
    if (destination.current !== null) {
      if (Math.abs(element.scrollLeft - position(destination.current)) < 1.5)
        destination.current = null;
      else return;
    }
    const next = nearest();
    if (next !== selected.current) select(next);
  }
  useLayoutEffect(() => {
    const element = carousel.current;
    if (!element) return;
    // Decode full-size photos only when selected or approached by a swipe.
    // Thumbnails have their own small sources and remain immediately available.
    const photosInView = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          loadPhoto(Number((entry.target as HTMLElement).dataset.photoIndex));
          photosInView.unobserve(entry.target);
        }
      },
      {
        root: element,
        rootMargin: matchMedia("(max-width: 750px)").matches
          ? "0px 40%"
          : "0px",
      },
    );
    for (const slide of element.children) photosInView.observe(slide);
    return () => photosInView.disconnect();
  }, []);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => {
      const element = carousel.current;
      if (!element) return;
      destination.current = null;
      element.scrollTo({
        left: position(selected.current),
        behavior: "instant",
      });
    });
    if (carousel.current) observer.observe(carousel.current);
    return () => observer.disconnect();
  }, []);
  function pointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!stage.current || !cursor.current || !carousel.current) return;
    const rect = stage.current.getBoundingClientRect();
    const x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    cursor.current.style.setProperty("--pointer-x", `${x}px`);
    cursor.current.style.setProperty("--pointer-y", `${y}px`);
    cursor.current.style.setProperty(
      "--pointer-turn",
      x < rect.width / 2 ? "180deg" : "0deg",
    );
    if (!drag.current || e.pointerId !== drag.current.id) return;
    const dx = e.clientX - drag.current.x;
    if (Math.abs(dx) < 6 && !drag.current.moved) return;
    drag.current.moved = true;
    suppressClick.current = true;
    destination.current = null;
    carousel.current.classList.add("is-dragging");
    carousel.current.scrollLeft = drag.current.left - dx;
  }
  function endDrag(e: PointerEvent<HTMLDivElement>) {
    if (
      !drag.current ||
      drag.current.id !== e.pointerId ||
      !carousel.current ||
      !stage.current
    )
      return;
    const moved = drag.current.moved;
    drag.current = null;
    carousel.current.classList.remove("is-dragging");
    if (stage.current.hasPointerCapture(e.pointerId))
      stage.current.releasePointerCapture(e.pointerId);
    if (moved) go(nearest());
  }
  return (
    <div className="plateau-gallery">
      <div
        className="plateau-thumbnails"
        role="group"
        aria-label="Photographies du produit"
        style={{ "--selected-photo": photo } as CSSProperties}
      >
        {photos.map((item, i) => (
          <button
            key={item.name}
            type="button"
            onClick={() => go(i)}
            aria-pressed={photo === i}
            aria-label={item.label}
            aria-controls={galleryId}
          >
            <Photo name={item.name} alt="" sizes="64px" />
          </button>
        ))}
        <span className="plateau-thumbnail-indicator" aria-hidden="true" />
      </div>
      <figure>
        <div
          ref={stage}
          className="plateau-image-stage"
          onPointerDown={(e) => {
            if (
              e.target instanceof Element &&
              e.target.closest(".plateau-gallery-dots")
            )
              return;
            if (e.button !== 0 || e.pointerType === "touch" || !e.isPrimary)
              return;
            if (!carousel.current) return;
            suppressClick.current = false;
            drag.current = {
              id: e.pointerId,
              x: e.clientX,
              left: carousel.current.scrollLeft,
              moved: false,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={pointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClick={(e) => {
            if (!(e.target instanceof Element)) return;
            if (e.target.closest(".plateau-gallery-dots")) return;
            if (window.matchMedia("(max-width: 750px)").matches && e.detail > 0)
              return;
            if (suppressClick.current && e.detail > 0) {
              suppressClick.current = false;
              return;
            }
            const direction =
              e.detail === 0
                ? Number(
                    e.target.closest<HTMLElement>("[data-direction]")?.dataset
                      .direction || 1,
                  )
                : e.clientX <
                    e.currentTarget.getBoundingClientRect().left +
                      e.currentTarget.clientWidth / 2
                  ? -1
                  : 1;
            go(selected.current + direction);
          }}
        >
          <div
            ref={carousel}
            id={galleryId}
            className="plateau-slides"
            role="region"
            aria-label="Galerie du produit"
            onScroll={updatePhoto}
          >
            {photos.map((item, i) => (
              <div
                className={`plateau-slide ${photo === i ? "is-active" : ""}`}
                key={item.name}
                data-photo-index={i}
                role="group"
                aria-label={`Photographie ${i + 1} sur ${photos.length}`}
                aria-hidden={photo !== i}
              >
                {loadedPhotos.has(i) && (
                  <Photo
                    name={item.name}
                    alt={item.label}
                    priority={i === 0}
                    loading="eager"
                    fetchPriority={i === 0 ? "high" : "low"}
                    draggable="false"
                  />
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="plateau-gallery-hit plateau-gallery-prev"
            data-direction="-1"
            aria-label="Photo précédente"
            aria-disabled={photo === 0}
          >
            <ArrowLeft size={20} />
          </button>
          <button
            type="button"
            className="plateau-gallery-hit plateau-gallery-next"
            data-direction="1"
            aria-label="Photo suivante"
            aria-disabled={photo === photos.length - 1}
          >
            <ArrowRight size={20} />
          </button>
          <span
            ref={cursor}
            className="plateau-gallery-cursor"
            aria-hidden="true"
          >
            <span>
              <ArrowRight size={18} />
            </span>
          </span>
          <div
            className="plateau-gallery-dots"
            role="group"
            aria-label="Choisir une photographie"
          >
            {photos.map((item, i) => (
              <button
                key={item.name}
                type="button"
                aria-label={item.label}
                aria-pressed={photo === i}
                aria-controls={galleryId}
                onClick={(e) => {
                  e.stopPropagation();
                  go(i);
                }}
              >
                <span aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </figure>
    </div>
  );
}
