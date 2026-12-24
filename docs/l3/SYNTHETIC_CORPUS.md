# L3 — Corpus synthétique isolé

Ce jeu documentaire est entièrement inventé pour tester le nettoyage, le découpage, les métadonnées et les scénarios RAG. Les délais, pièces, lieux et formulaires ne correspondent à aucune procédure administrative réelle.

## Contenu

- `TEST-FR-01` : scénario nominal fictif en français.
- `TEST-ARY-01` : variante fictive en darija, graphie arabe.
- `TEST-FR-02` : contradiction volontaire avec TEST-FR-01 (délai de 10 vs 3 jours fictifs).

## Exécution

Toutes les commandes se lancent **depuis la racine du dépôt**, en mode module (`python -m scripts.l3.<nom>`) :
lancer un script comme un fichier (`python scripts/l3/<nom>.py`) échoue avec `No module named 'scripts'`.

Tests unitaires (bibliothèque standard uniquement, aucun réseau, aucune base) :

```bash
python -m unittest discover -s scripts/l3/tests -t . -v
python -m scripts.l3.prepare_synthetic            # écrit data/synthetic/processed/chunks.jsonl
```

Pipeline complet (PostgreSQL + pgvector démarrés, clés API requises) :

```bash
python -m venv .venv && source .venv/bin/activate   # Git Bash sous Windows : source .venv/Scripts/activate
pip install -r scripts/l3/requirements.txt
npm run setup:env                                   # crée .env ; renseigner ensuite COHERE_API_KEY et GROQ_API_KEY (jamais commités)

# Migration SQL : procédure complète, sauvegarde et vérifications dans infra/sql/README.md
# Import, du plus sûr au plus actif :
python -m scripts.l3.import_synthetic_chunks --check-only    # valide les fichiers, aucune connexion à la base
python -m scripts.l3.import_synthetic_chunks --dry-run       # lit la base, affiche le plan, n'écrit rien
python -m scripts.l3.import_synthetic_chunks                 # idempotent : n'écrit que ce que le plan indique
python -m scripts.l3.import_synthetic_chunks --prune         # explicite : supprime les chunks retirés de la source (max 20 par défaut)
python -m scripts.l3.embed_synthetic_chunks         # appelle l'API Cohere (texte envoyé à un service externe)
python -m scripts.l3.search_synthetic "question" --top-k 3
python -m scripts.l3.evaluate_synthetic
python -m scripts.l3.rag_qwen "question"            # appelle Cohere puis Groq
```

Configuration : `scripts/l3/config.py` lit, par ordre de priorité, l'environnement du processus, le `.env` de la racine puis
l'ancien `infra/.env` (déprécié). La base visée est celle de `POSTGRES_HOST` (défaut `127.0.0.1`), `POSTGRES_PORT` (défaut `5432`),
`POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`. Le modèle d'embeddings (`EMBEDDING_MODEL`, `EMBEDDING_DIMENSION`) et le modèle
Groq (`GROQ_MODEL`) ont des valeurs **par défaut de prototype**, non décidées pour le projet.

Garanties de l'import (`scripts/l3/import_synthetic_chunks.py`) :

- le fichier est **entièrement validé avant toute connexion** : `is_synthetic` vrai, `document_id` présent dans `data/synthetic/manifest.json`,
  `ordinal` entier, `content_hash` égal au SHA-256 du contenu, clé `(document_id, ordinal)` unique, fichier non vide ;
- un plan est calculé en lecture seule (à insérer, à mettre à jour, inchangés, obsolètes, documents orphelins), puis seules les écritures
  nécessaires sont exécutées, **dans une seule transaction** protégée par un verrou : une erreur annule tout ;
- une ligne inchangée n'est jamais réécrite ; un texte modifié perd son embedding (il doit être recalculé) ;
- les chunks obsolètes sont signalés, jamais supprimés sans `--prune` ; les documents absents du fichier ne sont jamais touchés.

Tests : `python -m unittest discover -s scripts/l3/tests -t .` (hors ligne, 65 tests). Les tests PostgreSQL ne tournent que si
`L3_TEST_POSTGRES_HOST/PORT/DB/USER/PASSWORD` sont définies, dans un schéma temporaire `l3_test_*` qui n'atteint jamais vos tables ;
l'extension `vector` doit déjà être installée dans cette base de test.

Sortie isolée : `data/synthetic/processed/chunks.jsonl`.

## Règles

- Ne jamais fusionner cette sortie avec `data/sources/processed/chunks.jsonl`.
- Ne jamais citer une source synthétique comme source administrative officielle.
- `prepare_synthetic` ne génère pas d'embeddings. Les scripts `embed_synthetic_chunks` (Cohere) et `rag_qwen` (Groq) sont **expérimentaux** : ils envoient du texte à des API externes et ne doivent être utilisés qu'avec le corpus fictif.
- Les sources officielles du fichier `data/sources/manifest.json` restent `pending` (ce fichier n'est pas versionné dans le dépôt à ce jour).
- Les scénarios RAG doivent vérifier l'abstention, les citations et les contradictions avant toute démonstration administrative.
