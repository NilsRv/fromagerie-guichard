import type { ReactNode } from "react";
import { Instagram, Mail } from "lucide-react";
import { instagramUrl, shopEmail } from "../../shared/contact";
import { Photo } from "./ui";
import { MapLink } from "./MapLink";
import { weekdayPeriods } from "../../shared/domain/pickup";
import boutiqueMap from "../../assets/boutique-map.svg";
import boutiqueWideMap from "../../assets/boutique-map-wide.svg";

const boutiqueDays = [
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
  "Dimanche",
];
const boutiqueHour = (minutes: number) => {
  const hour = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return `${hour}:${String(remainder).padStart(2, "0")}`;
};

const boutiqueSchedule = boutiqueDays.reduce<
  { days: string[]; periods: ReturnType<typeof weekdayPeriods> }[]
>((groups, day, index) => {
  const periods = weekdayPeriods((index + 1) % 7);
  if (!periods.length) return groups;
  const previous = groups.at(-1);
  if (
    previous &&
    JSON.stringify(previous.periods) === JSON.stringify(periods)
  ) {
    previous.days.push(day.toLowerCase());
  } else {
    groups.push({ days: [day], periods });
  }
  return groups;
}, []);

export function Boutique({
  id,
  heading,
  showIntro = true,
  showPhoto = true,
  wideMap = false,
  compactContacts = false,
}: {
  id?: string;
  heading?: ReactNode;
  showIntro?: boolean;
  showPhoto?: boolean;
  wideMap?: boolean;
  compactContacts?: boolean;
}) {
  return (
    <section
      id={id}
      className="home-boutique"
      aria-labelledby={heading === null ? undefined : "boutique-title"}
      aria-label={
        heading === null ? "Adresse et horaires de la boutique" : undefined
      }
    >
      <div className="boutique-layout">
        {(heading !== null || showIntro) && (
          <div className="boutique-heading">
            {heading !== null && (
              <h2 id="boutique-title">
                {heading ?? (
                  <>
                    votre fromagerie
                    <br />
                    <em>à Cachan</em>
                  </>
                )}
              </h2>
            )}
            {showIntro && (
              <p className="boutique-intro">
                Au cœur de Cachan, Axel vous accueille à la Fromagerie Guichard.
                <br />
                Découvrez des fromages et laissez-vous guider.
              </p>
            )}
          </div>
        )}
        <div className="boutique-copy">
          <address className="boutique-address">
            <span>18 rue Guichard</span>
            <span>94230 Cachan</span>
          </address>
          <a className="boutique-phone" href="tel:+33146642610">
            01 46 64 26 10
          </a>
          <div
            className={compactContacts ? "boutique-contact-links" : undefined}
          >
            <a className="boutique-contact" href={`mailto:${shopEmail}`}>
              {compactContacts && (
                <Mail size={16} strokeWidth={1.5} aria-hidden="true" />
              )}
              <span
                className={
                  compactContacts ? "boutique-contact-label" : undefined
                }
              >
                {compactContacts ? "Contactez-nous" : shopEmail}
              </span>
            </a>
            <a
              className="boutique-contact"
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {compactContacts && (
                <Instagram size={16} strokeWidth={1.5} aria-hidden="true" />
              )}
              <span
                className={
                  compactContacts ? "boutique-contact-label" : undefined
                }
              >
                Instagram
              </span>
            </a>
          </div>
        </div>
        <div className="boutique-visit">
          {showPhoto && (
            <figure className="boutique-photo">
              <Photo
                name="devanture.webp"
                alt="La devanture de la Fromagerie Guichard à Cachan"
                width={1360}
                height={623}
              />
            </figure>
          )}
          <div className="boutique-hours">
            <dl
              className="boutique-hours-grid"
              aria-label="Horaires d’ouverture de la boutique"
            >
              {boutiqueSchedule.map(({ days, periods }) => (
                <div className="boutique-hours-period" key={days[0]}>
                  <dt>{days.join(" & ").toLowerCase()}</dt>
                  <dd>
                    {periods.map((period) => (
                      <span key={period.start}>
                        {boutiqueHour(period.start)} -{" "}
                        {boutiqueHour(period.end)}
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div
          className="boutique-map-panel"
          data-wide-map={wideMap || undefined}
        >
          <MapLink>
            <img
              src={wideMap ? boutiqueWideMap : boutiqueMap}
              alt="Plan du quartier de la boutique, rue Guichard à Cachan"
              width={wideMap ? 1600 : 1000}
              height={wideMap ? 440 : 380}
              loading="lazy"
              decoding="async"
            />
            <span className="boutique-map-marker" aria-hidden="true">
              <svg width="25" height="32" viewBox="0 0 25 32" fill="none">
                <path
                  d="M12.5 30S2 19 2 12.5a10.5 10.5 0 1 1 21 0C23 19 12.5 30 12.5 30Z"
                  fill="currentColor"
                  stroke="var(--cream)"
                  strokeWidth="2"
                />
                <circle cx="12.5" cy="12.5" r="3.5" fill="var(--cream)" />
              </svg>
              <span>la fromagerie</span>
            </span>
          </MapLink>
        </div>
      </div>
    </section>
  );
}
