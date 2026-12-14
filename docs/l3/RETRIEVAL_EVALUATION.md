
# DarijaConnect — Évaluation du corpus synthétique

## 1. Objectif

Évaluer le pipeline documentaire de DarijaConnect
à partir d'un corpus pédagogique fictif.

Les documents utilisés ne correspondent à aucune
procédure administrative marocaine réelle.

## 2. Environnement technique

- Langage : Python
- Base de données : PostgreSQL 17
- Extension : pgvector 1.0.0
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
13 tests exécutés, 13 réussis.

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
- Aucun LLM de génération intégré à ce stade.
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
