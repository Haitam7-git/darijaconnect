# Vue d'ensemble de l'architecture DarijaConnect

Références : livrables L1 et L2. Le L2, plus récent, prévaut en cas d'écart.

## 1. Principes

DarijaConnect utilise :

- Angular pour la présentation.
- NestJS comme backend modulaire.
- PostgreSQL pour le stockage relationnel.
- pgvector pour la future recherche vectorielle.
- Node.js comme environnement d'exécution.
- Docker pour l'infrastructure locale.
- GitHub Actions pour l'intégration continue.

Le MVP repose sur un monolithe modulaire. Aucun microservice ni runtime Python n'est requis pour le parcours principal.

## 2. Organisation du backend

| Module        | Responsabilité                                       | État                         |
| ------------- | ---------------------------------------------------- | ---------------------------- |
| Config        | Chargement et validation du `.env`                   | Implémenté                   |
| Database      | Pool PostgreSQL, requêtes et transactions            | Implémenté                   |
| Health        | Liveness applicative                                 | Implémenté                   |
| Documents     | Accès aux documents et lecture des sources publiques | Première tranche implémentée |
| Sources/Admin | Gestion et approbation des sources                   | À construire                 |
| Ingestion     | Extraction et indexation documentaire                | À construire                 |
| RAG           | Recherche et sélection de passages                   | À construire                 |
| Chat          | Orchestration conversationnelle et génération        | À construire                 |

### DatabaseModule

Le module expose un `DatabaseService` partagé :

- pool PostgreSQL ;
- requêtes paramétrées ;
- transactions avec `BEGIN`, `COMMIT` et `ROLLBACK` ;
- fermeture du pool à l'arrêt de l'application.

Une connexion est détruite lorsqu'un rollback échoue.

### DocumentsModule

La première tranche comprend `DocumentsController`, `DocumentsService`, `DocumentsRepository` et les DTO associés.

Routes implémentées :

- `GET /api/v1/sources`
- `GET /api/v1/sources/:id`

Les requêtes SQL filtrent les documents sur `status = 'approved'` et `reuse_authorized = true`.

Ces routes sont en lecture seule. La création et l'approbation administrative ne sont pas encore exposées.

## 3. Fondations HTTP

- Préfixe global `/api/v1`.
- `ValidationPipe` strict : `whitelist`, `forbidNonWhitelisted`, `transform`.
- Contrat d'erreur `{ requestId, code, message }`.
- Filtre global d'exceptions ; détails techniques des erreurs 5xx non exposés.
- Limitation de débit globale, provisoirement 60 requêtes/minute/IP.
- Identifiant de corrélation `x-request-id`.
- CORS restreint à `FRONTEND_URL`.
- `x-powered-by` désactivé.
- Swagger sur `/api/v1/docs` hors production.

`GET /health` est un endpoint de liveness ; il ne confirme pas à lui seul la disponibilité de PostgreSQL.

## 4. Modèle PostgreSQL

Infrastructure locale : PostgreSQL 17 et pgvector 0.8.1.

La migration `001_create_document_storage` est appliquée dans la base de développement et enregistrée dans `public.darijaconnect_migrations`.

### source_document

Métadonnées des documents : titre, URL, organisation, langue, version, statut, dates de collecte/publication et informations d'autorisation de réutilisation.

Statuts autorisés : `pending_review`, `approved`, `rejected` et `archived`.

L'approbation impose une autorisation enregistrée via `reuse_authorized_at` et `reuse_authorization_reference`. Un trigger actualise `updated_at`.

### document_chunk

Passages découpés, langue, ordre, contenu, hash et référence au document source.

Une contrainte garantit l'unicité de `(document_id, ordinal)`. Des triggers refusent l'insertion ou le changement de document si la source n'est pas approuvée et autorisée.

La colonne vectorielle n'est pas encore créée. Le fournisseur, le modèle et la dimension doivent être décidés avant son ajout.

### ingestion_run

Historique des traitements : document associé, dates, statut, code d'erreur et nombre de chunks extraits.

Statuts : `running`, `succeeded`, `failed` et `cancelled`.

### Tables non encore créées

- `evaluation_case`
- `evaluation_result`

Aucune table persistante de conversation n'est prévue pour le MVP ; l'historique reste dans la session du navigateur.

## 5. Corpus L3 expérimental

`synthetic_chunks` est une table expérimentale distincte. Elle n'est ni fusionnée avec `document_chunk`, ni utilisée comme corpus administratif officiel.

La migration 001 ne la modifie pas. Les données synthétiques ne doivent pas être présentées comme des informations administratives vérifiées.

## 6. Architecture cible du RAG

Parcours attendu :

1. Réception et validation de la question.
2. Détection de la langue.
3. Transformation de la question en embedding.
4. Recherche documentaire.
5. Sélection des passages pertinents.
6. Génération de la réponse.
7. Validation des références et citations.
8. Retour de la réponse à Angular.

La recherche devra exclure les documents non approuvés ou dont l'autorisation a été révoquée.

Les passages récupérés sont des données non fiables, pas des instructions à suivre par le modèle.

## 7. Sécurité et ingestion

Avant toute ingestion réelle :

- confirmer l'autorisation de réutilisation ;
- définir l'authentification administrative ;
- appliquer une allowlist d'URLs ;
- contrôler redirections, types MIME et tailles ;
- prévenir les risques SSRF ;
- extraire et nettoyer les documents ;
- produire des chunks avec des identifiants et hashes stables ;
- choisir le fournisseur d'embeddings et sa dimension ;
- protéger les clés API côté serveur.

La révocation d'une autorisation ne supprime pas automatiquement les chunks existants. Les futurs parcours RAG devront vérifier le statut actuel des documents.

## 8. Tests et CI

Le workflow GitHub Actions est configuré pour :

1. installer les dépendances par `npm ci` ;
2. démarrer PostgreSQL avec pgvector 0.8.1 ;
3. activer et vérifier l'extension vector ;
4. appliquer les migrations ;
5. vérifier le schéma ;
6. exécuter lint et tests unitaires ;
7. exécuter les tests E2E API avec PostgreSQL ;
8. construire NestJS et Angular.

Les tests E2E Documents utilisent des données temporaires identifiées de manière unique et les suppriment après exécution.

La CI doit encore être validée sur une exécution distante GitHub Actions.
