# Fromagerie Guichard

Pour publier la démo complète (site, commandes et gestion) sur Netlify, suivre [DEPLOYMENT.md](DEPLOYMENT.md).

Démo responsive React/Vite avec catalogue, panier persistant et page de commande dédiée. Le paiement par carte est simulé : aucun débit ni collecte de données bancaires. Les commandes de démonstration sont enregistrées par Express.

## Démarrer

Node.js **20.19 ou supérieur**.

```sh
npm install
npm run dev
```

Ouvrir **http://localhost:5173**. Pour servir une démo compilée avec sa base dédiée et son `.env.demo` :

```sh
npm run build
npm run demo
```

Arrêter le serveur de développement avant de lancer la version compilée, ou choisir un autre `PORT`.

Les modes sont maintenant explicites : `npm run dev` (développement), `npm run demo`
(démo compilée) et `npm start` (production, commandes fermées tant que le paiement réel
n’est pas intégré). Configuration et préparation des bases : [Environnements](docs/environnements.md).

## Vérifier la démo

```sh
npm run check
npm run test:browser
npm run test:contracts-browser
npm run test:commerce
npm run test:checkout
```

`check` vérifie les types TypeScript, lance les tests unitaires, vérifie le formatage et compile. Le scénario navigateur démarre son propre serveur avec un port libre et un stockage temporaire : il ne touche pas aux demandes de la boutique. Il vérifie les filtres, l’historique, le panier, les quantités, le retrait, le téléchargement du récapitulatif et l’espace de gestion. Captures dans `.playwright/`.

Les tests utilisent Chrome sur macOS si disponible, sinon Chromium de Playwright. `CHROME_PATH` permet de choisir un autre binaire. Pour installer les navigateurs de test :

```sh
npx playwright install chromium webkit
```

Contrôles complémentaires sur un aperçu déjà lancé :

```sh
AUDIT_URL=http://localhost:5173 node --import tsx audit/motion-check.mjs
AUDIT_URL=http://localhost:5173 node --import tsx audit/commerce-check.mjs
AUDIT_URL=http://localhost:5173 node --import tsx audit/iphone-check.mjs
```

`test:checkout` contrôle les délais, les fermetures, J+21, l’e-mail et la conservation du formulaire sur quatre largeurs dans Chromium et WebKit.

`test:commerce` lance un serveur isolé et vérifie les configurations, les aides, les précisions, les limites du panier et les prix enregistrés dans Chromium et WebKit. `test:quick-shop` reste un alias de compatibilité. `AUDIT_ENGINES=chromium` et `AUDIT_WIDTHS=390,1440` permettent de cibler un contrôle. L’émulation mobile ne remplace pas un essai sur un iPhone physique.

`audit/refactor-regression.mjs` compare les styles et les dimensions de 150 états, sur six largeurs. Exécuter une première fois avec `AUDIT_PHASE=before`, puis sans ce paramètre après modification. `AUDIT_SNAPSHOTS` définit le répertoire des références et captures.

## Sélections et préparation

La navigation propose Plateaux, Raclettes, Fondues et Épicerie. L’ancienne route `/fromages` redirige vers `/raclettes`.

Les plateaux proposent une préparation fin de repas (quelques coupes) ou dînatoire (tout prédécoupé). Les commentaires et accompagnements sont conservés par article, y compris dans le panier, la demande, l’espace boutique et le récapitulatif. Deux préparations ou commentaires différents restent deux lignes distinctes.

Les tarifs des plateaux et de l’épicerie restent ceux de la maquette. Les raclettes se composent avec un compteur par variété et un ajout groupé au panier. Les précisions restent réservées aux plateaux. Les raclettes sont proposées par portions de 250 g : Nature 6,90 €, Fumée 7,90 €, Ail des ours 8,90 €, Morbier 6,90 €, 5 baies 8 €. Les fondues se choisissent pour 4, 6 ou 10 personnes : Savoyarde 35/49/82 €, Suisse 38/54/90 €. La charcuterie est un complément sur demande, avec supplément à confirmer ; aucun plateau de charcuterie seul n’est proposé. Les photos saisonnières proviennent des photos existantes du comptoir.

`shared/domain/customization.ts` partage la validation des préférences et le calcul des accompagnements entre client et serveur. Les prix transmis par le client sont ignorés.

## Organisation du code

