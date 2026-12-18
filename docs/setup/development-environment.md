# Environnement de développement

Commandes exactes pour un nouveau développeur (Windows : Git Bash).

## 1. Outils

```bash
node -v      # >= 22.22.3 (ou >= 24.15, >= 26) : exigence d'Angular 22
npm -v       # >= 10
git --version
docker --version && docker compose version
gh --version && gh auth status
```

## 2. Cloner et installer

```bash
git clone https://github.com/<owner>/darijaconnect.git
cd darijaconnect
git switch develop
npm install
npm run setup:env
```

`setup:env` crée `.env` avec un mot de passe local aléatoire dans `POSTGRES_PASSWORD` et `DATABASE_URL` ; un `.env` existant n'est jamais modifié.
Manuellement : `cp .env.example .env` puis remplacer `CHANGE_ME` aux deux endroits. Ne jamais committer `.env`.

## 3. Base de données

```bash
docker compose --env-file .env -f infra/docker-compose.yml up -d
bash infra/scripts/verify-db.sh --persist
```

Vérifications manuelles équivalentes :

```bash
docker compose --env-file .env -f infra/docker-compose.yml ps
docker compose --env-file .env -f infra/docker-compose.yml exec postgres pg_isready -U darija_user -d darijaconnect
docker compose --env-file .env -f infra/docker-compose.yml exec postgres psql -U darija_user -d darijaconnect -c "SELECT extname, extversion FROM pg_extension WHERE extname = 'vector';"
```

Remarques :

- Le script `infra/postgres/init/001-enable-pgvector.sql` ne s'exécute qu'au **premier** démarrage (volume vide). Sur un volume existant : `CREATE EXTENSION IF NOT EXISTS vector;` via `psql`.
- Le port est publié sur `127.0.0.1` uniquement.
- Réinitialiser la base (**supprime les données locales**) : `docker compose --env-file .env -f infra/docker-compose.yml down -v`.

## 4. Lancer les applications (deux terminaux)

```bash
npm run dev:api   # http://localhost:3000/api/v1/health  et  /api/v1/docs
npm run dev:web   # http://localhost:4200
```

## 4 bis. Contrôle automatique

```bash
npm run check -- --start-db --persist
```

**`--persist` redémarre le conteneur PostgreSQL local** (et crée puis supprime une table temporaire) : base de développement locale et isolée uniquement.

Vérifie les outils, `.env`, Git, PostgreSQL + pgvector (avec persistance) et le fonctionnement initial de l'API. `npm run check:full` ajoute lint, tests et builds. Détails dans le README.

## 5. Contrôles avant Pull Request

```bash
npm run check:full -- --skip-db   # ou : npm run lint && npm test && npm run test:e2e && npm run build
```

## 6. Dépannage

- `POSTGRES_PASSWORD` manquant : Compose refuse de démarrer, vérifier `.env` et l'option `--env-file .env` depuis la racine.
- Port 5432 déjà pris : changer `POSTGRES_PORT` dans `.env`.
- Fins de ligne sous Windows : `.gitattributes` force LF, ne pas désactiver `core.autocrlf` sans raison.
- `Invalid environment configuration` au démarrage de l'API : une variable de `.env` est invalide (le message la nomme).
