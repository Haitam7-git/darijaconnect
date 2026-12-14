# L3 — Corpus synthétique isolé

Ce jeu documentaire est entièrement inventé pour tester le nettoyage, le découpage, les métadonnées et les scénarios RAG. Les délais, pièces, lieux et formulaires ne correspondent à aucune procédure administrative réelle.

## Contenu

- `TEST-FR-01` : scénario nominal fictif en français.
- `TEST-ARY-01` : variante fictive en darija, graphie arabe.
- `TEST-FR-02` : contradiction volontaire avec TEST-FR-01 (délai de 10 vs 3 jours fictifs).

## Exécution

```bash
python3 scripts/prepare_synthetic.py
python3 -m unittest discover -s tests -v
```

Sortie isolée : `data/synthetic/processed/chunks.jsonl`.

## Règles

- Ne jamais fusionner cette sortie avec `data/sources/processed/chunks.jsonl`.
- Ne jamais citer une source synthétique comme source administrative officielle.
- Ce pipeline **n'effectue pas** la génération d'embeddings et ne teste pas encore un LLM.
- Les sources officielles du fichier `data/sources/manifest.json` restent `pending`.
- Les scénarios RAG doivent vérifier l'abstention, les citations et les contradictions avant toute démonstration administrative.
