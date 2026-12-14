import argparse
import math
import os
from pathlib import Path

import cohere
import psycopg
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")

MODEL = "embed-multilingual-v3.0"
DIMENSIONS = 1024

co = cohere.ClientV2(
    api_key=os.environ["COHERE_API_KEY"]
)

def embed_question(question: str) -> list[float]:
    response = co.embed(
        model=MODEL,
        texts=[question],
        input_type="search_query",
        embedding_types=["float"],
    )

    vector = response.embeddings.float[0]

    if len(vector) != DIMENSIONS:
        raise ValueError("Invalid embedding dimension")

    if not all(math.isfinite(x) for x in vector):
        raise ValueError("Invalid embedding values")

    return vector


def search(question: str, limit: int = 3):
    if not question.strip():
        raise ValueError("Question cannot be empty")

    vector = embed_question(question)

    vector_literal = (
        "[" + ",".join(map(str, vector)) + "]"
    )

    with psycopg.connect(
        host="127.0.0.1",
        port=5433,
        dbname=os.environ["POSTGRES_DB"],
        user=os.environ["POSTGRES_USER"],
        password=os.environ["POSTGRES_PASSWORD"],
            ) as conn:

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
                (
                    vector_literal,
                    DIMENSIONS,
                    vector_literal,
                    limit,
                ),
            )

            results = cur.fetchall()

    return results


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "question",
        help="Question in French, Arabic or Darija",
    )
    parser.add_argument(
        "--top-k",
        type=int,
        default=3,
    )
    args = parser.parse_args()

    if not 1 <= args.top_k <= 20:
        parser.error("--top-k must be between 1 and 20")

    results = search(args.question, args.top_k)

    print(f"\nQuestion: {args.question}")
    print(f"Results: {len(results)}\n")

    for rank, row in enumerate(results, start=1):
        document_id, language, content, distance = row

        similarity = 1.0 - float(distance)

        print(f"{'=' * 55}")
        print(f"Rank: {rank}")
        print(f"Document: {document_id}")
        print(f"Language: {language}")
        print(f"Cosine similarity: {similarity:.4f}")
        print(f"Content:\n{content}\n")


if __name__ == "__main__":
    main()
