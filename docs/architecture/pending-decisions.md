# Décisions restant à valider

Aucun élément ci-dessous n'est tranché. Le socle ne préjuge d'aucun de ces choix.

## Points ouverts du L2 (§7.4)

| Sujet                                                                   | État                                      | Impact sur le socle                                         |
| ----------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------- |
| 2 à 3 domaines pilotes et liste exacte des pages officielles autorisées | À valider                                 | `data/sources` vide ; aucune URL autorisée codée            |
| Fournisseur LLM, modèle d'embeddings, dimension vectorielle, coût       | À valider                                 | `LLM_*` et `EMBEDDING_*` vides ; aucune colonne `vector(d)` |
| Seuils de pertinence, règles de citation, protocole d'évaluation        | À valider                                 | non implémentés ; `data/evaluations` vide                   |
| Identification de l'administrateur (ingestion)                          | À valider                                 | aucun guard d'authentification                              |
| Objectifs de latence (médiane, p95)                                     | À mesurer sur corpus et jeu de test réels | aucune valeur promise                                       |

## Autres décisions techniques ouvertes (L2 §4)

| Sujet                                                                                      | État                                         |
| ------------------------------------------------------------------------------------------ | -------------------------------------------- |
| Index vectoriel (HNSW ou IVFFlat, exact pour petit corpus) et distance (cosinus envisagée) | selon volumétrie et mesures rappel/latence   |
| ORM / accès aux données                                                                    | non choisi, aucun installé, aucune migration |
| Statut `conflicting_sources`                                                               | évolution ultérieure possible                |
| Conservation ou archivage des anciennes versions de documents                              | à définir                                    |

## Choix faits pendant la mise en place, à confirmer par l'équipe

| Sujet                | Choix du socle                                  | Alternative                                            |
| -------------------- | ----------------------------------------------- | ------------------------------------------------------ |
| Version NestJS       | 12 (ESM, Vitest, oxlint, par défaut du CLI)     | NestJS 11 (CommonJS, Jest, ESLint)                     |
| Image PostgreSQL     | `pgvector/pgvector:0.8.1-pg17`                  | autre version majeure PostgreSQL / pgvector            |
| Limitation de débit  | 60 requêtes/minute/IP, global                   | valeurs à calibrer, limites par endpoint               |
| Swagger              | actif sauf `NODE_ENV=production`                | actif partout, ou protégé                              |
| Protection de `main` | 1 approbation requise, sans checks obligatoires | ruleset plus strict une fois la CI stabilisée          |
| `data/sources`       | versionné (dossier vide)                        | ignoré si le corpus est volumineux ou soumis à licence |

## Incohérence relevée dans le L2

La maquette 4 (§6.2.4) se rattache aux cas d'utilisation « UC4 et UC5 », alors que le dossier ne définit que UC1 à UC4.
