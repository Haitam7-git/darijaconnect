# Contrats API (référence L2 §5)

> Statut : **conception préliminaire à valider**. Seul `GET /api/v1/health` existe dans le code. Les autres endpoints sont décrits ici pour mémoire et ne sont pas implémentés.

Règles transversales : base `/api/v1`, JSON UTF-8, validation stricte des DTO, HTTPS hors local, erreurs `{ requestId, code, message }`, documentation OpenAPI.

| Méthode | Endpoint               | Rôle                                                                                      | État         |
| ------- | ---------------------- | ----------------------------------------------------------------------------------------- | ------------ |
| POST    | `/chat/query`          | Question, clarification ou réponse sourcée ; limite de débit                              | à faire      |
| GET     | `/sources`             | Lister les sources sélectionnées (pagination)                                             | à faire      |
| GET     | `/sources/:id`         | Métadonnées d'une source et URL officielle                                                | à faire      |
| GET     | `/health`              | Santé applicative (sans secrets)                                                          | **en place** |
| POST    | `/admin/ingestion`     | Lancer l'ingestion d'une URL approuvée (auth admin, 202 + `ingestionId`, `status=queued`) | à faire      |
| GET     | `/admin/ingestion/:id` | État d'un traitement (auth admin)                                                         | à faire      |

`POST /chat/query` : `question` (requis, non vide après trim, 2 000 caractères Unicode max), `sessionId` (optionnel, opaque, non nominatif). Réponse : `requestId`, `status` ∈ {`answered`, `clarification_needed`, `insufficient_sources`}, `language`, `answer`, `sources[]` (`documentId`, `passageId`, `title`, `url`).

Codes HTTP : 200 (y compris clarification et absence de sources), 400, 401/403 (admin), 404, 413, 429, 502/503.
Évolution possible : statut `conflicting_sources` (L2 §7.3.7), qui impliquerait contrat API, backend et frontend.
