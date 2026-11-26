import type { MouseEvent, ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";
import "../styles/map-apps.css";

const coordinates = "48.794184,2.3365526";
const address = "Fromagerie Guichard, 18 rue Guichard, 94230 Cachan";
const googleMap = `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: address })}`;
const googleDirections = `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: coordinates })}`;
const appleDirections = `https://maps.apple.com/directions?${new URLSearchParams({ destination: coordinates })}`;
const wazeDirections = `https://waze.com/ul?${new URLSearchParams({ ll: coordinates, navigate: "yes", utm_source: "fromagerie_guichard" })}`;

export function MapLink({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLAnchorElement>(null);
  const titleId = useId();
  const addressId = useId();
  const [open, setOpen] = useState(false);
  const [apple, setApple] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  function chooseApp(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const ios =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const mobile =
      ios ||
      /Android/.test(navigator.userAgent) ||
      matchMedia("(pointer: coarse)").matches;
    if (!mobile || !dialog.current) return;
    event.preventDefault();
    setApple(ios);
    dialog.current.showModal();
    setOpen(true);
  }

  return (
    <>
      <a
        ref={trigger}
        className="boutique-map"
        href={googleMap}
        target="_blank"
        rel="noreferrer"
        aria-label="Ouvrir la carte de la Fromagerie Guichard, 18 rue Guichard à Cachan"
        onClick={chooseApp}
      >
        {children}
      </a>
      <dialog
        ref={dialog}
        className="map-app-dialog"
        aria-labelledby={titleId}
        aria-describedby={addressId}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="map-app-content">
          <h2 id={titleId}>Votre itinéraire</h2>
          <p id={addressId}>18 rue Guichard, Cachan</p>
          <nav aria-label="Choisir une application de cartes">
            {apple && (
              <a href={appleDirections} onClick={() => dialog.current?.close()}>
                Plans (Apple)
              </a>
            )}
            <a href={googleDirections} onClick={() => dialog.current?.close()}>
              Google Maps
            </a>
            <a href={wazeDirections} onClick={() => dialog.current?.close()}>
              Waze
            </a>
          </nav>
          <button
            type="button"
            className="map-app-cancel"
            onClick={() => dialog.current?.close()}
          >
            Annuler
          </button>
        </div>
      </dialog>
    </>
  );
}
