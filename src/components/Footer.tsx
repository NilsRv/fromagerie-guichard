import { navigationLinks } from "../../shared/routes";
import { memo, useEffect, useRef } from "react";
import { Instagram, Mail } from "lucide-react";
import { Link } from "./ui";
import { Wordmark } from "./Wordmark";
import { googleUrl } from "../../shared/catalog";
import { instagramUrl, shopEmail } from "../../shared/contact";
function Footer() {
  const footer = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = footer.current;
    if (!element) return;
    const brand = element.querySelector<HTMLElement>(".footer-brand");
    const content = element.querySelector<HTMLElement>(".footer-content");
    const label = brand?.querySelector<HTMLElement>(".wordmark > span");
    if (!content || !label) return;
    let active = true;
    let lastWidth = 0;
    const fit = (force = false) => {
      if (!active) return;
      const contentStyle = getComputedStyle(content);
      const width =
        content.clientWidth -
        parseFloat(contentStyle.paddingLeft) -
        parseFloat(contentStyle.paddingRight);
      if (!width || (!force && width === lastWidth)) return;
      lastWidth = width;
      const currentSize = parseFloat(getComputedStyle(label).fontSize);
      const measuredWidth = label.getBoundingClientRect().width;
      if (measuredWidth) {
        element.style.setProperty(
          "--footer-brand-size",
          `${(currentSize * width * (2 / 3)) / measuredWidth}px`,
        );
      }
    };
    const observer = new ResizeObserver(() => fit());
    observer.observe(content);
    fit();
    document.fonts.ready.then(() => fit(true));
    return () => {
      active = false;
      observer.disconnect();
    };
  }, []);
  return (
    <footer className="footer" ref={footer}>
      <div className="footer-content">
        <Link
          className="footer-brand"
          to="/"
          aria-label="Fromagerie Guichard, accueil"
        >
          <Wordmark />
        </Link>
        <div className="footer-columns">
          <nav
            className="footer-column footer-navigation"
            aria-label="Découvrir la fromagerie"
          >
            {navigationLinks.map(([to, label]) => (
              <Link key={to} to={to}>
                <span className="footer-link-label">{label}</span>
              </Link>
            ))}
          </nav>
          <address className="footer-column footer-address">
            <a href={googleUrl} target="_blank" rel="noreferrer">
              <span className="footer-link-label">
                18 rue Guichard
                <br />
                94230 Cachan
              </span>
            </a>
            <a href="tel:+33146642610">
              <span className="footer-link-label">01 46 64 26 10</span>
            </a>
          </address>
          <div className="footer-column footer-contact">
            <a className="footer-email" href={`mailto:${shopEmail}`}>
              <Mail size={16} strokeWidth={1.5} aria-hidden="true" />
              <span className="footer-link-label">Contactez-nous</span>
            </a>
            <a
              className="footer-instagram"
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Instagram size={16} strokeWidth={1.5} aria-hidden="true" />
              <span className="footer-link-label">Instagram</span>
            </a>
          </div>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Fromagerie Guichard</span>
        <Link to="/informations">
          <span className="footer-link-label">
            Informations & confidentialité
          </span>
        </Link>
      </div>
    </footer>
  );
}

export default memo(Footer);
