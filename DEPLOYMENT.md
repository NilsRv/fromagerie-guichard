# Déployer la démo complète sur Netlify

Le dépôt contient le frontend Vite, l’API Express adaptée à Netlify Functions,
les commandes persistantes et l’accès privé à `/gestion`. L’entrée `api.mts`
utilise l’API HTTP native de Netlify (export par défaut), ce qui garantit le
packaging ES Modules nécessaire à Better Auth. `netlify.toml` configure
le build, le répertoire publié, les routes API, le rechargement des pages et les
headers. Un simple glisser-déposer de `dist` ne déploie pas l’API.

La démo utilise uniquement des paiements simulés et n’envoie aucun e-mail.
Elle n’est pas une boutique en production. Les pages sont marquées `noindex`.

## 1. Préparer une base PostgreSQL de démonstration

Créer une base distante distincte du développement et de la production. Utiliser
la chaîne de connexion TLS fournie par l’hébergeur, de préférence avec un pooler
compatible avec les transactions. Ne pas désactiver la vérification TLS.

Copier `.env.netlify.example` vers `.env.netlify`, puis renseigner la connexion,
l’URL HTTPS exacte de la démo et deux secrets stables distincts de 32 caractères
minimum. Générer chaque secret avec `openssl rand -hex 32`. Garder le fichier
local et ignoré par Git. Il ne remplace pas `.env` ou `.env.demo`.

Depuis un terminal, avec les dépendances installées :

```sh
node --env-file=.env.netlify --import tsx server/db/migrate.ts
node --env-file=.env.netlify --import tsx server/db/bind.ts
node --env-file=.env.netlify --import tsx server/catalog/seed.ts
node --env-file=.env.netlify --import tsx server/auth/manage.ts
```

La commande `bind` affecte définitivement cette base à `demo`. La création du
compte demande l’adresse, le nom et le mot de passe dans le terminal. Aucun
compte public n’est créé automatiquement. Lors de la première connexion à
`/gestion`, terminer la configuration du second facteur et garder les codes de
secours. Aucun e-mail de récupération n’est envoyé dans cette démo.

Pour proposer aussi les exemples de bons et promotions, facultativement :

```sh
node --env-file=.env.netlify --import tsx server/db/seed-demo.ts
```

Les migrations restent une opération explicite : ne pas les exécuter dans la
Function à chaque démarrage, ni les appliquer à une base de production.

## 2. Configurer le projet Netlify

Relier le dépôt Git à Netlify et choisir la branche destinée à la démonstration.
Les paramètres suivis dans `netlify.toml` sont :

| Paramètre           | Valeur              |
| ------------------- | ------------------- |
| Base directory      | racine du dépôt     |
| Build command       | `npm run build`     |
| Publish directory   | `dist`              |
| Functions directory | `netlify/functions` |
| Node.js             | 22                  |

Dans **Project configuration → Environment variables**, définir les valeurs
ci-dessous, disponibles pour **Builds et Functions** si le choix des scopes est
proposé. Ne pas les préfixer par `VITE_` : aucune de ces valeurs ne doit être
intégrée au JavaScript public.

| Variable              | Valeur                                               |
| --------------------- | ---------------------------------------------------- |
| `APP_ENV`             | `demo`                                               |
| `PAYMENT_MODE`        | `simulation`                                         |
| `EMAIL_DELIVERY_MODE` | `disabled`                                           |
| `DATABASE_URL`        | connexion PostgreSQL distante dédiée à la démo       |
| `BETTER_AUTH_URL`     | URL HTTPS exacte du site, sans chemin ni slash final |
| `BETTER_AUTH_SECRET`  | secret stable du compte boutique                     |
| `PRIVATE_DATA_SECRET` | autre secret stable pour les données privées         |
| `TRUST_PROXY_HOPS`    | `1`                                                  |

Pour un projet Netlify existant, définir aussi `AWS_LAMBDA_JS_RUNTIME=nodejs22.x`
dans l’interface Netlify afin de fixer la version Node de la Function, puis
redéployer. `NODE_VERSION=22` dans `netlify.toml` fixe la version du build.

Ne pas renseigner `HOST`, `PORT`, `DATA_DIR` ou `ADMIN_TOKEN`. Le stockage fichiers
local n’est pas utilisé sur Netlify. Ne pas mettre `NODE_ENV=production` dans les
variables de build : Netlify doit installer Vite et les autres outils de build.
La Function applique elle-même le mode Node de production.

Le build Netlify vérifie la cohérence des variables et refuse une configuration
incomplète. Il ne vérifie pas l’accès réseau à PostgreSQL ni son schéma.

Si les Deploy Previews sont activées, leur donner une base et des secrets séparés,
ainsi qu’un `BETTER_AUTH_URL` correspondant à leur URL, ou les désactiver. Ne pas
faire pointer une preview vers la base d’une autre démo ou de la production.

## 3. Déployer et vérifier

Pousser la branche puis vérifier que Netlify déploie à la fois `dist` et la
Function `api`. Après toute modification de variable, relancer un déploiement.

Contrôler sur l’URL déployée :

- `/api/runtime` renvoie `environment: "demo"` et `checkoutEnabled: true`.
- `/api/catalog` renvoie du JSON ; `/plateaux` et `/commande` se rechargent.
- Une commande de test reçoit sa référence et apparaît dans `/gestion`.
- La connexion boutique puis la validation du second facteur fonctionnent.
- Un changement de statut et de disponibilité reste présent après rechargement.
- Sans session, `/api/admin/orders` refuse l’accès.

Une erreur 503 de l’API doit faire vérifier les variables, l’accessibilité de la
base, les migrations et son affectation à `demo`. Les logs de Function ne doivent
pas contenir les secrets. Garder les deux secrets identiques entre déploiements.

## Vérifications locales

```sh
npm ci
npm run check
npm run test:responsive
```

Les tests d’intégration exigent une base jetable nommée explicitement `test` :

```sh
TEST_DATABASE_URL=postgresql://localhost/fromagerie_test npm run test:db
TEST_DATABASE_URL=postgresql://localhost/fromagerie_test npm run test:netlify-db
```

La CI lance les vérifications, les parcours mobiles et l’intégration Netlify.
Le test de packaging utilise le packager officiel Netlify dans une installation
isolée et vérifie le démarrage du package final hors du dépôt.
Les tests locaux ne remplacent pas la dernière vérification sur l’hébergement.

Références : [Express sur Netlify](https://docs.netlify.com/build/frameworks/framework-setup-guides/express/),
[variables des Functions](https://docs.netlify.com/build/functions/environment-variables/).
