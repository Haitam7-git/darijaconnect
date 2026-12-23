# Contrats API (référence L2 §5)

> Statut : **conception préliminaire à valider**. Seul `GET /api/v1/health` existe dans le code. Les autres endpoints sont décrits ici pour mémoire et ne sont pas implémentés.

Règles transversales : base `/api/v1`, JSON UTF-8, validation stricte des DTO, HTTPS hors local, erreurs `{ requestId, code, message }`, documentation OpenAPI.

| Méthode | Endpoint               | Rôle                                                                                      | État         |
| ------- | ---------------------- | ----------------------------------------------------------------------------------------- | ------------ |
| POST    | `/chat/query`          | Question, clarification ou réponse sourcée ; limite de débit                              | en place |
| GET     | `/sources`             | Lister les sources sélectionnées (pagination)                                             | à faire      |
| GET     | `/sources/:id`         | Métadonnées d'une source et URL officielle                                                | à faire      |
| GET     | `/health`              | Santé applicative (sans secrets)                                                          | **en place** |
| POST    | `/admin/ingestion`     | Lancer l'ingestion d'une URL approuvée (auth admin, 202 + `ingestionId`, `status=queued`) | à faire      |
| GET     | `/admin/ingestion/:id` | État d'un traitement (auth admin)                                                         | à faire      |

`POST /chat/query` : `question` (requis, non vide après trim, 2 000 caractères Unicode max), `sessionId` (optionnel, opaque, non nominatif). Réponse : `requestId`, `status` ∈ {`answered`, `clarification_needed`, `insufficient_sources`}, `language`, `answer`, `sources[]` (`documentId`, `passageId`, `title`, `url`).

<!-- DARijaConnect: chat endpoint implementation note -->
**État fonctionnel actuel de `POST /chat/query` :** le contrat HTTP et la validation sont implémentés. Tant que le pipeline RAG n’est pas connecté à des documents officiels vérifiés, l’endpoint retourne `status=insufficient_sources` et `sources=[]` ; il ne fabrique pas de réponse administrative ni de citation. La détection de langue actuelle est heuristique (`fr`, `ar`, `darija`, `mixed`, `unknown`) et sera remplacée/renforcée avec la couche NLP/RAG. `sessionId` est accepté mais n’est pas encore persisté.
Codes HTTP : 200 (y compris clarification et absence de sources), 400, 401/403 (admin), 404, 413, 429, 502/503.
Évolution possible : statut `conflicting_sources` (L2 §7.3.7), qui impliquerait contrat API, backend et frontend.
