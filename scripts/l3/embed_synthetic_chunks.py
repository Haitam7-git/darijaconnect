
import os
import math

import cohere
import psycopg
from dotenv import load_dotenv

load_dotenv("infra/.env")

MODEL = "embed-multilingual-v3.0"
DIMENSIONS = 1024

co = cohere.ClientV2(
    api_key=os.environ["COHERE_API_KEY"]
)


def generate_embedding(text: str) -> list[float]:
    response = co.embed(
        model=MODEL,
        texts=[text],
        input_type="search_document",
        embedding_types=["float"],
    )

    vector = response.embeddings.float[0]

    if len(vector) != DIMENSIONS:
        raise ValueError("Unexpected embedding dimensions")

    if not all(math.isfinite(v) for v in vector):
        raise ValueError("Invalid embedding values")

    return vector


def main():
    with psycopg.connect(
        host="127.0.0.1",
        port=5433,
        dbname="darijaconnect",
        user="darijaconnect",
        password=os.environ["POSTGRES_PASSWORD"],
    ) as conn:

        with conn.cursor() as cur:
            cur.execute("""
                SELECT id, document_id, content
                FROM synthetic_chunks
                WHERE embedding IS NULL
                  AND is_synthetic = TRUE
                ORDER BY id
            """)

            chunks = cur.fetchall()

            print(f"Chunks to embed: {len(chunks)}")

            for chunk_id, document_id, content in chunks:
                vector = generate_embedding(content)

                vector_literal = (
                    "[" + ",".join(map(str, vector)) + "]"
                )

                cur.execute("""
                    UPDATE synthetic_chunks
                    SET embedding = %s::vector
                    WHERE id = %s
                      AND embedding IS NULL
                      AND is_synthetic = TRUE
                """, (vector_literal, chunk_id))

                conn.commit()

                print(
                    f"Embedded: {document_id} "
                    f"({len(vector)} dimensions)"
                )

    print("All synthetic embeddings saved successfully.")


if __name__ == "__main__":
    main()
