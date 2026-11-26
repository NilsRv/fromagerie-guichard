import type { CartLine } from "../../shared/domain/types";
import type { AddToCart } from "../types";
import { useState } from "react";
import { ProductList } from "./Commerce";
import { MapPin } from "lucide-react";
import { products } from "../../shared/catalog";
import { Link } from "../components/ui";
const collections: Record<string, { label: string }> = {
  "autres-produits": {
    label: "L’épicerie",
  },
};
function PickupNote() {
  return (
    <div className="pickup-note">
      <span className="pickup-note-label">
        <MapPin size={18} /> Retrait à Cachan
      </span>
      <p>
        Retrait après une demi-journée complète de préparation, jusqu’à trois
        semaines à l’avance. Produits, prix et créneau confirmés par téléphone.
        Règlement en boutique.
      </p>
    </div>
  );
}
export function Catalog({
  type,
  cart,
  onAdd,
  onCart,
}: {
  type: string;
  cart: CartLine[];
  onAdd: AddToCart;
  onCart: () => void;
}) {
  const c = collections[type];
  const [filter, setFilter] = useState("Tous");
  const all = products.filter((p) => p.category === type && p.active !== false);
  const tags = [
    "Tous",
    ...new Set(
      all.map((p) => p.tag).filter((tag): tag is string => Boolean(tag)),
    ),
  ];
  const items = filter === "Tous" ? all : all.filter((p) => p.tag === filter);
  return (
    <div className={`collection-page collection-page--${type}`}>
      <header className="selection-heading page-pad">
        <h1>
          l’<em>épicerie</em>
        </h1>
      </header>
      <section className="selection-catalog page-pad" aria-label={c.label}>
        <div className="selection-toolbar">
          <div
            className="selection-filters"
            role="group"
            aria-label="Filtrer l’épicerie"
          >
            {tags.map((t) => (
              <button
                key={t}
                onClick={() => setFilter(t)}
                aria-pressed={filter === t}
              >
                {t.toLocaleLowerCase("fr-FR")}
              </button>
            ))}
          </div>
          <span role="status" aria-live="polite">
            {items.length} {items.length === 1 ? "produit" : "produits"}
          </span>
        </div>
        <ProductList items={items} cart={cart} onAdd={onAdd} onCart={onCart} />
        <PickupNote />
      </section>
      <nav
        className="plateau-more page-pad"
        aria-label="Poursuivre votre sélection"
      >
        <span>Et pour accompagner ?</span>
        <Link to="/plateaux">Les plateaux</Link>
        <Link to="/raclettes">Les raclettes</Link>
        <Link to="/fondues">Les fondues</Link>
      </nav>
    </div>
  );
}
export function Info() {
  return (
    <div className="information-page page-pad">
      <header className="information-heading">
        <span className="section-index">LES INFORMATIONS PRATIQUES</span>
        <h1>
          en toute <em>clarté</em>
        </h1>
        <p>Votre retrait, vos données et les moyens de nous joindre.</p>
      </header>
      <div className="information-layout">
        <nav className="information-nav" aria-label="Dans cette page">
          <a href="#votre-retrait">01 · Votre retrait</a>
          <a href="#vos-donnees">02 · Vos données</a>
          <a href="#les-images">03 · Les images</a>
          <a href="#nous-joindre">04 · Nous joindre</a>
        </nav>
        <div className="information-copy">
          <section id="votre-retrait">
            <span className="section-index">01</span>
            <h2>Votre sélection et votre retrait</h2>
            <p>
              Le panier permet d’envoyer une demande de retrait au 18 rue
              Guichard, 94230 Cachan. Elle ne constitue ni une commande payée ni
              une réservation confirmée.
            </p>
            <p>
              Les disponibilités, les quantités, les allergènes, le prix et
              l’horaire sont confirmés par téléphone avec la boutique. Prévoyez
              une demi-journée complète de préparation avant le retrait, dans la
              limite de trois semaines à l’avance. Le règlement se fait sur
              place. Aucun service de livraison n’est proposé.
            </p>
          </section>
          <section id="vos-donnees">
            <span className="section-index">02</span>
            <h2>Vos données</h2>
            <p>
              Votre panier reste dans le stockage local de votre navigateur.
              Vous pouvez en retirer les articles depuis le panier. Aucun outil
              publicitaire ni outil de mesure d’audience n’est utilisé.
            </p>
            <p>
              Les avis Google sont affichés via Trustindex. Le widget et ses
              images sont chargés depuis des services externes lorsque vous
              approchez de la section des avis.
            </p>
            <p>
              Lorsque vous envoyez une demande, votre nom, adresse e-mail,
              téléphone, sélection, préférences et créneau souhaité sont
              enregistrés sur le serveur du site. La boutique les utilise pour
              traiter votre demande. Leur accès est protégé et ils sont
              supprimés automatiquement après 90 jours maximum.
            </p>
            <p>
              Pour demander leur consultation, correction ou suppression,
              contactez la boutique au{" "}
              <a href="tel:+33146642610">01 46 64 26 10</a>.
            </p>
            <p>
              Le récapitulatif téléchargeable est créé sur votre appareil. Les
              liens Google ouvrent un service externe soumis à ses propres
              conditions de confidentialité.
            </p>
          </section>
          <section id="les-images">
            <span className="section-index">03</span>
            <h2>Les images</h2>
            <p>
              Les photographies de la boutique et des produits illustrent notre
              sélection. Les compositions des plateaux et les disponibilités
              peuvent varier. L’image principale de l’accueil est une
              illustration photographique générée.
            </p>
          </section>
          <section id="nous-joindre">
            <span className="section-index">04</span>
            <h2>Nous joindre</h2>
            <address>
              Fromagerie Guichard
              <br />
              18 rue Guichard, 94230 Cachan
              <br />
              <a href="tel:+33146642610">01 46 64 26 10</a>
            </address>
          </section>
        </div>
      </div>
    </div>
  );
}
