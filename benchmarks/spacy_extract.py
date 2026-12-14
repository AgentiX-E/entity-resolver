"""spaCy NER baseline for document extraction.

spaCy is the default statistical tagger inside Presidio and inside most
training-free entity extraction pipelines. Measuring Presidio answers "what does
a production PII wrapper score"; measuring the tagger on its own answers the
narrower question "what do the NER weights alone find" without the email and
phone regex recognisers around them.

Only the two fields spaCy's pretrained pipeline actually offers are claimed:
`PERSON` maps to `full_name` and `ORG` maps to `organization`. Email, phone,
address and job title are dropped from both sides by the scorer rather than
counted as misses for a recogniser the model does not have.

The script only produces predictions. Scoring happens in TypeScript through
`benchmarks/external.ts`, which calls the same `scoreFields` the
entity-resolver numbers use.

    python benchmarks/spacy_extract.py \
        --corpus=benchmarks/datasets/doc-extract/corpus.jsonl \
        --out=benchmarks/output/spacy-lg-tuned-predictions.json
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import spacy

ENTITY_TO_FIELD = {
    "PERSON": "full_name",
    "ORG": "organization",
}

SUPPORTED_FIELDS = sorted(set(ENTITY_TO_FIELD.values()))


def extract_document(nlp: spacy.language.Language, text: str) -> dict[str, list[str]]:
    """Field -> distinct surface forms, in first-appearance order."""
    fields: dict[str, list[str]] = {}
    seen: dict[str, set[str]] = {}
    for ent in nlp(text).ents:
        field = ENTITY_TO_FIELD.get(ent.label_)
        if field is None:
            continue
        value = ent.text.strip()
        if value == "":
            continue
        bucket = seen.setdefault(field, set())
        key = " ".join(value.lower().split())
        if key in bucket:
            continue
        bucket.add(key)
        fields.setdefault(field, []).append(value)
    return fields


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--corpus", default="benchmarks/datasets/doc-extract/corpus.jsonl")
    parser.add_argument("--out", default="benchmarks/output/spacy-predictions.json")
    parser.add_argument("--model", default="en_core_web_lg")
    parser.add_argument("--label", default="spacy-lg")
    args = parser.parse_args()

    documents = [json.loads(line) for line in Path(args.corpus).read_text().splitlines() if line]
    nlp = spacy.load(args.model)

    # Warm-up: spaCy initialises pipelines lazily on the first document, and
    # that cost belongs to process start rather than to extraction.
    if documents:
        extract_document(nlp, documents[0]["text"])

    predictions: dict[str, dict[str, list[str]]] = {}
    latencies: list[float] = []
    for document in documents:
        started = time.perf_counter()
        predictions[document["id"]] = extract_document(nlp, document["text"])
        latencies.append((time.perf_counter() - started) * 1000.0)

    latencies.sort()
    payload = {
        "label": args.label,
        "tool": f"spaCy NER ({args.model})",
        "version": f"spacy-{spacy.__version__}",
        "model": args.model,
        "supportedFields": SUPPORTED_FIELDS,
        "corpus": args.corpus,
        "documents": len(documents),
        "latencyMs": {
            "mean": round(sum(latencies) / len(latencies), 1),
            "p95": round(latencies[min(len(latencies) - 1, int(len(latencies) * 0.95))], 1),
        },
        "tokens": {"prompt": 0, "completion": 0, "total": 0},
        "predictions": predictions,
    }

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, indent=2) + "\n")
    print(f"wrote {out} ({len(documents)} documents, {payload['latencyMs']['mean']} ms/doc mean)")


if __name__ == "__main__":
    main()
