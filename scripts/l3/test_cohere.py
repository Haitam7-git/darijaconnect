
import os

import cohere
from dotenv import load_dotenv

load_dotenv("infra/.env")

client = cohere.ClientV2(
    api_key=os.environ["COHERE_API_KEY"]
)

response = client.embed(
    model="embed-multilingual-v3.0",
    texts=["Bonjour, ceci est un test DarijaConnect."],
    input_type="search_document",
    embedding_types=["float"],
)

vector = response.embeddings.float[0]

print("Cohere API: OK")
print("Dimensions:", len(vector))

assert len(vector) == 1024
