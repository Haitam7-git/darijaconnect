# Contrats API — DarijaConnect

> Statut : contrat L2 partiellement implémenté. Les routes Health, Sources et Chat sont implémentées ; l'ingestion administrative reste à construire.

## Règles transversales

- Préfixe global : `/api/v1`.
- Format : JSON UTF-8.
- Validation stricte : les propriétés inconnues sont rejetées.
- Format d'erreur : `{ requestId, code, message }`.
- OpenAPI : `/api/v1/docs` et `/api/v1/docs-json` hors production.
- Identifiants de sources : UUID.

## Endpoints

| Méthode | Endpoint               | Description                                   | État         |
| ------- | ---------------------- | --------------------------------------------- | ------------ |
| POST    | `/chat/query` | Question et réponse sourcée via RAG ; abstention sans source pertinente | Implémenté (RAG conditionnel) |
| GET     | `/sources`             | Liste paginée des sources publiques           | Implémenté   |
| GET     | `/sources/:id`         | Métadonnées d'une source publique             | Implémenté   |
| GET     | `/health`              | Liveness applicative                          | Implémenté   |
| POST    | `/admin/ingestion`     | Déclenchement d'une ingestion autorisée       | À construire |
| GET     | `/admin/ingestion/:id` | État d'une ingestion                          | À construire |

## GET /sources

Paramètres de requête :

| Paramètre | Type   | Défaut | Contraintes           |
| --------- | ------ | -----: | --------------------- |
| `limit`   | entier |     20 | 1 à 100               |
| `offset`  | entier |      0 | Supérieur ou égal à 0 |

Seuls les documents satisfaisant simultanément ces conditions sont retournés :

- `status = 'approved'`
- `reuse_authorized = true`

Réponse :

```json
{
  "items": [],
  "pagination": {
    "limit": 20,
    "offset": 0,
    "total": 0
  }
}
```

Chaque élément de `items` expose `id`, `title`, `url`, `organization`, `language`, `version`, `collectedAt` et `publishedAt`.

## GET /sources/:id

Retourne les métadonnées d'une source approuvée et autorisée.

- UUID invalide : `400 BAD_REQUEST`.
- Source inexistante ou non publiable : `404 SOURCE_NOT_FOUND`.
- Le contenu des chunks et les données internes ne sont pas exposés.

## Publication et autorisation

Les routes publiques Sources sont en lecture seule. Elles ne permettent ni de créer une source ni de modifier son statut.

Une source nouvellement enregistrée doit avoir le statut `pending_review`. L'approbation impose une autorisation de réutilisation documentée par `reuse_authorized_at` et `reuse_authorization_reference`.

L'interface d'administration, l'authentification et le processus d'approbation restent à implémenter. La présence d'une page administrative accessible publiquement ne constitue pas, à elle seule, une autorisation de réutilisation.

## POST /chat/query

**Comportement fonctionnel :** lorsque les fournisseurs d'embeddings et de LLM sont configurés, l'endpoint utilise le pipeline RAG et retourne des citations issues des passages récupérés. Sans configuration complète, il retourne status=insufficient_sources et sources=[]. En l'absence de sources pertinentes, il s'abstient. Les erreurs des fournisseurs configurés sont propagées. sessionId est accepté mais n'est pas persisté.

Entrée :

- `question` : obligatoire, non vide après trim, maximum 2 000 caractères Unicode.
- `sessionId` : optionnel, opaque et non nominatif.

Réponse : `requestId`, `status`, `language`, `answer` et `sources[]`.

Statuts : `answered`, `clarification_needed`, `insufficient_sources`.

## Ingestion administrative — prévue

`POST /admin/ingestion` devra être protégé par une authentification administrative et accepter uniquement des sources approuvées.

Réponse : `202 Accepted`, `ingestionId` et `status = queued`.

`GET /admin/ingestion/:id` devra également être protégé.

## Codes HTTP

- `200` : lecture réussie.
- `202` : ingestion acceptée.
- `400` : entrée invalide.
- `401` / `403` : authentification ou autorisation administrative.
- `404` : ressource absente ou non publique.
- `413` : corps trop volumineux.
- `429` : limite de débit dépassée.
- `502` / `503` : dépendance externe indisponible.
- `500` : erreur interne sans détail technique exposé.
