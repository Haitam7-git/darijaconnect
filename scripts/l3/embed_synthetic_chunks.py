"""Generate the missing embeddings of ``synthetic_chunks`` (resumable, one commit per chunk).

Run from anywhere:  python -m scripts.l3.embed_synthetic_chunks

Model, dimension and credentials come from scripts/l3/config.py (environment / .env).
Prototype defaults only: the embedding model is not a project decision yet.
"""

import math

from scripts.l3 import config


def generate_embedding(client, text: str) -> list[float]:
    settings = config.embedding_config()

    response = client.embed(
        model=settings.model,
        texts=[text],
        input_type="search_document",
        embedding_types=["float"],
    )

    vector = response.embeddings.float[0]

    if len(vector) != settings.dimension:
        raise ValueError(
            f"Unexpected embedding dimension: got {len(vector)}, expected {settings.dimension}"
        )

    if not all(math.isfinite(v) for v in vector):
        raise ValueError("Invalid embedding values")

    return vector


def main() -> None:
    client = config.cohere_client()

    with config.connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, document_id, content, content_hash
                FROM synthetic_chunks
                WHERE embedding IS NULL
                  AND is_synthetic = TRUE
                ORDER BY id
                """
            )

            chunks = cur.fetchall()

            print(f"Chunks to embed: {len(chunks)}")

            for chunk_id, document_id, content, content_hash in chunks:
                vector = generate_embedding(client, content)

                vector_literal = "[" + ",".join(map(str, vector)) + "]"

                cur.execute(
                    """
                    UPDATE synthetic_chunks
                    SET embedding = %s::vector
                    WHERE id = %s
                      AND embedding IS NULL
                      AND is_synthetic = TRUE
                      AND content_hash IS NOT DISTINCT FROM %s
                    """,
                    (vector_literal, chunk_id, content_hash),
                )

                # The text may have been changed by an import while the API call was running:
                # never attach the embedding of the OLD text to the NEW text.
                if cur.rowcount != 1:
                    conn.rollback()
                    print(f"Skipped: {document_id} changed while it was being embedded (run the command again)")
                    continue

                conn.commit()

                print(f"Embedded: {document_id} ({len(vector)} dimensions)")

    print("All synthetic embeddings saved successfully.")


if __name__ == "__main__":
    main()
