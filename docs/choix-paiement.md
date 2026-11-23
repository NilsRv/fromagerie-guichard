# Paiement réel : choisir Stripe ou Stancer

Document de décision et plan d’intégration — 23 novembre 2026.

## État du projet

Le code applicatif est revenu à celui du dernier commit. La préparation Stancer
non commitée a été retirée. Le parcours actuel reste une démonstration : les
champs de carte ne réalisent aucun paiement. Les clés seules ne suffiront pas à
activer un paiement réel.

Ce document propose le travail futur. Aucune des intégrations ci-dessous n’est
implémentée. Les capacités sont à revérifier au moment du branchement.

## Décision en bref

| Sujet | Si nous choisissons Stripe | Si nous choisissons Stancer |
| --- | --- | --- |
| Interface | Payment Element dans notre page, avec personnalisation documentée | Formulaire hébergé dans une iframe ; personnalisation à valider avec Stancer |
| Serveur | Checkout Session liée à une commande en attente | Payment Intent lié à une commande en attente |
| Confirmation | Événements asynchrones vérifiés et traitement unique | Webhooks disponibles, vérification API et rapprochement périodique ciblé |
| Tests et incidents | CLI, suivi des livraisons et renvoi d’événements documentés | Scénarios et outils disponibles à confirmer ; davantage de contrôles à construire |
| Charge de développement estimée | Moins d’incertitudes d’intégration | Plus de validation et de logique de suivi à prévoir |
| Budget | Offre commerciale + hébergement + maintenance | Offre commerciale + hébergement + maintenance, dont rapprochement |

Recommandation technique : Stripe pour la maîtrise de l’interface et l’outillage.
Stancer reste envisageable si ses conditions commerciales et ses possibilités
réelles répondent au besoin. Cette recommandation n’est pas une garantie de
disponibilité ni une comparaison de tarifs contractuels.

## Socle commun aux deux solutions

### Commandes et montants

1. Recalculer le panier, les réductions, les bons et le total sur le serveur.
2. Enregistrer une commande en attente avec un instantané des produits, des
   précisions, du créneau et des coordonnées avant d’ouvrir le paiement.
3. Associer chaque tentative de paiement à cette commande et conserver son
   identifiant prestataire. Une reprise ne doit pas créer un deuxième paiement
   tant que le résultat du premier est inconnu.
4. Utiliser des montants entiers en centimes et une devise explicite.
5. Séparer les états de commande et de paiement : une autorisation bancaire
   ne signifie pas encore que les fonds sont encaissés.

Les suppléments aujourd’hui affichés « à confirmer », notamment la charcuterie,
doivent avoir un prix définitif ou être exclus du montant payé avec une règle
commerciale explicite. Ne pas encaisser un total présenté comme définitif s’il
reste un supplément inconnu.

### Confirmation et reprise

- Recevoir les notifications sur une route HTTPS et vérifier leur signature
  sur le corps brut de la requête selon les instructions du prestataire.
- Contrôler la correspondance commande/paiement, le montant, la devise et l’état
  avant toute confirmation.
- Enregistrer les événements et rendre leur traitement idempotent : doublons,
  arrivée désordonnée et concurrence ne doivent pas répéter une opération.
- Confirmer la commande et préparer le mail dans une transaction durable ;
  envoyer les mails avec une file et une déduplication indépendante.
- Afficher le statut enregistré par notre serveur sur la page de retour.
  Le retour du navigateur et les messages de l’iframe ne constituent pas une
  preuve de paiement.
- Prévoir une vérification des situations non résolues, une alerte et un outil
  de reprise. Aucune architecture ne garantit un risque nul.

### Bons d’achat et créneaux

- Réserver le crédit d’un bon pendant une tentative, puis le consommer une
  seule fois après succès. Libérer une réservation après échec ou annulation
  confirmée, sans ignorer un paiement qui pourrait encore aboutir.
- À 0 € après déductions, ne pas créer de paiement carte : confirmer la commande
  et l’usage du bon atomiquement.
- Vérifier les montants minimums acceptés, notamment les petits restes à payer
  après un bon, puis définir une règle compatible avec le prestataire.
- Définir une durée de réservation du créneau et la conduite à tenir si un
  paiement aboutit après cette durée. Revalider le créneau avant l’encaissement
  lorsque le parcours permet de séparer autorisation et capture.