| Emplacement                                                              | Responsabilité                                                                                      |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `src/main.tsx`                                                           | Montage React et chargement des styles                                                              |
| `src/App.tsx`                                                            | Composition des pages et du panier                                                                  |
| `shared/routes.ts`                                                       | Routes partagées par le client et le serveur                                                        |
| `src/hooks/useShopNavigation.ts`                                         | Historique, positions de défilement et transitions                                                  |
| `src/hooks/usePageMetadata.ts`                                           | Titres, descriptions et focus de navigation                                                         |
| `src/hooks/useCart.ts`, `shared/domain/cart.ts`                          | Persistance, migration et mises à jour du panier                                                    |
| `shared/domain/pickup.ts`                                                | Horaires de travail, préparation et limite à J+21 communs au client et au serveur                   |
| `shared/domain/constants.ts`                                             | Limites communes au client et au serveur                                                            |
| `shared/catalog.ts`                                                      | Produits, descriptions, formats et prix                                                             |
| `src/pages/`                                                             | Accueil, catalogues, fiches et pages éditoriales                                                    |
| `src/components/ProductPurchaseForm.tsx`                                 | Formulaire partagé par les fiches produit et Plateaux                                               |
| `src/components/FormatOption.tsx`, `PurchaseActions.tsx`                 | Choix radio et actions d’achat communs                                                              |
| `src/components/MealPreferences.tsx`, `MealHelp.tsx`, `PlateauNotes.tsx` | Accompagnements, aides et précisions                                                                |
| `src/components/RaclettePurchaseForm.tsx`                                | Composition et ajout atomique de l’assortiment                                                      |
| `src/components/ProductInformation.tsx`                                  | Composition, allergènes et retrait                                                                  |
| `src/components/ProductGallery.tsx`                                      | Galerie à balayage ; photo statique sans logique de carrousel pour une image unique                 |
| `src/components/QuickShop.tsx`, `QuantitySelect.tsx`                     | Choix du poids, quantité et achat rapide                                                            |
| `src/components/Header.tsx`, `Footer.tsx`, `Cart.tsx`                    | Navigation, pied de page et panier                                                                  |
| `src/styles/index.css`                                                   | Ordre explicite des feuilles de styles                                                              |
| `src/styles/`                                                            | Styles regroupés par responsabilité : base, panier, accueil, navigation, produits, quick shop, etc. |
| `src/pages/Admin.tsx`                                                    | Gestion chargée à la demande, avec sa propre feuille de styles                                      |
| `server/validation.ts`                                                   | Validation des demandes et prix issus du catalogue                                                  |
| `server/index.ts`                                                        | API, stockage et service de la démo                                                                 |

## Comportements conservés

- Un plateau, trois formats : **4/5 personnes à 35 €**, **6/8 à 60 €**, **10/12 à 80 €**.
- Épicerie : ajout direct des produits à l’unité. Les anciennes fiches de fromages à la coupe restent accessibles ; leur choix de poids et le quick shop sont conservés pour compatibilité. Les quantités restent modifiables dans le panier.
- Panier conservé localement, fusion des formats identiques, limite de 20 par ligne. Les anciens paniers et liens de plateaux sont convertis.
- Fond crème, encre brune, bordures en petits points et marges communes à la navigation, au contenu et au footer. Pas de fil d’Ariane ni de zoom produit.
- Animations adaptées à la réduction des mouvements ; clavier, focus et fermeture des modals pris en charge.

Les tarifs des six produits Fromages/Épicerie sont **fictifs** : Comté 32 €/kg, tommette 40 €/kg, chèvre 6 € la pièce, pâte de coing 5 € la portion, pâtes de fruits 9 € l’assortiment, crèmerie 4 € le produit. Les prix des cartes, fiches, paniers et demandes proviennent du même catalogue. La sélection et le créneau restent à confirmer par la boutique.

## Page de commande

La logique du parcours est répartie entre `src/Checkout.tsx` (orchestration), `src/components/checkout/` (facturation et interactions du formulaire) et `src/components/Receipt.tsx` (confirmation). Les formats et montants des lignes sont communs au panier et au récapitulatif dans `shared/domain/customization.ts`. L’édition des précisions passe par `changeCartComment` et les champs extensibles partagent `useAutoResizeTextarea`.

« Préparer mon retrait » ferme le panier et ouvre `/commande`, accessible directement et après rechargement. Le formulaire regroupe coordonnées, créneau, carte de démonstration et facturation ; le récapitulatif se trouve à droite sur ordinateur et se déplie sur mobile. Les informations saisies restent en mémoire lors des allers-retours dans le site, sans stocker de coordonnées bancaires.

Les champs de carte sont une présentation interactive : leurs valeurs restent en mémoire dans le composant et ne sont ni transmises ni persistées. Seuls la méthode `card` et le mode `simulation` sont transmis. Le serveur valide la facturation et calcule les montants ; il ignore tout numéro de carte, montant ou réduction envoyé par un client. Un champ commun accepte un code promotionnel ou un bon d’achat. Les déductions sont recalculées par le serveur ; la carte disparaît lorsque le total est nul. La confirmation, le récapitulatif téléchargeable et l’espace boutique indiquent le paiement simulé.

