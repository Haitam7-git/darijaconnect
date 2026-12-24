# Migrations SQL du prototype L3

Ces scripts concernent **uniquement la table `synthetic_chunks`** du corpus FICTIF (L3). Ils ne sont **pas** appliqués au
démarrage de Docker (`infra/postgres/init` n'active que l'extension `vector`) et ne touchent aucune autre table.

| Fichier | Rôle | Écrit en base ? |
| --- | --- | --- |
| `preflight_001.sql` | état du rôle, de pgvector et de la table avant migration | non (`BEGIN READ ONLY`) |
| `001_synthetic_chunks.sql` | crée la table, ses contraintes et son index | oui, en une seule transaction |
| `verify_001.sql` | colonnes, contraintes, comptes, dimensions, intégrité | non (`BEGIN READ ONLY`) |

Propriétés de `001` : atomique (`BEGIN`/`COMMIT` dans le fichier), rejouable (`IF NOT EXISTS`). Attention : une table portant déjà ce
nom **n'est pas modifiée** ; une dérive éventuelle (ancienne définition) se détecte avec `verify_001.sql`.
La colonne `embedding` n'a volontairement **aucune dimension** : modèle et dimension restent une décision d'équipe, donc aucun
index vectoriel (HNSW) ne peut être créé pour l'instant.

## Procédure (depuis la racine du dépôt, Git Bash)

Rien ne s'exécute tant que vous ne lancez pas ces commandes vous-même. Ne faites jamais `docker compose down -v`
(cela supprimerait le volume `darijaconnect_pgdata`).

```bash
set -a; source .env; set +a      # charge POSTGRES_* dans ce shell uniquement ; ne jamais les afficher
PSQL="docker compose --env-file .env -f infra/docker-compose.yml exec -T postgres psql -X -v ON_ERROR_STOP=1 -U $POSTGRES_USER -d $POSTGRES_DB"
```

1. **Sauvegarde** (hors du dépôt, le fichier contient les données) :
   ```bash
   mkdir -p ~/backups
   docker compose --env-file .env -f infra/docker-compose.yml exec -T postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > ~/backups/darijaconnect_avant_l3.dump
   ```
2. **Pré-vérification** (lecture seule). Attendu : `can_create_in_current_schema = t`, pgvector installé, `existing_table` vide.
   Si la table existe déjà, comparez avec `verify_001.sql` avant d'aller plus loin.
   ```bash
   $PSQL < infra/sql/preflight_001.sql
   ```
3. **Migration** (une transaction ; en cas d'erreur, rien n'est créé) :
   ```bash
   $PSQL < infra/sql/001_synthetic_chunks.sql
   ```
4. **Vérification** (lecture seule). Attendu : 5 contraintes + clé primaire, `content_hash` `NOT NULL`, bloc d'intégrité à `0 | 0 | 0` :
   ```bash
   $PSQL < infra/sql/verify_001.sql
   ```
5. **Import**, du plus sûr au plus actif. Les paramètres `POSTGRES_*` viennent du `.env` (port 5432 par défaut) :
   ```bash
   python -m scripts.l3.import_synthetic_chunks --check-only   # valide les fichiers, aucune connexion
   python -m scripts.l3.import_synthetic_chunks --dry-run      # lit la base, affiche le plan, n'écrit rien
   python -m scripts.l3.import_synthetic_chunks                # écrit uniquement ce que le plan indique
   $PSQL < infra/sql/verify_001.sql                            # attendu : 6 chunks, 3 documents, 0 embedding
   ```
6. Les embeddings (`python -m scripts.l3.embed_synthetic_chunks`) envoient le texte à un service externe : à ne lancer qu'après
   décision de l'équipe sur le fournisseur et le modèle.

## Retour arrière

La table est isolée et ne contient que du fictif (contrainte `chk_synthetic_only`). Pour la retirer :
sauvegardez d'abord (`pg_dump -t synthetic_chunks`), puis `$PSQL -c "DROP TABLE synthetic_chunks;"`. C'est irréversible sans la sauvegarde.

## Droits requis

Le rôle doit pouvoir créer des objets dans `public`. `CREATE EXTENSION vector` n'a d'effet que si l'extension est absente :
elle est déjà installée (`infra/postgres/init`), mais sans cela un rôle non superutilisateur échoue (la migration est alors annulée entièrement).
