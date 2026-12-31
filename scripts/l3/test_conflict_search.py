
from scripts.l3.conflict_detector import detect_conflicts
from scripts.l3.search_synthetic import search


question = (
    "Quel est le délai de traitement "
    "de l'attestation à Testville ?"
)

results = search(question, limit=3)

decision = detect_conflicts(results)

print("Question:", question)
print("Status:", decision.status)
print("Documents:", decision.document_ids)
print("Reason:", decision.reason)