## TypeScript strict

Tout le frontend (`src/`), le métier partagé (`shared/`), le serveur (`server/`) et les scripts TypeScript sont vérifiés en mode strict. `allowJs` est désactivé : aucun module JavaScript ne contourne la vérification dans ces sources. `npm run typecheck` fait partie de `check`. Les tests et les outils d’audit Node conservent leurs extensions `.js` et `.mjs`.

Les réponses publiques sensibles (catalogue, créneaux, réductions et confirmation de commande) ainsi que la liste des commandes boutique sont contrôlées à l’exécution dans `src/api/contracts.ts`. Un JSON invalide déclenche une erreur récupérable au lieu de vider le panier ou d’afficher des montants incorrects.

Le serveur et les tests Node utilisent `node --import tsx` pour exécuter les
sources TypeScript sous Node 20.19 ou supérieur. `tsx` est une dépendance runtime,
mais ne vérifie pas les types : ce contrôle est assuré séparément par `typecheck`.
`npm run dev` reste la commande locale ; `npm start` est maintenant réservé à la
production. `npm run demo` sert la démo compilée. Les scripts d’audit lancés directement qui importent le
métier partagé doivent également utiliser `node --import tsx`.

La compilation Vite produit toujours le frontend dans `dist/`. Le serveur démarre
avec les sources `server/`, `shared/` et `scripts/` du dépôt : déployer seulement `dist/` ne suffit
pas. Le paiement est simulé en développement/démo et fermé en production. Les API utilisent PostgreSQL si `DATABASE_URL` est
renseigné, sinon le stockage fichiers de démo en développement. Avec
`APP_ENV=production` ou `demo`, PostgreSQL est obligatoire ; une erreur de connexion ou
de migration interrompt le démarrage, sans repli vers les fichiers. Better Auth
protège l’espace boutique en mode PostgreSQL. Les e-mails de commande disposent d’une file PostgreSQL persistante et d’un connecteur Brevo, désactivé par défaut.

Le modèle cible et les règles provisoires sont décrits dans
[docs/modele-commandes.md](docs/modele-commandes.md).

## Délais de retrait

Le formulaire demande le nom, l’adresse e-mail et le téléphone. Une demi-journée entière d’ouverture doit séparer la demande du retrait ; la demi-journée en cours ne compte pas. Une demande passée l’après-midi, y compris entre 13 h et 16 h, exclut le lendemain matin. Le retrait reste possible jusqu’à J+21 inclus, selon les ouvertures.

Horaires confirmés : mardi, mercredi, vendredi et samedi 9 h–13 h / 16 h–19 h 30 ; jeudi 9 h–13 h ; dimanche 9 h 30–13 h ; lundi fermé. Une demande passée avant l’ouverture du matin peut utiliser cette matinée entière pour la préparation. La règle et les horaires sont partagés entre navigateur et serveur dans `shared/domain/pickup.ts` ; le serveur vérifie l’heure effective à réception. L’e-mail est enregistré et consultable par la boutique ; les notifications automatiques nécessitent l’activation explicite de Brevo (voir ci-dessous).

## Configuration et demandes

| Variable       | Valeur par défaut                                                               |
| -------------- | ------------------------------------------------------------------------------- |
| `PORT`         | `5173`                                                                          |
| `HOST`         | `127.0.0.1`                                                                     |
| `DATA_DIR`     | `.data`                                                                         |
| `DATABASE_URL` | Connexion PostgreSQL ; absence autorisée uniquement en développement ou en test |
| `ADMIN_TOKEN`  | Démo fichiers uniquement : `.data/admin-token`                                  |

Ouvrir **/gestion** pour consulter et modifier les statuts des demandes. Avec PostgreSQL, un compte boutique et son second facteur sont obligatoires. Sans PostgreSQL, seule la démo locale utilise la clé privée, jamais intégrée au code client. Les demandes sont conservées dans PostgreSQL, ou dans `.data/orders/` en mode fichiers de démo. `npm run orders` consulte le stockage configuré. Aucun e-mail ni SMS automatique n’est envoyé.

Les tests et audits doivent utiliser un répertoire temporaire s’ils lancent un serveur de test. Ne pas utiliser le stockage de la boutique pour les vérifications.

## Ressources

Les photographies utilisées et les variantes WebP adaptées aux écrans sont conservées dans `assets/`. Les polices utilisées sont distribuées en WOFF2 depuis `public/fonts/`, avec leurs licences. Les anciens visuels et les sources de génération inutilisés ont été retirés du dépôt ; les prompts des visuels actuels restent dans `assets/`.

Les assets Vite portent une empreinte et sont servis avec un cache immuable d’un an. L’espace boutique et ses styles ne sont chargés qu’à l’ouverture de sa route.

