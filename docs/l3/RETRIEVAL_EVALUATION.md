
# DarijaConnect — Évaluation du corpus synthétique

## 1. Objectif

Évaluer le pipeline documentaire de DarijaConnect
à partir d'un corpus pédagogique fictif.

Les documents utilisés ne correspondent à aucune
procédure administrative marocaine réelle.

## 2. Environnement technique

- Langage : Python (prototype L3 ; la cible du projet reste NestJS / TypeScript, décision d'architecture en attente)
- Base de données : PostgreSQL 17
- Extension : pgvector (version à renseigner ; le socle du projet épingle PostgreSQL 17 et pgvector 0.8.1)
- API d'embeddings : Cohere
- Modèle : embed-multilingual-v3.0
- Dimension : 1024
- Recherche : distance cosinus
- Corpus : 3 documents synthétiques
- Langues : français et darija

## 3. Résultats de récupération

| Test | Premier document | Similarité | Résultat |
|---|---|---:|---|
| Documents nécessaires | TEST-FR-01 | 0.6782 | PASS |
| Question en darija | TEST-ARY-01 | 0.5071 | PASS |
| Délai de traitement | TEST-FR-01 | 0.7358 | PASS |
| Passeport hors corpus | TEST-FR-01 | 0.4902 | Non pertinent |

Résultats des contrôles de récupération :
3/3 tests évalués réussis.

Attention aux marges : le cas hors corpus (0.4902) reste à 0.0098 sous le seuil et le cas en darija (0.5071) le dépasse de 0.0071.
Ces écarts sont très faibles, le seuil de 0.50 n'est donc pas validé.

Le scénario hors corpus n'était pas inclus
dans ces trois contrôles.

## 4. Politique de récupération

Un seuil expérimental de similarité cosinus
de 0.50 a été utilisé.

Résultats sur les scores sélectionnés :

- Question en darija : retrieved.
- Question hors corpus : insufficient_sources.

Ce seuil a été choisi à partir des observations
initiales et ne constitue pas un seuil validé
sur un jeu de données indépendant.

## 5. Test de contradiction

Documents :
- TEST-FR-01 : délai fictif de 3 jours.
- TEST-FR-02 : délai fictif de 10 jours.

Question :
Quel est le délai de traitement de l'attestation
à Testville ?

Résultat :
- Statut : review_required.
- Documents contradictoires retrouvés.
- Règle de contradiction reconnue.

La contradiction est identifiée à l'aide
d'une règle prédéfinie dans conflicts.json.

Il ne s'agit pas d'une détection automatique
des contradictions par un modèle de langage.

## 6. Tests unitaires

Résultat :
15 tests unitaires hors réseau : `python -m unittest discover -s scripts/l3/tests -t .` (26 avec les tests de configuration et d'import ajoutés lors de l'audit du 2026-12-19).
Les scripts qui appellent Cohere, Groq ou PostgreSQL (`test_cohere.py`, `test_conflict_search.py`, `test_qwen_rag.py`) ne sont pas des tests automatisés et ne sont pas exécutés par la CI GitHub, qui ne couvre que Node.

Les tests couvrent :
- Nettoyage documentaire.
- Découpage en passages.
- Isolation du corpus synthétique.
- Politique de récupération.
- Gestion des seuils.
- Détection de conflits prédéfinis.

## 7. Limites

- Corpus de seulement trois documents.
- Nombre limité de questions d'évaluation.
- Seuil de similarité non calibré.
- Absence de validation sur corpus officiel.
- Détection de contradiction basée sur des règles.
- Le prototype RAG (`scripts/l3/rag_qwen.py`, Qwen via Groq, modèle *preview*) est expérimental : un filtre par mot-clé ne laisse passer que les questions contenant « Testville » (le test « hors corpus » est donc écarté avant toute recherche) et les citations de la réponse ne sont pas vérifiées par rapport aux passages fournis.
- Les métriques sont calculées après application du seuil et `Precision@k` est divisée par `k` : avec un seul document pertinent et `k = 3`, la précision maximale est 0.333.
- La recherche ne renvoie ni titre, ni URL, ni identifiant de passage : les citations exigées par le L2 (§5.3) ne peuvent pas encore être construites.
- La colonne `embedding` n'a pas de dimension fixée : aucun index vectoriel (HNSW) ne peut être créé tant que la dimension n'est pas décidée.
- Aucune mesure représentative des performances
  en production.

## 8. Conclusion

Le pipeline de préparation, d'indexation vectorielle
et de recherche multilingue fonctionne sur le
corpus synthétique.

Les tests confirment le fonctionnement technique
de la récupération documentaire et de la règle
de contradiction prédéfinie.

Des évaluations supplémentaires seront nécessaires
avant toute utilisation de documents administratifs
réels ou génération de réponses destinées aux citoyens.
