# Environnements et démarrage

Un seul projet, un serveur Express modulaire et un frontend React. Aucun service
supplémentaire n’est nécessaire pour ce volume. Les règles métier sont dans `shared/` ;
les accès aux bases, secrets et prestataires restent dans `server/`.

## Modes

| Mode `APP_ENV` | Commande                             | `NODE_ENV`    | Base                                           | Commandes            | E-mails                      |
| -------------- | ------------------------------------ | ------------- | ---------------------------------------------- | -------------------- | ---------------------------- |
| `development`  | `npm run dev`                        | `development` | Locale ou fichiers                             | Simulation           | Désactivés ou sandbox        |
| `demo`         | `npm run build`, puis `npm run demo` | `production`  | PostgreSQL dédiée                              | Simulation           | Désactivés ou sandbox        |
| `production`   | `npm run build`, puis `npm start`    | `production`  | PostgreSQL dédiée                              | Fermées actuellement | Désactivés ou live           |
| `test`         | `npm test`, `npm run test:*`         | `test`        | Base jetable explicite ou fichiers temporaires | Simulation           | Aucun envoi réseau configuré |

`NODE_ENV=production` active les optimisations techniques de Node/React. Il ne signifie
pas qu’une démo peut utiliser les données ou les prestataires de production.

Le paiement réel n’est pas encore intégré. `PAYMENT_MODE=simulation` est refusé en
production, et `PAYMENT_MODE=disabled` ferme les nouvelles commandes côté API **et**
interface. Le catalogue et l’espace boutique restent consultables. Les commandes déjà
enregistrées ne sont pas effacées. Ne pas ouvrir commercialement avant intégration du paiement.

## Fichiers et secrets

- Développement : `.env`, à partir de `.env.example`.
- Démo : `.env.demo`, à partir de `.env.demo.example`.
- Production : variables de l’hébergement, ou `.env.production` pour une installation
  maîtrisée, à partir de `.env.production.example`.

Les fichiers contenant les secrets sont ignorés par Git. Seuls les exemples sont versionnés.
Une commande de production ne lit jamais le `.env` du poste de développement. Une valeur
`APP_ENV` ou `NODE_ENV` incompatible avec la commande provoque une erreur explicite.
Les paramètres sont validés avant toute connexion PostgreSQL ou démarrage de traitement mail.

Les comptes boutique, mots de passe, bases et secrets sont distincts pour chaque environnement.
En production, `BETTER_AUTH_SECRET` et `PRIVATE_DATA_SECRET` doivent être différents et stables.
Sauvegarder les clés séparément de la base. Ne jamais copier une base clients en démo pour tester.

## Développement existant

Aucune modification de votre `.env` ni migration de votre base n’est effectuée par cette refonte.
Pour mettre à jour votre installation locale :

```sh
npm run db:migrate
npm run dev
```

Si `DATABASE_URL` est renseigné, la migration affecte une base non affectée au développement.
Les données existantes sont conservées. Sans PostgreSQL, les fichiers de développement
sont désormais rangés dans `.data/development/`. Les anciens fichiers à la racine de `.data/`
ne sont ni déplacés ni importés automatiquement ; `DATA_DIR` permet de les désigner explicitement.

## Créer une démo indépendante

Créer une nouvelle base PostgreSQL, puis remplir `.env.demo`. Ne pas utiliser la base
locale déjà affectée au développement.

```sh
npm run db:migrate -- --environment=demo
npm run db:bind -- --environment=demo
npm run db:seed-catalog -- --environment=demo
npm run boutique:create -- --environment=demo
npm run build
npm run demo
```

Facultatif : `npm run db:seed-demo -- --environment=demo` crée les codes connus de la
maquette, sans réinitialiser les soldes existants. Cette commande est refusée en développement
et en production. La création de données de démo reste une action explicite.

## Affectation des bases

La table `application_environment` conserve l’environnement propriétaire de chaque base.
Une base affectée ne peut pas changer d’environnement, même en lançant une autre commande.
Les démarrages et commandes d’administration refusent les bases affectées à un autre mode.
L’affectation de développement et de test est automatique ; celle de démo et de production
nécessite `db:bind`. Une base contenant des commandes simulées ne peut pas être affectée à
la production. Les mouvements de bons et historiques ne sont pas réécrits.

Pour préparer une base de production **neuve**, après configuration des secrets :

```sh
npm run db:migrate -- --environment=production
npm run db:bind -- --environment=production
npm run db:seed-catalog -- --environment=production
npm run boutique:create -- --environment=production
npm run build
npm start
```

Le catalogue initial reprend les produits de la maquette : vérifier les tarifs et disponibilités
avant ouverture. Les migrations restent une étape explicite du déploiement, pas une opération
cachée au démarrage. L’hébergeur devra exécuter les migrations avec un compte autorisé,
puis lancer l’application avec ses droits usuels. Prévoir sauvegardes et procédure de restauration.

## Politique mail commune

`EMAIL_DELIVERY_MODE` s’applique aux commandes **et** à la récupération du compte boutique :

- `disabled` : aucun envoi Brevo, même si une clé API est présente.
- `sandbox` : tous les destinataires sont redirigés vers `EMAIL_TEST_RECIPIENT`, y compris
  les liens de récupération de mot de passe. Réservé au développement et à la démo.
- `live` : réservé à la production ; les emails de commandes simulées restent ignorés.

Un mode d’envoi incomplet fait échouer le démarrage. Aucun secret n’est exposé à React :
`/api/runtime` ne retourne que le nom de l’environnement et l’ouverture des commandes.

## Vérifications

`npm run check` vérifie le typage strict des fichiers TypeScript, les variables inutilisées,
les tests unitaires, le formatage et le build. Le frontend conserve encore des fichiers JSX,
non vérifiés par TypeScript ; leur conversion peut continuer progressivement.

Les tests ne chargent aucun fichier `.env`. Ils refusent `DATABASE_URL` et n’utilisent que
`TEST_DATABASE_URL`, dont le nom de base doit contenir `test`, `browser`, `regression` ou `qa`.
Utiliser une base jetable **distincte par suite** ; le test d’environnement affecte sa base à la
production pour vérifier réellement le refus des commandes, sans utiliser une base réelle.

```sh
TEST_DATABASE_URL=postgresql://localhost/fromagerie_environment_test npm run test:environment-db
TEST_DATABASE_URL=postgresql://localhost/fromagerie_orders_test npm run test:db
npm run test:browser
```

`.github/workflows/check.yml` exécute automatiquement les contrôles, les tests PostgreSQL
et les parcours Chrome/WebKit sur chaque push et pull request. PostgreSQL est éphémère,
les bases sont séparées et aucun secret boutique n’est fourni. Ce workflow ne déploie rien.

## Organisation

- `src/` : interface, composants, état navigateur et styles.
- `shared/` : types, catalogue initial, routes et règles métier utilisés des deux côtés.
- `server/config/` : validation des environnements, paiements et politique mail.
- `server/http/` : routes par domaine et service des fichiers React/Vite.
- `server/services.ts` : construction des services et ressources serveur.
- `server/index.ts` : démarrage HTTP et arrêt propre.
- `server/db/` : schéma, migrations, affectation des bases et journal des bons.
- `scripts/` : points d’entrée explicites de développement, démo, production et gestion.
- `tests/` : tests isolés des données et services réels.

Le traitement des emails reste dans le même processus que l’API, avec une file persistante
en base et des verrous. Il ne nécessite pas un worker payant séparé pour le volume prévu.