Les relevés et captures des précédentes itérations restent dans `audit/` et `DECISIONS.md`. Ils documentent des versions historiques ; ce README décrit le fonctionnement actuel. La section Google de l’accueil présente un extrait attribué et une note relevée le 9 octobre 2026, sans actualisation automatique.

## Codes de démonstration

Un seul code à la fois : `GUICHARD10` (−10 %), `BIENVENUE5` (−5 €), `BON50` et `BON100` (crédits de 50 et 100 €). Ces codes sont des exemples de démo définis dans `server/discounts.ts`, pas une offre commerciale. Le crédit est consommé uniquement à la confirmation et le reliquat est conservé. Les usages sont stockés dans `.data/voucher-uses/` avec le code, le montant et une empreinte de la commande, sans coordonnées personnelles. Ils ne sont pas supprimés avec les anciennes commandes pour éviter de recréditer un bon déjà dépensé.

En mode fichiers, le serveur sérialise les confirmations dans une seule instance. En mode PostgreSQL, les transactions et verrous protègent également les confirmations entre plusieurs instances. Une répétition du même identifiant de commande ne consomme pas le bon une seconde fois. Le total et les déductions fournis par le navigateur ne sont jamais utilisés comme montants de référence. À 0 €, la commande est confirmée sans autre moyen de paiement ; au-dessus, seul le complément apparaît au paiement simulé.

`npm run test:discounts` vérifie ces parcours dans Chromium et WebKit avec un stockage temporaire indépendant.

## PostgreSQL / Drizzle : API raccordées

`server/storage/` définit un contrat commun pour les commandes, devis, statuts
et fermetures de créneaux. `DATABASE_URL` sélectionne PostgreSQL ; sans cette
variable, le stockage fichiers reste disponible pour la démo locale. Aucun import
implicite des fichiers existants. Aucun repli vers les fichiers si PostgreSQL échoue.
Le mode fichiers n’est pas adapté à plusieurs instances et est refusé en production.

Les migrations SQL sont versionnées dans `server/db/migrations/`. Les montants
sont en centimes entiers EUR. `orders.total_cents` est le prix après réduction,
avant financement par bon. La copie `payment` conserve le calcul du paiement
**simulé**, dont le complément éventuel après crédit. Aucune donnée carte n’est stockée.
Les coordonnées, prix, préférences et horaires achetés restent des copies historiques.
La purge de démo à 90 jours n’est pas appliquée aux données PostgreSQL.

Configurer `.env` à partir de `.env.example`, puis sur une base dédiée :

```sh
npm run db:migrate
npm run dev
```

`npm run db:generate` produit une migration après changement du schéma. Relire
le SQL avant application. Le serveur ne modifie pas le schéma au démarrage.
Utiliser des comptes distincts : migrations avec droits DDL, application avec
les droits de lecture/écriture nécessaires, sans suppression du schéma ni
TRUNCATE du journal. Conserver les paramètres TLS imposés par l’hébergeur.

Bons connus de la démo : aucune valeur n’est attribuée automatiquement dans une
nouvelle base. Pour **une base de démonstration uniquement** :

```sh
npm run db:seed-demo -- --environment=demo
```

Cette commande crée BON50 et BON100 avec leur mouvement d’émission. Elle ne
réinitialise jamais un solde existant et nécessite `APP_ENV=demo` ou un contexte de test. Les
réductions GUICHARD10/BIENVENUE5 sont elles aussi désactivées tant que cette
initialisation explicite n’a pas été lancée. En PostgreSQL, les avantages sont
administrés dans `/gestion` → **bons et promos**. Les exemples du stockage fichiers
restent limités à la démo locale.

La création PostgreSQL enregistre la commande, ses lignes et les mouvements de
bon dans une transaction. Les clés de requête et de mouvement rendent les reprises
idempotentes ; modifier le contenu sous la même clé renvoie 409. Une reprise
identique retrouve sa commande même si son créneau est depuis passé ou fermé.
Les verrous protègent le crédit entre plusieurs serveurs ; une erreur annule
l’ensemble des écritures. Le journal interdit UPDATE/DELETE : corriger avec un
mouvement compensateur, jamais en réécrivant l’historique.

En PostgreSQL, une confirmation de **simulation** est automatiquement acceptée
(`accepted`, présenté « Confirmée »). Ce statut ne constitue jamais une preuve de
paiement réel. La gestion peut ensuite passer à Prête puis Retirée ; les retours
incohérents sont refusés. Annuler n’effectue aucun remboursement et ne recrédite
pas silencieusement un bon : la compensation financière viendra dans son propre circuit.

Fermetures manuelles : API réservée aux sessions boutique vérifiées par Better Auth :

