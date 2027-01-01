"""Manual check of the Cohere key and of the embedding dimension (real API call, not run in tests).

Run:  python -m scripts.l3.test_cohere
"""

from scripts.l3 import config

settings = config.embedding_config()
client = config.cohere_client()

response = client.embed(
    model=settings.model,
    texts=["Bonjour, ceci est un test DarijaConnect."],
    input_type="search_document",
    embedding_types=["float"],
)

vector = response.embeddings.float[0]

print("Cohere API: OK")
print("Model:", settings.model)
print("Dimensions:", len(vector))

assert len(vector) == settings.dimension, f"expected {settings.dimension} dimensions"
