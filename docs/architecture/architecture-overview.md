# Vue d'ensemble de l'architecture

Sources de référence : livrable **L1** (cadrage, répartition des rôles, stratégie Git) et livrable **L2 – Dossier de conception des SI** (statut « conception préliminaire à valider », année 2026-2027, encadrante Pr. Bourahouat Ghizlane). Ce document résume ce qui concerne le socle ; en cas d'écart, le L2 (plus récent) prévaut sur le L1 pour la conception (ex. contrat d'erreur, `GET /admin/ingestion/:id`).

## Principes (L2 §3.1)

- Monolithe modulaire **NestJS** (pas de microservices pour le MVP, aucune exception Python), modules séparés pour une extraction future éventuelle.
- Couches : Présentation (Angular) → Application (NestJS : DTO, validation, limitation de débit, erreurs, OpenAPI) → Domaine (Chat/RAG) → Infrastructure (PostgreSQL/pgvector, clients LLM côté serveur uniquement) ; l'ingestion est un service protégé, indépendant du parcours utilisateur.
- Monorepo npm Workspaces, un seul lockfile.

## Correspondance L2 → dépôt

| L2                                                                   | Dépôt                                                                             |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `apps/web` (`core/`, `features/chat`, `features/sources`, `shared/`) | dossiers créés vides dans `apps/web/src/app/`                                     |
| `apps/api` (`chat`, `rag`, `documents`, `ingestion`, `common`)       | dossiers créés ; `sources/` et `config/` ajoutés ; modules métier non implémentés |
| `packages/shared` (contrats, optionnel)                              | package vide                                                                      |
| `data/evaluations` (questions anonymisées)                           | dossier vide ; `data/sources` ajouté pour le corpus                               |
| `infra/docker-compose.yml`, `.env.example`                           | en place                                                                          |

## Fondations de l'API en place

- Préfixe `/api/v1`, `ValidationPipe` global strict (whitelist, forbidNonWhitelisted, transform), JSON UTF-8.
- Contrat d'erreur L2 §5.5 : `{ requestId, code, message }` ; codes dérivés du statut HTTP (`NOT_FOUND`, `TOO_MANY_REQUESTS`...), codes métier possibles (`INVALID_QUESTION`) ; aucun détail interne sur les 5xx.
- Limitation de débit globale (429), provisoire : 60 requêtes/minute/IP, à calibrer. `/health` exclu.
- Identifiant de corrélation `x-request-id` (repris s'il est valide, sinon généré) ; journalisation limitée aux erreurs 5xx, sans texte de conversation.
- CORS restreint à `FRONTEND_URL` ; `x-powered-by` désactivé.
- OpenAPI/Swagger sur `/api/v1/docs` hors production.
- `GET /api/v1/health` : liveness sans secret (pas encore de contrôle de la base).
- Secrets uniquement côté serveur (`.env`, jamais dans Angular).

## Contrats du L2 non implémentés (référence : `docs/api/api-contract.md`)

`POST /chat/query`, `GET /sources`, `GET /sources/:id`, `POST /admin/ingestion`, `GET /admin/ingestion/:id`.

## Modèle de données du L2 (non créé)

`source_document`, `document_chunk` (avec `embedding vector(d)`), `ingestion_run`, `evaluation_case`, `evaluation_result`. **Aucune table n'est créée** : la dimension `d` dépend du modèle d'embeddings, non choisi (l'exemple 1536 du L2 est illustratif). Pas de table de conversations persistante au MVP : historique en mémoire de session du navigateur.

## Base de données du socle

PostgreSQL 17 + pgvector 0.8.1 (image Docker épinglée), extension `vector` activée par `infra/postgres/init/001-enable-pgvector.sql`, port publié sur `127.0.0.1`. Aucun ORM ni driver installé.

## Sécurité et confidentialité (L2 §1.3, §3.4)

| Exigence L2                                                   | État du socle                                                                                  |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Clés API côté serveur uniquement                              | `.env` ignoré par Git, `.env.example` sans valeur réelle                                       |
| Journalisation minimale (latence, statut, correlation ID)     | request ID en place ; pas de texte de conversation journalisé                                  |
| Quotas, timeouts, limites de taille                           | limitation de débit en place ; limite de corps par défaut d'Express (413) ; timeouts à définir |
| Validation des entrées                                        | `ValidationPipe` global                                                                        |
| Endpoints d'ingestion protégés (auth admin)                   | **non implémenté** : décision d'authentification en attente                                    |
| Contrôle des URLs, redirections, taille et type à l'ingestion | non implémenté (module d'ingestion)                                                            |
| Passages récupérés traités comme données non fiables          | à respecter dans le module RAG                                                                 |
| Accessibilité RTL/LTR, clavier                                | à implémenter côté Angular                                                                     |