- `GET /api/admin/pickup/closures` : liste des fermetures.
- `PUT /api/admin/pickup/closures` : `{ date: "2026-12-01", period: "morning",
closed: true, reason: "…" }`. `closed: false` rouvre la demi-journée.
- `GET /api/pickup/availability` : jours et créneaux proposés, sans motif interne.

`TEST_DATABASE_URL=postgresql://localhost/fromagerie_slots_test npm run test:closures-browser`
vérifie Chromium et WebKit sur une base jetable : fermeture, réouverture, motif
privé, conservation des commandes, rechargement, reprise après erreur et
actualisation du nombre de commandes.

Le formulaire actualise les disponibilités à l’ouverture, au retour sur l’onglet
et toutes les 30 secondes. Le serveur revérifie sous verrou avant l’enregistrement.
Fermer un créneau ne modifie aucune commande existante. L’onglet **créneaux** de `/gestion` permet de fermer ou rouvrir une matinée ou un
après-midi sur J à J+21 inclus, avec un motif interne facultatif et le nombre de
commandes déjà enregistrées pour la demi-journée. Lundi et périodes hors horaires
ne sont pas proposés ; les périodes du jour déjà terminées ne sont plus modifiables
depuis l’interface. Une fermeture reste consultable au rechargement. En cas de
réponse incertaine, les actions sont bloquées jusqu’à actualisation, sans afficher
une confirmation prématurée. Le serveur refuse les dates passées ou au-delà de J+21. Ces fermetures concernent
le retrait ; elles ne changent pas les horaires de travail utilisés pour calculer
le délai de préparation.

Vérification sur une base **jetable**, jamais celle de la boutique :

```sh
TEST_DATABASE_URL=postgresql://localhost/fromagerie_test npm run test:db
```

Les tests appliquent les migrations, vérifient les contraintes et mouvements de
bons, puis lancent deux serveurs sur la même base : doubles requêtes, crédits
concurrents, rollback, fermetures/réouvertures, droits d’accès, conservation après
redémarrage et absence de données carte. Ils ajoutent des fixtures ; ils ne vident
aucune table. Le helper navigateur force un stockage fichiers temporaire à moins
qu’une base de test lui soit explicitement passée.

Restent avant usage réel : configuration du compte boutique, validation des produits et tarifs,
financement réel avec reprise après incident, activation de Brevo,
compensations bancaires réelles et politique de conservation. Ne pas ouvrir la simulation aux commandes réelles.

## Catalogue administrable

Avec PostgreSQL, l’onglet **Catalogue** de `/gestion` permet de modifier les produits,
descriptions, photos, formats, prix, portions et accompagnements. Les produits peuvent
être masqués ou signalés indisponibles ; chaque format peut également être désactivé.
Il s’agit de disponibilités manuelles, pas d’un suivi de quantités en stock.

Pour initialiser une installation de production :

```sh
npm run db:migrate
npm run db:seed-catalog
```

L’initialisation conserve les produits et tarifs de la démo : les vérifier avant
l’ouverture. Elle ne remplace pas un catalogue déjà initialisé. En développement et
en test, cette initialisation est automatique. Sans PostgreSQL, la démo conserve le
catalogue défini dans le code et ne propose pas son administration.

Les prix des commandes sont calculés depuis la base. Un changement de catalogue
pendant la commande demande une actualisation avant confirmation ; une rupture bloque
l’achat, même avec un panier déjà ouvert. Les commandes enregistrées conservent leurs
libellés et tarifs d’origine. Les pages actualisent le catalogue au retour sur l’onglet
et toutes les 60 secondes. Deux éditions concurrentes ne s’écrasent pas ; une requête
répétée après une coupure réseau ne crée pas une seconde modification.

Les photos importées sont redimensionnées avant envoi et enregistrées en PostgreSQL,
sans dépendre du disque temporaire de l’hébergement. Elles doivent être incluses dans
les sauvegardes de la base. Les formats existants se désactivent plutôt que se supprimer,
afin de garder les paniers existants compréhensibles.

Vérifications sur bases jetables : `npm run test:catalog-db` et
`npm run test:catalog-browser`, avec `TEST_DATABASE_URL` défini.

L’audit npm signale une dépendance esbuild ancienne dans `drizzle-kit`
(développement). Ne pas exposer Drizzle Studio. Les alertes existantes Express/Vite
restent également à traiter avant la mise en production.

## Accès boutique : Better Auth

Avec PostgreSQL, les routes privées utilisent Better Auth **1.7.27** et son
adaptateur Drizzle. Aucun compte client n’est requis pour commander. L’inscription
publique est désactivée. `ADMIN_TOKEN` est ignoré dans ce mode ; il ne permet pas
de contourner la connexion. L’accès nécessite un compte autorisé et une session
ayant effectivement validé un code TOTP ou un code de secours.

