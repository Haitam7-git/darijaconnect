"""Semantic search over ``synthetic_chunks`` (cosine distance, synthetic data only).

Run from anywhere:  python -m scripts.l3.search_synthetic "question" [--top-k 3]
"""

import argparse
import math
from functools import lru_cache

from scripts.l3 import config


@lru_cache(maxsize=1)
def _client():
    """Created on first use, so that importing this module never requires an API key."""
    return config.cohere_client()


def embed_question(question: str) -> list[float]:
    settings = config.embedding_config()

    response = _client().embed(
        model=settings.model,
        texts=[question],
        input_type="search_query",
        embedding_types=["float"],
    )

    vector = response.embeddings.float[0]

    if len(vector) != settings.dimension:
        raise ValueError(
            f"Invalid embedding dimension: got {len(vector)}, expected {settings.dimension}"
        )

    if not all(math.isfinite(x) for x in vector):
        raise ValueError("Invalid embedding values")

    return vector


def search(question: str, limit: int = 3):
    """Return rows ``(document_id, language, content, cosine_distance)`` ordered by distance."""
    if not question.strip():
        raise ValueError("Question cannot be empty")

    vector = embed_question(question)

    vector_literal = "[" + ",".join(map(str, vector)) + "]"
    dimension = config.embedding_config().dimension

    with config.connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    document_id,
                    language,
                    content,
                    embedding <=> %s::vector AS distance
                FROM synthetic_chunks
                WHERE embedding IS NOT NULL
                  AND is_synthetic = TRUE
                  AND vector_dims(embedding) = %s
                ORDER BY embedding <=> %s::vector
                LIMIT %s
                """,
                (vector_literal, dimension, vector_literal, limit),
            )

            return cur.fetchall()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("question", help="Question in French, Arabic or Darija")
    parser.add_argument("--top-k", type=int, default=3)
    args = parser.parse_args()

    if not 1 <= args.top_k <= 20:
        parser.error("--top-k must be between 1 and 20")

    results = search(args.question, args.top_k)

    print(f"\nQuestion: {args.question}")
    print(f"Results: {len(results)}\n")

    for rank, (document_id, language, content, distance) in enumerate(results, start=1):
        print("=" * 55)
        print(f"Rank: {rank}")
        print(f"Document: {document_id}")
        print(f"Language: {language}")
        print(f"Cosine similarity: {1.0 - float(distance):.4f}")
        print(f"Content:\n{content}\n")


if __name__ == "__main__":
    main()
