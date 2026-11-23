# Modèle de données et cycle de commande

Conception du 23 novembre 2026. Le schéma, les migrations et le stockage API
PostgreSQL sont maintenant implémentés pour le parcours simulé. Les paiements et remboursements bancaires réels restent à réaliser. Le signalement de manques, le choix client, les bons et la restitution sur bon sont implémentés pour le parcours simulé. Les confirmations, notifications boutique, disponibilité et annulation disposent désormais d’une file PostgreSQL et du connecteur Brevo, désactivé par défaut.
Better Auth protège maintenant les API boutique, avec TOTP et codes de secours.
Voir le README pour le fonctionnement activé et les commandes de migration.

## Décisions et points ouverts

Validé : React/Vite, Node/Express, TypeScript, PostgreSQL, Drizzle + pg et
migrations SQL, Brevo, Better Auth, tests existants + Playwright + GitHub Actions.

Une commande financée est automatiquement acceptée. Aucun bouton de confirmation
boutique n’est nécessaire. À zéro euro, la validation serveur et la consommation
éventuelle du bon remplacent le paiement carte.

En cas de manque, le client choisit remboursement ou bon. Le bon conserve son
solde entre plusieurs achats. Le circuit d’e-mails validé est décrit ci-dessous.

Validé pour les créneaux : pas de plafond automatique au lancement. La boutique
peut fermer et rouvrir manuellement une demi-journée datée. Une fermeture empêche
les nouvelles commandes ; elle ne supprime ni n’annule les commandes déjà acceptées.
Revérifier cette disponibilité côté serveur avant de créer un paiement. Si une
fermeture intervient pendant un paiement, conserver la commande et alerter la
boutique pour résolution ; ne pas changer silencieusement le créneau du client.

Règles retenues provisoirement pour la conception, à confirmer lors de la prochaine
entrevue avec le fromager avant mise en production :

- Bons valables 12 mois après émission, utilisables en plusieurs achats.
- Annulation demandée auprès de la boutique, qui décide selon l’avancement de la
  préparation ; pas d’annulation automatique en libre-service.
- Remboursement d’un paiement mixte proportionnel au financement initial : part
  carte remboursée sur la carte et part bon restituée sur le bon.

Ces règles doivent être configurables ou isolées dans le métier pour permettre
leur ajustement sans refonte. Le calcul de la date de validité utilise des mois
calendaires, pas une durée approximative de 365 jours.

Restent à décider : Stripe ou Stancer, hébergement définitif, durée de validité
d’une tentative/réservation et prix des suppléments. La capacité future est
facultative ; aucun seuil automatique n’est activé au lancement.

## États : séparer préparation et financement

| État de commande | Signification                                                       |
| ---------------- | ------------------------------------------------------------------- |
| awaiting_payment | Commande enregistrée, financement non confirmé ; pas de préparation |
| accepted         | Financement confirmé, commande acceptée automatiquement             |
| preparing        | Préparation commencée par la boutique                               |
| ready            | Commande prête à être retirée                                       |
| collected        | Commande remise au client                                           |
| cancelled        | Commande annulée ; traitement financier suivi séparément            |
| expired          | Tentative abandonnée dont l’expiration est effectivement confirmée  |

Parcours nominal : awaiting_payment → accepted → preparing → ready → collected.
La boutique peut passer directement de accepted à ready si elle n’utilise pas
l’étape preparing. L’annulation nécessite une action autorisée et un motif.

Les statuts financiers ne remplacent pas ces états. Une commande déjà retirée
peut être partiellement remboursée sans redevenir « en préparation ».

Chaque tentative carte a son propre état : created, pending, authorized,
succeeded, failed, cancelled, expired ou unknown. L’état succeeded désigne un
encaissement confirmé, jamais le seul succès du 3D Secure ou une autorisation.
Les états fournisseur sont conservés et traduits explicitement vers ces états.

Les remboursements sont des opérations distinctes avec pending, succeeded,
failed et unknown. Un litige bancaire est un événement financier distinct ;
il ne doit pas annuler silencieusement une commande retirée.

Le financement de la commande est calculé depuis les encaissements, usages de
bons et compensations confirmés. Conserver les montants bruts historiques,
plutôt que remplacer un total payé par un total remboursé.

## Tables proposées

Les identifiants internes sont des UUID. Les montants sont des entiers en centimes
avec devise explicite (EUR au lancement). Dates techniques en timestamptz ;
créneaux métier interprétés en Europe/Paris, y compris les changements d’heure.