Configurer `BETTER_AUTH_URL` avec l’origine exacte du site, HTTPS en production,
et `BETTER_AUTH_SECRET` avec au moins 32 octets aléatoires encodés. Par exemple,
générer la valeur localement avec `openssl rand -hex 32`, puis la conserver dans
les secrets de l’hébergeur. Le secret est stable entre déploiements et partagé
entre instances : il sert notamment à chiffrer les données 2FA. Le conserver avec
les éléments nécessaires à la restauration de la base, séparément du dépôt.

Appliquer les migrations avant le démarrage :

```sh
npm run db:migrate
npm run boutique:create
npm run dev
```

La création du compte se fait dans un terminal interactif sur une machine ayant
accès à la base. Le mot de passe est demandé deux fois, avec saisie masquée ;
il ne figure ni dans les arguments de commande, ni dans les logs. La commande
refuse un compte déjà existant. L’opérateur doit vérifier l’adresse e-mail fournie.

À la première connexion sur `/gestion`, configurer une application d’authentification
avec le QR code généré localement (ou la clé manuelle), vérifier le premier code
et conserver les codes de secours. Aucun secret n’est transmis à un générateur de
QR code externe. Un code de secours n’est utilisable qu’une fois. Les commandes
restent inaccessibles tant que le second facteur n’est pas validé. Les anciennes
sessions ouvertes avec le seul mot de passe ne deviennent pas autorisées lorsque
la 2FA est activée sur le compte. Les routes inutilisées de gestion de compte,
d’extraction du secret ou de désactivation 2FA ne sont pas exposées par Express.

Sessions stockées en base, cookies HTTP-only et SameSite=Lax, Secure sous HTTPS,
expiration glissante de huit heures. Pas de jeton d’authentification en localStorage.
La déconnexion supprime la session serveur. Les permissions sont revérifiées en
base pour chaque accès privé. La limitation des tentatives est persistée et un
verrouillage temporaire protège les vérifications 2FA après échecs répétés.

`TRUST_PROXY_HOPS` vaut 0 par défaut en accès direct. Configurer le nombre réel de
proxies uniquement après choix de l’hébergement : cette valeur détermine l’adresse
client utilisée pour limiter les tentatives. L’en-tête interne utilisé par Better
Auth est systématiquement remplacé par le serveur ; un client ne peut pas le choisir.

Pour activer « Mot de passe oublié », configurer Brevo et le mode d’envoi commun :
`sandbox` vers une adresse de test en développement/démo, `live` en production.
`disabled` empêche aussi cet envoi, même avec une clé API renseignée. Le lien expire après
quinze minutes et n’est utilisable qu’une fois. Changer le mot de passe révoque les
sessions, sans supprimer le second facteur. Sans configuration Brevo, le lien de
récupération n’est pas affiché. L’envoi est direct et borné dans le temps ; en cas
d’erreur, l’utilisateur peut redemander un lien. Les e-mails de commande utilisent la file persistante décrite ci-dessous.

Récupération opérateur sans e-mail : `npm run boutique:password`, dans un terminal
ayant accès à la base. Cette commande modifie le mot de passe, révoque les sessions
et conserve la 2FA. Si l’application **et** tous les codes de secours sont perdus,
la procédure de vérification d’identité et de réinitialisation du second facteur
reste à définir avant la mise en service ; aucune route publique ne le désactive.

Vérifier sur des bases jetables :

```sh
TEST_DATABASE_URL=postgresql://localhost/fromagerie_test npm run test:db
TEST_DATABASE_URL=postgresql://localhost/fromagerie_browser_test npm run test:auth-browser
```

Utiliser des bases distinctes pour ces suites afin de ne pas cumuler leurs
limitations de tentatives. La suite navigateur vérifie Chromium et WebKit :
configuration, QR local, TOTP, codes de secours, rechargement, reconnexion et
déconnexion. Les tests n’envoient aucun e-mail réel. `npm run test:browser`
conserve aussi le parcours de la démo fichiers.

