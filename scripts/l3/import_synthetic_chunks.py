
import json
import os
from pathlib import Path

import psycopg
from dotenv import load_dotenv

load_dotenv("infra/.env")

CHUNKS_FILE = Path(
    "data/synthetic/processed/chunks.jsonl"
)


def load_chunks():
    with CHUNKS_FILE.open(encoding="utf-8") as file:
        for line in file:
            if not line.strip():
                continue

            chunk = json.loads(line)

            if chunk.get("is_synthetic") is not True:
                raise ValueError(
                    "Only synthetic chunks are allowed."
                )

            yield chunk


def main():
    chunks = list(load_chunks())

    if not chunks:
        raise ValueError("No chunks found.")

    with psycopg.connect(
        host="127.0.0.1",
        port=5433,
        dbname="darijaconnect",
        user="darijaconnect",
        password=os.environ["POSTGRES_PASSWORD"],
    ) as conn:

        with conn.cursor() as cur:
            for chunk in chunks:
                cur.execute(
                    """
                    INSERT INTO synthetic_chunks (
                        document_id,
                        chunk_index,
                        language,
                        content,
                        content_hash,
                        is_synthetic
                    )
                    VALUES (%s, %s, %s, %s, %s, TRUE)

                    ON CONFLICT (
                        document_id,
                        chunk_index
                    )
                    DO UPDATE SET
                        language = EXCLUDED.language,
                        content = EXCLUDED.content,
                        content_hash = EXCLUDED.content_hash,
                        embedding = CASE
                            WHEN synthetic_chunks.content_hash
                                 IS DISTINCT FROM
                                 EXCLUDED.content_hash
                            THEN NULL
                            ELSE synthetic_chunks.embedding
                        END
                    """,
                    (
                        chunk["document_id"],
                        chunk["ordinal"],
                        chunk["language"],
                        chunk["content"],
                        chunk["content_hash"],
                    ),
                )

    print(f"Imported {len(chunks)} synthetic chunks")


if __name__ == "__main__":
    main()