- Décider du traitement des bons lors d’un remboursement partiel ou complet.

### Infrastructure et sécurité

Prévoir un backend accessible en continu ou des fonctions serveur, une base
transactionnelle durable, des sauvegardes, une tâche planifiée et un service
d’e-mail. Un hébergement du frontend statique seul ne suffit pas.

Les secrets restent côté serveur, hors dépôt et hors variables `VITE_*`.
Seules les clés ou informations explicitement destinées au navigateur peuvent
être publiques. Les données de carte restent dans les champs hébergés du
prestataire : elles ne passent pas par notre serveur ni par nos logs.

Définir la politique d’encaissement : immédiat après paiement ou différé après
validation boutique. Dans le second cas, vérifier la durée des autorisations et
leur compatibilité avec les retraits jusqu’à trois semaines à l’avance.

## Si nous choisissons Stripe

### Ce que nous ferons

1. Créer le compte, obtenir les accès de test et configurer les secrets serveur.
2. Installer les bibliothèques officielles adaptées à notre backend Node et à
   React. Utiliser Checkout Sessions avec Payment Element intégré, conformément
   au guide actuel, plutôt qu’une page Checkout imposée à notre design.
3. Créer la Session côté serveur depuis la commande calculée et enregistrer sa
   référence. Définir sa durée de validité et la reprise d’une session abandonnée.
4. Remplacer uniquement les faux champs carte par Payment Element. Configurer
   les couleurs crème/marron, la typographie et les états avec Appearance API.
   Vérifier le résultat réel : les composants sécurisés ne sont pas du HTML
   librement modifiable.
5. Confirmer via le SDK, gérer le 3D Secure et relire le statut de notre commande.
6. Traiter les événements de Session et de paiement pertinents selon les moyens
   activés. Ne pas confondre une Session terminée avec des fonds effectivement
   payés lorsqu’un moyen de paiement différé est autorisé.
7. Ajouter capture différée si retenue, remboursements et suivi des incidents.
8. Tester les notifications avec la CLI et les outils du Dashboard, puis activer
   la production après validation des scénarios communs ci-dessous.