Schéma vérifié contre `getAuthTables()` et le plugin 2FA de la version installée.
Lors d’une mise à jour Better Auth, revoir ce schéma et les migrations avant mise
en production. Références : [Express](https://better-auth.com/docs/integrations/express),
[double authentification](https://better-auth.com/docs/plugins/2fa),
[récupération du mot de passe](https://better-auth.com/docs/authentication/email-password),
[envoi Brevo](https://developers.brevo.com/reference/send-transac-email).

## Notifications de commande : Brevo

Avec PostgreSQL, confirmation client et notification boutique sont enregistrées dans
la transaction de création de commande. Les transitions « Prête » et « Annulée »
ajoutent leur notification client dans la même transaction. Une requête répétée
ne crée pas un deuxième message. Le contenu est conservé avec les noms, options,
précisions et montants de la commande. L’annulation n’annonce aucun remboursement
non confirmé. Les commandes de simulation portent une mention de démonstration.

Dans `.env` :

- `EMAIL_DELIVERY_MODE=disabled` : aucun envoi ; les messages restent en base.
- `sandbox` : envois réels exclusivement vers `EMAIL_TEST_RECIPIENT`, y compris les
  notifications boutique. Utiliser uniquement une adresse de test sous votre contrôle.
- `live` : destinataires clients et `SHOP_NOTIFICATION_EMAIL` ; les commandes de
  simulation sont ignorées. Le paiement réel reste à intégrer avant usage commercial.

Les modes actifs nécessitent `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` validé dans Brevo,
`SHOP_NOTIFICATION_EMAIL` et PostgreSQL. Configurer SPF/DKIM et vérifier les modèles
sur les clients mail avant activation. Aucun secret n’est envoyé au navigateur.
L’envoi de récupération du mot de passe reste indépendant et direct.

Un traitement dans le serveur lit la file toutes les quinze secondes, au plus vingt
messages successifs par passage. Aucun service worker séparé n’est requis.
Réservation SQL avec bail de soixante secondes et `SKIP LOCKED` ; les baux expirés
sont repris après redémarrage. Les tentatives conservent le corps exact de la
requête et la même clé Brevo. Cinq tentatives au maximum, espacées, dans une
fenêtre conservatrice de dix minutes. Une interruption après envoi ne provoque
pas une relance aveugle avec une nouvelle clé. La confirmation client est traitée
avant ses notifications de disponibilité ou d’annulation.

Dans `/gestion` → **notifications** : cent derniers envois, compteurs et actualisation.
« Transmis à Brevo » signifie accepté par son API, pas livré dans la boîte mail.
Seuls les refus confirmés peuvent être relancés, après correction de leur cause.
Une réponse incertaine reste « À vérifier dans Brevo », sans bouton de relance :
contrôler les journaux prestataire avant intervention. Une confirmation en échec
bloque les notifications client suivantes jusqu’à résolution. Les notifications
non envoyées et les erreurs restent conservées ; aucune panne mail n’efface la commande.

La déduplication prestataire ne constitue pas une garantie absolue « exactement
une fois ». Les accusés de livraison, rebonds et plaintes par webhook restent à intégrer :
l’interface ne prétend pas suivre ces événements aujourd’hui. Les messages de
manque, bon et remboursement simulé sont décrits ci-dessous.
Références : [API Brevo](https://developers.brevo.com/reference/send-transac-email),
[clé d’idempotence](https://developers.brevo.com/docs/heterogenous-versions-batch-emails).

Tests sans aucun envoi externe, sur des bases jetables **distinctes et vides** :

```sh
TEST_DATABASE_URL=postgresql://localhost/fromagerie_email_test npm run test:email-db
TEST_DATABASE_URL=postgresql://localhost/fromagerie_email_browser_test npm run test:email-browser
```

La suite PostgreSQL simule les pannes avant/après envoi, les requêtes concurrentes,
la déduplication, le rollback commande/file et le blocage des relances incertaines.
La suite navigateur vérifie l’espace notifications sur Chromium et WebKit mobile.

## Produits manquants et choix du client

Cette étape fonctionne avec PostgreSQL. Dans `/gestion` → commandes →
**Produits manquants**, sélectionner les nouvelles quantités manquantes et le
motif communiqué au client. Le serveur calcule la valeur nette depuis les lignes
historiques, après répartition de la réduction au centime. Les quantités et montants
cumulés sont bornés ; les prix actuels du catalogue ne sont pas utilisés. Le signalement,
l’audit et son e-mail sont enregistrés dans une transaction. Une réponse perdue se
reprend avec la même clé de requête, sans créer un deuxième dossier.

Le client ouvre `/votre-choix#jeton-personnel` sans compte boutique. Le jeton reste
dans le fragment du navigateur et les corps POST ; il n’est pas placé dans les URLs
API ni les journaux. La page est `noindex`. Elle expose uniquement le dossier concerné,
pas les coordonnées ou l’ensemble des commandes. Aucun choix n’est appliqué à
l’ouverture du lien : le client sélectionne une solution et confirme explicitement.
Un choix répété retrouve le résultat ; un autre choix est refusé après confirmation.

- **Bon d’achat** : émission atomique et journalisée, utilisable dans le checkout
  existant, solde conservé entre achats. Validité provisoire de douze mois calendaires.
- **Remboursement** : part carte et part bon calculées proportionnellement au
  financement initial, au centime et avec contrôle des compensations cumulées.
  Pour les commandes actuelles de démonstration, la part carte est **simulée**.
  La part bon est restituée sur le bon d’origine dans la base de démonstration.
  Une répétition ne recrédite pas le bon. Les éventuelles opérations réelles restent
  `refund_pending` : aucun appel Stripe/Stancer et aucune annonce de succès bancaire.
- **Bon d’origine expiré ou bloqué** : dossier `needs_review`, aucune restitution
  déclarée réussie ; la politique de prolongation/remplacement reste à valider avec
  le fromager. Aucune réactivation silencieuse d’un bon.

Le lien expire après sept jours, sans décision automatique. Cette durée technique
est isolée dans le service et reste à confirmer avec la boutique. **Renouveler le
lien et l’e-mail** invalide le précédent et crée une nouvelle notification. La
boutique peut ouvrir/copier le lien après émission, notamment pour tester la démo
lorsque Brevo est désactivé. Les dossiers traités restent consultables en gestion.

Les nouveaux e-mails de choix, bon et traitement de remboursement passent par la
même file durable. Leur contenu et leur requête Brevo contiennent des secrets :
ils sont chiffrés en AES-256-GCM dans la file. Les tables métier ne conservent que
les empreintes des jetons/codes entiers ; les copies de paiement masquent le code
du bon, en conservant uniquement ses quatre derniers caractères. Les codes sont dérivés d’un identifiant aléatoire
par HMAC ; aucun code personnel n’est exposé dans l’onglet notifications ou l’audit.

**Clé de production :** renseigner `PRIVATE_DATA_SECRET` (au moins 32 caractères
aléatoires) distinct de `BETTER_AUTH_SECRET`. Le serveur de production refuse de
partir sans cette clé. En local, un repli sur le secret d’authentification permet
la démo. Conserver cette clé dans les secrets d’hébergement et dans la procédure
de restauration ; sa rotation nécessite une migration des données et des liens.
Changer directement la clé rend les anciens liens, codes à réafficher et e-mails
chiffrés inutilisables. Ne pas exporter les clés avec un dump SQL.

Avant activation commerciale : brancher les remboursements chez le prestataire
choisi avec reprises et confirmation serveur, puis l’e-mail de remboursement
**confirmé** ; valider les politiques provisoires et traiter les cas `needs_review`.
Les manques portent aujourd’hui sur des unités complètes de ligne commandée,
avec leurs accompagnements chiffrés ; le retrait isolé d’un accompagnement à
l’intérieur d’une unité reste hors de ce parcours.

Tests sans paiement ni envoi externe, sur bases jetables distinctes :

```sh
TEST_DATABASE_URL=postgresql://localhost/fromagerie_shortages_test npm run test:shortages-db
TEST_DATABASE_URL=postgresql://localhost/fromagerie_shortages_browser_test npm run test:shortages-browser
```

## Bons d’achat et codes promo

Avec PostgreSQL, `/gestion` → **bons et promos** permet de :

- Créer un bon avec montant, libellé et date de fin ; son code aléatoire est généré
  côté serveur. Copier ce code après création pour le remettre au client. Aucun
  envoi d’e-mail n’est déclenché par cette création manuelle.
- Consulter le solde disponible, les réservations, les mouvements et les références
  de commandes ; les bons issus d’un produit manquant indiquent leur commande d’origine.
- Désactiver ou réactiver un bon sans modifier son solde ni son expiration.
- Créer et modifier une réduction fixe ou en pourcentage : début/fin, panier minimum,
  limite globale d’utilisations et activation. Le code d’une promotion reste immuable.

Un seul code s’applique à chaque commande. Le crédit restant d’un bon est réutilisable
jusqu’à son expiration. Une promotion est comptabilisée dans la même transaction que
la commande ; une annulation ne libère pas son utilisation. Les promotions déjà utilisées
peuvent être modifiées sans changer les prix des commandes passées. Si le montant à payer
a changé depuis le récapitulatif client, la confirmation est refusée et demande une nouvelle
vérification.

Les codes complets des bons ne sont pas exposés dans les listes ni les commandes.
Les créations manuelles conservent une copie chiffrée avec `PRIVATE_DATA_SECRET` pour
reprendre la même requête après une réponse réseau perdue. Garder cette clé stable et
sauvegardée séparément de PostgreSQL. Les opérations d’administration sont journalisées
avec leur auteur et une clé de requête unique. Une réservation de paiement en cours bloque
la désactivation du bon. Les plafonds d’utilisation des promotions sont sérialisés en base.

Appliquer `npm run db:migrate` avant de démarrer cette version. Les commandes et paiements
restent simulés ; le raccordement du futur prestataire devra réserver puis consommer les
avantages selon l’état réel du paiement, avec libération après expiration/échec confirmé.

Tests : `npm run test:benefits-db` et `npm run test:benefits-browser`, avec
`TEST_DATABASE_URL` pointant vers une base jetable.
