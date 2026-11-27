import { memo, useEffect, useRef, useState } from "react";
import { Link, Photo } from "../components/ui";
import { TrustindexReviews } from "../components/TrustindexReviews";
import { Boutique } from "../components/Boutique";
import { usePhotoParallax } from "../hooks/usePhotoParallax";
import heroMobile from "../../assets/hero-table-mobile-v1.webp";
import heroMobileSmall from "../../assets/hero-table-mobile-v1-480.webp";
import plateauxSmall from "../../assets/landing-plateaux-v1-480.webp";
import plateauxLarge from "../../assets/landing-plateaux-v1.webp";
import raclettesSmall from "../../assets/landing-raclettes-v1-480.webp";
import raclettesLarge from "../../assets/landing-raclettes-v1.webp";
import fonduesSmall from "../../assets/landing-fondues-v1-480.webp";
import fonduesLarge from "../../assets/landing-fondues-v1.webp";
const heroOccasions = [
  "une raclette",
  "un repas",
  "une fondue",
  "se retrouver",
];

function HeroLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className="dotted-cta" aria-label={children}>
      <span className="hero-link-label">{children}</span>
    </Link>
  );
}

function Hero() {
  const [occasion, setOccasion] = useState(0);
  const scene = useRef<HTMLElement>(null);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    if (scene.current) observer.observe(scene.current);
    const timer = window.setInterval(() => {
      if (!motion.matches && visible && !document.hidden) {
        setOccasion((current) => (current + 1) % heroOccasions.length);
      }
    }, 3000);
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
    };
  }, []);
  useEffect(() => {
    const element = scene.current;
    if (!element?.parentElement) return;
    const stage = element.parentElement;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const touch = window.matchMedia("(hover: none) and (pointer: coarse)");
    const header = document.querySelector(".header");
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = touch.matches
        ? (header?.getBoundingClientRect().bottom ?? 0)
        : parseFloat(getComputedStyle(element).top) || 0;
      // Read geometry together before updating either animation variable.
      const distance = Math.max(0, top - stage.getBoundingClientRect().top);
      const height = element.offsetHeight;
      const animated = !motion.matches;
      const progress = animated ? Math.min(1, distance / height) : 0;
      const pin =
        touch.matches && animated
          ? Math.min(distance, Math.max(0, stage.offsetHeight - height))
          : 0;
      element.style.setProperty("--hero-pin", `${pin}px`);
      element.style.setProperty("--hero-drift", `${-progress * 50}px`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    motion.addEventListener("change", schedule);
    touch.addEventListener("change", schedule);
    update();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", schedule);
      touch.removeEventListener("change", schedule);
    };
  }, []);
  return (
    <div className="hero-stage">
      <section className="hero-scene" ref={scene}>
        <picture>
          <source
            media="(max-width: 750px)"
            srcSet={`${heroMobileSmall} 480w, ${heroMobile} 1024w`}
            sizes="114vw"
            width={1024}
            height={1536}
          />
          <Photo
            name="hero-table-v1.webp"
            alt=""
            className="hero-backdrop"
            width={1536}
            height={1024}
            priority
          />
        </picture>
        <div className="hero-scene-content">
          <h1 aria-label="Du fromage pour une raclette, un repas, une fondue, se retrouver">
            <span aria-hidden="true">du fromage pour</span>
            <span className="hero-occasion" aria-hidden="true">
              {heroOccasions.map((text) => (
                <span className="hero-occasion-measure" key={text}>
                  {text}
                </span>
              ))}
              <span key={occasion}>{heroOccasions[occasion]}</span>
            </span>
          </h1>
          <div className="hero-scene-links">
            <HeroLink to="/plateaux">Choisir mon plateau</HeroLink>
            <HeroLink to="/la-maison">Trouver la fromagerie</HeroLink>
          </div>
        </div>
      </section>
    </div>
  );
}

function Home() {
  const selection = usePhotoParallax();
  return (
    <div className="home-page">
      <Hero />
      <section
        ref={selection}
        className="selection"
        id="selection"
        aria-label="Plateaux, raclettes et fondues"
      >
        <div className="selection-intro">
          <h2>
            De quoi vous faire <em>fondre</em>
          </h2>
        </div>
        <div className="selection-stack">
          {[
            {
              to: "/plateaux",
              imageAlt:
                "Un plateau à partager, composé de fromages affinés, de chèvre et de rosettes",
              image: "landing-plateaux-v1.webp",
              imageSrcSet: `${plateauxSmall} 480w, ${plateauxLarge} 1086w`,
              title: "les plateaux",
              text: "Pour l’apéro, le dimanche en famille ou les grandes tablées. Un plateau composé selon vos goûts, à poser au milieu de la table.",
              cta: "Nos plateaux",
            },
            {
              to: "/raclettes",
              imageAlt:
                "Du fromage à raclette doré coulant d’un poêlon sur une pomme de terre",
              image: "landing-raclettes-v1.webp",
              imageSrcSet: `${raclettesSmall} 480w, ${raclettesLarge} 1086w`,
              title: "les raclettes",
              text: "Les fromages tranchés pour votre raclette, avec de la charcuterie si vous le souhaitez.",
              cta: "Nos raclettes",
            },
            {
              to: "/fondues",
              imageAlt:
                "Un morceau de pain enrobé de fromage fondu au-dessus d’un caquelon",
              image: "landing-fondues-v1.webp",
              imageSrcSet: `${fonduesSmall} 480w, ${fonduesLarge} 1086w`,
              title: "les fondues",
              text: "Savoyarde ou suisse, un mélange de fromages préparé pour votre tablée.",
              cta: "Nos fondues",
            },
          ].map((item) => (
            <article key={item.to} className="selection-panel">
              <div className="selection-photo">
                <div className="selection-photo-viewport">
                  <Photo
                    name={item.image}
                    srcSet={item.imageSrcSet}
                    sizes="(max-width: 600px) calc(100vw - 32px), (max-width: 750px) 48vw, 50vw"
                    width={1086}
                    height={1448}
                    className="selection-photo-main"
                    alt={item.imageAlt}
                  />
                </div>
              </div>
              <div className="selection-copy">
                <h3>{item.title}</h3>
                <p>{item.text}</p>
                <HeroLink to={item.to}>{item.cta}</HeroLink>
              </div>
            </article>
          ))}
        </div>
      </section>
      <Boutique wideMap compactContacts />
      <TrustindexReviews />
    </div>
  );
}

export default memo(Home);
