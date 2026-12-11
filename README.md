# DarijaConnect

Assistant conversationnel multilingue intelligent pour les services publics marocains (RAG).

> Statut : **socle de développement uniquement** (workspace, CI, base de données, squelettes). Aucune fonctionnalité métier n'est encore implémentée.

Équipe : Bilal ELAKRY · Haitam KHOUNA

## 1. Architecture générale

Monorepo npm Workspaces. Le backend est un **monolithe modulaire NestJS** (aucun microservice, aucun Python pour le MVP).

```text
Angular (apps/web)  --HTTP /api/v1-->  NestJS (apps/api)  --SQL-->  PostgreSQL + pgvector (Docker)
                                            |
                                            +--> LLM + embeddings (fournisseur à valider)
```

Détails : [`docs/architecture/architecture-overview.md`](docs/architecture/architecture-overview.md).
Référence : livrable L2 (conception préliminaire). Contrats API prévus : [`docs/api/api-contract.md`](docs/api/api-contract.md).
Décisions encore ouvertes : [`docs/architecture/pending-decisions.md`](docs/architecture/pending-decisions.md).

```text
darijaconnect/
├── apps/web/            Angular (standalone, router, HttpClient, ESLint, environnements)
├── apps/api/            NestJS (config validée, DTO validation, filtre d'erreurs, request ID, Swagger, /health)
├── packages/shared/     Futurs contrats partagés (vide pour l'instant)
├── data/{sources,evaluations}/
├── docs/{cadrage,architecture,uml,maquettes,api,setup}/
├── infra/               docker-compose.yml, init SQL pgvector, scripts de vérification
└── .github/             CI (GitHub Actions) + template de Pull Request
```

## 2. Stack technique

| Couche          | Technologie                                                                         |
| --------------- | ----------------------------------------------------------------------------------- |
| Frontend        | Angular 22 + TypeScript                                                             |
| Backend         | NestJS 12 + TypeScript (ESM)                                                        |
| Base de données | PostgreSQL 17 + pgvector 0.8.1 (image Docker épinglée)                              |
| IA              | LLM + embeddings (fournisseur/modèle à valider) ; LangChain.js ou TypeScript direct |
| Tests           | Vitest (api et web), Supertest (e2e api)                                            |
| Lint / format   | ESLint (web), oxlint (api), Prettier                                                |
| Infra           | Docker Compose, GitHub Actions                                                      |

## 3. Prérequis

- Node.js **22** (voir `.nvmrc`), npm ≥ 10
- Git
- Docker Desktop (Compose v2)
- GitHub CLI `gh` (pour les opérations GitHub uniquement)
- Windows : utiliser **Git Bash**

## 4. Installation

```bash
git clone https://github.com/<owner>/darijaconnect.git
cd darijaconnect
npm install          # installation centralisée, un seul package-lock.json à la racine
npm run setup:env    # crée .env avec un mot de passe local aléatoire (ne remplace jamais un .env existant)
```

## 5. Variables d'environnement

`npm run setup:env` crée `.env` depuis `.env.example`. Fichier unique à la racine (lu par Docker Compose **et** par l'API). Seul `.env.example` est versionné.
Les variables `LLM_*` et `EMBEDDING_*` restent vides : ce sont des décisions d'équipe en attente.

## 6. Démarrer PostgreSQL (Docker)

```bash
docker compose --env-file .env -f infra/docker-compose.yml up -d
```

Raccourcis : `npm run db:up`, `db:down`, `db:ps`, `db:logs`.
Vérification (démarrage, disponibilité, pgvector, persistance) :

```bash
bash infra/scripts/verify-db.sh             # démarrage + pg_isready + pgvector
bash infra/scripts/verify-db.sh --persist   # + redémarrage et contrôle de persistance
```

## 7. Démarrer l'API (NestJS)

```bash
npm run dev:api
```

- Health : <http://localhost:3000/api/v1/health>
- Swagger : <http://localhost:3000/api/v1/docs> (désactivé si `NODE_ENV=production`)

## 8. Démarrer le frontend (Angular)

```bash
npm run dev:web      # http://localhost:4200
```

## 9. Tests, lint, build

```bash
npm run lint
npm test             # unitaires api + web
npm run test:e2e     # e2e api (sans base de données)
npm run build
npm run format:check
```

## 10. Organisation GitHub

- `main` : version stable, protégée (modifications via Pull Request issue de `develop`).
- `develop` : branche d'intégration.
- `feature/bilal-angular-*` : fonctionnalités frontend (Bilal) ; `feature/haitam-nestjs-*` : backend ; `feature/haitam-rag-*` : IA/RAG (Haitam) — stratégie Git du livrable L1 §4.7.
- `fix/*`, `docs/*` : corrections et documentation.
- CI (`.github/workflows/ci.yml`) sur PR et push vers `main`/`develop` : install, lint, tests, builds Angular et NestJS.

## 11. Workflow de collaboration

1. `git switch develop && git pull`
2. `git switch -c feature/<prefixe>-<sujet> develop` (ex. `feature/haitam-nestjs-endpoints`) : chacun travaille sur sa propre branche, liée à ses tâches.
3. Commits atomiques, `npm run lint && npm test && npm run build` avant de pousser.
4. Pull Request vers `develop` (template fourni), relue par l'autre développeur.
5. Mise en production stable : Pull Request `develop` → `main`.

Mise en route détaillée : [`docs/setup/development-environment.md`](docs/setup/development-environment.md).