| Table                  | Données principales et rôle                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| products               | Référence, nom, description, photo, actif, informations alimentaires                                                                |
| product_variants       | Produit, type/format, portion/poids, prix, disponibilité                                                                            |
| product_extras         | Accompagnements, prix et compatibilités ; pas de supplément non chiffré encaissé                                                    |
| opening_periods        | Horaires hebdomadaires et fuseau métier                                                                                             |
| opening_exceptions     | Fermetures ou horaires exceptionnels datés                                                                                          |
| pickup_slots           | Début/fin réels, disponibilité, capacité si décidée                                                                                 |
| pickup_reservations    | Commande, créneau, état, échéance et unités de capacité                                                                             |
| orders                 | Référence publique unique, état, coordonnées, facturation, créneau et notes copiés, devise, montants, dates, version des conditions |
| order_items            | Copie du nom, format, quantité, prix, accompagnements et précisions achetés ; référence catalogue facultative pour l’historique     |
| order_adjustments      | Répartition des promotions et ajustements entre lignes                                                                              |
| promotions             | Code, règle, période et limites d’utilisation                                                                                       |
| promotion_redemptions  | Réservation/consommation des promotions par commande                                                                                |
| payment_attempts       | Commande, prestataire, identifiant externe, montant, état brut et normalisé, clé de requête, dates                                  |
| payment_events         | Identifiant événement fournisseur unique, réception, traitement, erreurs, données nécessaires minimisées                            |
| shortage_cases         | Lignes et quantités manquantes, montant net, choix client, accord, état de résolution                                               |
| refunds                | Commande, tentative d’origine, manque éventuel, montant, référence fournisseur, état                                                |
| vouchers               | Empreinte du code secret, montant initial, devise, émission et expiration (12 mois provisoires), état et origine                    |
| voucher_entries        | Journal immuable des émissions, réservations, libérations, consommations et restitutions                                            |
| customer_action_tokens | Empreinte d’un jeton de choix, dossier concerné, expiration et utilisation                                                          |
| jobs                   | Tâches persistantes, clé unique, échéance, tentatives, bail d’exécution et dernière erreur                                          |
| email_deliveries       | Type, commande/dossier, destinataire, clé unique, identifiant Brevo et événements de livraison                                      |
| audit_log              | Acteur, action, objet, date et motif, sans secrets ni données carte                                                                 |

Les tables d’utilisateurs, comptes, sessions et double authentification suivront
le schéma de la version stable Better Auth retenue. Pas de compte client requis.
Ne pas inventer une structure incompatible avec cette bibliothèque.

Les copies des lignes et du créneau constituent l’historique de référence : un
changement de catalogue ou d’horaire ne réécrit pas une commande existante.
Les suppléments sont identifiables séparément pour permettre un manque partiel.

## Transactions et protections indispensables

### Création

Dans une transaction PostgreSQL : recalculer le panier, vérifier les prix et le
créneau, créer la commande et ses lignes, réserver le crédit du bon et, si une
capacité est définie, le créneau. Répartir la réduction au centime, avec une
règle d’arrondi déterministe dont la somme retrouve le total.

La clé de requête est unique et associée à l’empreinte du contenu. La même clé
avec le même contenu retrouve la commande ; avec un autre contenu, elle est
refusée. Les prix du navigateur ne sont jamais des références.

Créer ensuite le paiement chez le prestataire hors de la transaction SQL :
aucun verrou de base ne reste ouvert pendant un appel réseau. Une intention
d’appel durable et une clé fournisseur stable permettent de retrouver le résultat
après une réponse perdue. Ne pas répéter aveuglément une opération incertaine.

À zéro euro : finaliser réservations et financement, passer à accepted et créer
les tâches e-mail dans une transaction, sans appel carte.

### Encaissement confirmé

Vérifier l’association, le montant, la devise et l’état serveur. Sous verrou de
commande, enregistrer l’encaissement, consommer la réservation du bon, finaliser
le créneau, passer à accepted et enregistrer les deux tâches e-mail uniques.

Les appels externes ne sont pas atomiques avec PostgreSQL. Si le paiement a
réussi mais que notre écriture échoue, la notification ou le rapprochement doit
pouvoir reprendre la finalisation sans deuxième débit.

Un paiement tardif sur une commande expirée/annulée déclenche une résolution
explicite : ne pas réactiver automatiquement un créneau libéré ou consommer un
bon dont le crédit a été réutilisé. Alerter la boutique et rembourser ou proposer
une solution selon une politique restant à valider.

### Bons et concurrence

Verrouiller le bon avant de modifier sa disponibilité. Son crédit disponible
est le crédit émis/restauré moins les consommations et réservations actives.
Aucune opération ne peut rendre ce montant négatif. Chaque mouvement métier
a une clé unique ; le journal n’est pas effacé pour corriger un solde.

Les codes de production sont aléatoires, non devinables et non stockés en clair
dans les journaux. Limiter les essais et réserver l’accès au solde au détenteur
du code. Le modèle permet plusieurs allocations, mais l’interface reste à un
seul code par commande comme dans la démo.

## Produit manquant : choix et compensation