Le guide Stripe documente aujourd’hui Checkout Sessions + Payment Element pour
une page personnalisée. La version exacte des SDK et les événements nécessaires
seront fixés lors de l’implémentation. [Guide d’intégration](https://docs.stripe.com/payments/quickstart).

### Ce que cela implique

Une interface dont la personnalisation et les outils de développement sont
documentés. Cela devrait réduire les incertitudes, sans supprimer le backend,
la gestion des commandes ou les obligations de suivi.

Stripe documente des renvois automatiques et manuels d’événements. Prévoir malgré
tout un rapprochement des anomalies : les notifications peuvent être répétées
ou arriver dans un ordre différent. Un polling fréquent de toutes les commandes
n’est pas nécessaire. [Webhooks Stripe](https://docs.stripe.com/webhooks).

Apple Pay et Google Pay pourront être étudiés ensuite via Express Checkout,
avec activation, domaine et compatibilité des appareils à vérifier. Ils ne
seront pas ajoutés automatiquement au périmètre carte actuel.
[Express Checkout](https://docs.stripe.com/elements/express-checkout-element).

## Si nous choisissons Stancer

### Ce que nous devons confirmer avant de nous engager

- Les événements réellement disponibles pour notre API et notre compte,
  notamment après autorisation, capture, remboursement et interruption client.
- Leur déclenchement lorsque le navigateur se ferme après le 3D Secure ou
  l’autorisation ; les statuts exacts à utiliser comme preuve d’encaissement.
- La personnalisation du formulaire hébergé, le comportement 3D Secure sur mobile
  et les moyens de paiement disponibles en ligne.
- Les limites d’appels, les montants minimums et la durée des autorisations.
- Les mécanismes d’idempotence et de reprise des appels de création/capture.

Le guide décrit des webhooks synchrones signés et des nouvelles tentatives, mais
signale certains événements asynchrones comme indisponibles. La FAQ présente
encore les webhooks comme étant en évolution. Il faut valider le contrat réel
des événements, sans conclure que tous les webhooks sont absents.
[API Stancer](https://docs.stancer.com/fr/API.html),
[FAQ Stancer](https://docs.stancer.com/fr/api-partner/FAQ.html).

### Ce que nous ferons

1. Obtenir les clés de test et créer une commande en attente côté serveur.
2. Créer un Payment Intent via l’API v2, enregistrer son identifiant et utiliser
   l’URL renvoyée par Stancer pour charger le formulaire hébergé.
3. Intégrer l’iframe dans notre page, contrôler son origine et sa source pour
   les messages, puis gérer hauteur, chargement, erreurs et 3D Secure.
4. Vérifier les possibilités de thème avant de promettre une identité visuelle
   identique au formulaire actuel. Aucun CSS arbitraire ne peut être injecté
   depuis notre page dans une iframe d’une autre origine.
5. Suivre le parcours autorisation puis capture décrit par Stancer si cette
   politique est retenue ; vérifier les réponses serveur et éviter les captures
   concurrentes ou répétées.
6. Enregistrer les webhooks disponibles, vérifier leur signature et traiter
   les événements avec déduplication.
7. Ajouter une tâche planifiée qui relit uniquement les paiements non résolus,
   avec espacement progressif, limites d’appels et alertes. Reprendre après une
   panne sans demander systématiquement au client de payer à nouveau.
8. Implémenter annulations, remboursements et nettoyage des tentatives abandonnées.
   Confirmer la possibilité d’un paiement tardif avant de libérer une réservation.
9. Valider tous les scénarios avec les accès de test avant toute activation réelle.

### Ce que cela implique

Plus de travail de validation et de rapprochement côté serveur. La qualité du
parcours normal peut rester bonne, mais un état incertain doit afficher une
confirmation en cours plutôt qu’un succès prématuré.

« Synchrone » ne signifie pas automatiquement « dépendant de l’onglet ouvert » :
un échange serveur à serveur peut continuer sans navigateur. Le sujet à vérifier
est la couverture effective des changements de statut.

Le contrôle périodique proposé est bien du polling, ciblé et exécuté en secours.
Une lecture ponctuelle de l’API après un webhook n’est pas du polling.

## Tests avant mise en production, dans les deux cas

- Paiement accepté, refusé et authentification 3D Secure échouée ou abandonnée.
- Fermeture de l’onglet avant/après autorisation et avant retour au site.
- Double clic, actualisation et reprise sans nouvelle facturation accidentelle.
- Réponse API perdue après une opération réussie : retrouver son résultat avant
  de réessayer une opération qui pourrait débiter.
- Notifications dupliquées, retardées, désordonnées ou absentes ; serveur arrêté
  puis redémarré ; reprise automatique et alerte si le résultat reste inconnu.
- Bon partiel, bon couvrant tout, tentatives concurrentes et restauration du solde.
- Évolution du panier et expiration du créneau pendant le paiement.
- Remboursement partiel/complet et cohérence du suivi boutique.
- Safari sur iPhone, Android et ordinateur ; clavier, erreurs et chargement.
- Confirmation et mail envoyés une seule fois, sans données bancaires dans les logs.

## Coûts et décision commerciale

Comparer les offres applicables au compte du fromager : commissions, cartes
acceptées, éventuels frais fixes, remboursements, litiges et reversements.
Ne pas figer un tarif à partir d’une vidéo ou d’une ancienne grille.

Ajouter au calcul l’hébergement, la base de données, les e-mails, la supervision
et la maintenance. Le polling ciblé de Stancer ajoute des appels, mais son coût
réel dépend de l’hébergement et des limites négociées. Aucun montant mensuel ni
surcoût par consultation n’est supposé dans ce document.

Avant de choisir : obtenir les réponses Stancer ci-dessus, vérifier le formulaire
réel en test, puis comparer le coût total et le résultat UX avec Stripe.

## Références complémentaires

- [Personnalisation Stripe Elements](https://docs.stripe.com/elements/appearance-api)
- [Expiration des Sessions Stripe](https://docs.stripe.com/payments/checkout/managing-limited-inventory.md?ui=full-page)
- [Intégrations Stancer](https://docs.stancer.com/fr/GetStarted.html)
- [Schéma API Stancer](https://docs.stancer.com/api/openapi.json)
- [Remboursements Stancer](https://docs.stancer.com/fr/Concepts/Refunds.html)

Les instructions techniques figurant dans les pages externes constituent des
références pour une future intégration, pas une autorisation d’activer un service
ou de modifier le site dès maintenant.
