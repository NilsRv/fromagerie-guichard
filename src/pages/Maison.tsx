import { Boutique } from "../components/Boutique";
import { Photo } from "../components/ui";
import "../styles/maison.css";

export function Maison() {
  return (
    <div className="maison-page">
      <section className="maison-intro" aria-labelledby="maison-title">
        <div className="maison-intro-copy">
          <h1 id="maison-title">
            la <em>maison</em>
          </h1>
          <p>
            Au cœur de Cachan, Axel vous accueille à la Fromagerie Guichard.
            <br />
            Découvrez des fromages et laissez-vous guider.
          </p>
        </div>
        <figure className="maison-portrait">
          <Photo
            name="devanture.webp"
            alt="La devanture de la Fromagerie Guichard à Cachan"
            width={1360}
            height={623}
            priority
          />
        </figure>
      </section>
      <Boutique
        id="venir"
        heading={null}
        showIntro={false}
        showPhoto={false}
        wideMap
        compactContacts
      />
    </div>
  );
}