1. La boutique indique la ligne et la quantité manquante ; ne pas réécrire la
   commande d’origine ni appliquer le prix actuel du catalogue.
2. Calculer la valeur réellement financée après promotion. Un crédit de bon
   utilisé est un financement, pas une réduction du prix du produit.
3. Envoyer un lien sécurisé limité à ce dossier ; stocker seulement l’empreinte
   du jeton. Après un choix valide, verrouiller le dossier et enregistrer l’accord.
4. Choix bon : créer un bon et son mouvement d’émission, puis son e-mail.
5. Choix remboursement : rembourser la part carte sur son paiement d’origine et
   restituer la part réglée par bon selon une règle de répartition explicite.
   Règle provisoirement retenue : répartition proportionnelle au financement initial
   avec arrondi déterministe, à confirmer avec le fromager avant production.
   La politique de validité d’un bon expiré au moment d’une restitution reste
   à préciser ; ne pas rendre au client un crédit inutilisable sans résolution.
6. Ne clôturer le dossier qu’après les opérations nécessaires confirmées.

La somme des quantités manquantes ne dépasse pas les quantités achetées. La
compensation cumulée (bons et remboursements) ne dépasse pas la valeur nette
des produits concernés. Un choix répété ou un double clic ne crée pas de doublon.

Si le client ne répond pas, afficher une action à traiter en gestion ; ne pas
choisir automatiquement un bon à sa place. Délai de réponse et traitement final
restent à définir. Les statuts financiers incertains ne sont jamais présentés
comme des remboursements réussis.

## Circuit des e-mails validé

| Événement                        | Destinataire                                    | Clé logique d’envoi          |
| -------------------------------- | ----------------------------------------------- | ---------------------------- |
| accepted, dont financement à 0 € | Client : confirmation et récapitulatif          | order/{id}/accepted_customer |
| accepted                         | Boutique : nouvelle commande et lien de gestion | order/{id}/accepted_shop     |
| ready                            | Client : disponibilité, adresse et créneau      | order/{id}/ready             |
| Manque communiqué                | Client : lignes, montant et lien de choix       | shortage/{id}/choice         |
| Bon émis après choix             | Client : code, valeur, validité et solde        | shortage/{id}/voucher        |
| Remboursement confirmé           | Client : montant et état confirmé               | refund/{id}/succeeded        |
| cancelled                        | Client : annulation et état financier réel      | order/{id}/cancelled         |

Pas d’e-mail pour simple panier, préparation commencée, paiement abandonné ou
refus affiché sur la page. L’annulation ne doit pas prétendre qu’un remboursement
en attente est terminé. Les remboursements fractionnés peuvent nécessiter un
message regroupé lisible plutôt que plusieurs notifications techniques.

Le statut d’envoi (queued, submitted, delivered, bounced, failed, unknown) est
distinct du statut de commande. Brevo acceptant un message ne prouve pas son
arrivée en boîte principale. Une erreur e-mail n’annule jamais une commande payée.

Une clé unique protège la création d’une tâche. Pour une réponse d’envoi perdue,
utiliser les mécanismes de déduplication du prestataire et le rapprochement ;
ne pas promettre un « exactement une fois » absolu entre systèmes indépendants.

## Traitements intégrés à l’application au lancement

Un traitement léger lit jobs depuis PostgreSQL. Il réserve une tâche avec un
bail, limite la concurrence et reprend les baux expirés après redémarrage.
Nouvelles tentatives espacées, plafond puis alerte boutique. Plusieurs instances
éventuelles ne doivent pas exécuter simultanément la même tâche.

Les e-mails et rapprochements ne reposent pas sur un simple setTimeout en mémoire.
Un futur worker séparé pourra exécuter les mêmes tâches sans changer le métier.

## Migration prévue, après validation de la conception

1. Introduire TypeScript progressivement, sans refonte visuelle.
2. Créer le schéma et les migrations SQL relues, puis tester sur une base isolée.
3. Remplacer le stockage fichiers et la sérialisation en mémoire par des
   transactions, contraintes uniques et verrous PostgreSQL.
4. Adapter la gestion aux états séparés et remplacer la clé partagée par Better Auth.
5. File persistante, Brevo, suivi des envois et dossiers de manque : implémentés pour la démo ; configuration et validation réelle restent nécessaires.
6. Intégrer le paiement choisi, ses notifications et la reprise après incident.
7. Tester la concurrence, les réponses perdues, paiements tardifs, compensations
   et restauration de sauvegarde avant toute commande réelle.

Les données de démonstration ne deviennent pas des commandes réelles. Leur import
éventuel doit être explicite, isolé et marqué comme test. Les durées de conservation
seront définies par catégorie ; la purge actuelle à 90 jours ne sera pas transposée
indistinctement aux mouvements financiers et pièces commerciales.
