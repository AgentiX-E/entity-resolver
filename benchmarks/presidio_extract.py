"""Presidio baseline for document extraction.

Presidio (Microsoft, MIT) is the reference open-source implementation of
"pull people, organisations and contact details out of free text" and needs no
training, which is exactly the class of competitor this project claims to beat.
It is a fair baseline rather than a straw man: it ships production recognisers
for email and phone numbers and a spaCy NER pass for names and organisations,
and it is what most services actually deploy.

The spaCy model is an argument rather than a constant. The default is the small
model a deployment meets; `--model en_core_web_lg` answers the same question
with the large model, so a reader can see how much of Presidio's score is the
NER weights rather than the recognisers around them.

The script only *produces predictions*. Scoring happens in TypeScript against
the same `scoreFields` the entity-resolver numbers use, so the two engines are
measured with one ruler and neither can be flattered by its own normaliser.

    python benchmarks/presidio_extract.py \
        --corpus=benchmarks/datasets/doc-extract/corpus.jsonl \
        --out=benchmarks/output/presidio-predictions.json

    python benchmarks/presidio_extract.py \
        --model=en_core_web_lg --label=presidio-lg \
        --corpus=benchmarks/datasets/doc-extract/corpus-hard.jsonl \
        --out=benchmarks/output/presidio-lg-hard-predictions.json
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

from presidio_analyzer import AnalyzerEngine
from presidio_analyzer.nlp_engine import NlpEngineProvider

# Presidio entity -> entity-resolver field. Fields absent from this map are not
# attempted by the tool, and the scorer reports them as "not offered" rather
# than as a zero: a recogniser that does not exist is not a wrong answer.
#
# `LOCATION` is deliberately not mapped to `address`. The default registry has
# no postal-address recogniser; `LOCATION` finds place names ("San Francisco",
# "Chicago"), and on this corpus it produced 13 spans of which none was an
# address. Calling that an address prediction would manufacture 13 false
# positives for a field the tool never claims, which is the same fabrication as
# reporting a missing tool as zero.
ENTITY_TO_FIELD = {
    "PERSON": "full_name",
    "ORGANIZATION": "organization",
    "EMAIL_ADDRESS": "email",
    "PHONE_NUMBER": "phone",
}

SUPPORTED_FIELDS = sorted(set(ENTITY_TO_FIELD.values()))


def build_engine(model_name: str = "en_core_web_sm") -> AnalyzerEngine:
    """Build Presidio over a named spaCy model.

    The model is named by the caller so the small and large baselines differ in
    exactly one variable: the weights behind the NER pass. Presidio's regex
    recognisers for email and phone are identical in both runs.
    """
    configuration = {
        "nlp_engine_name": "spacy",
        "models": [{"lang_code": "en", "model_name": model_name}],
    }
    provider = NlpEngineProvider(nlp_configuration=configuration)
    return AnalyzerEngine(nlp_engine=provider.create_engine(), supported_languages=["en"])


def extract_document(engine: AnalyzerEngine, text: str) -> dict[str, list[str]]:
    """Field -> distinct surface forms, in first-appearance order."""
    results = engine.analyze(
        text=text,
        language="en",
        entities=list(ENTITY_TO_FIELD.keys()),
        score_threshold=0.35,
    )
    results.sort(key=lambda r: (r.start, r.end))

    fields: dict[str, list[str]] = {}
    seen: dict[str, set[str]] = {}
    for result in results:
        field = ENTITY_TO_FIELD.get(result.entity_type)
        if field is None:
            continue
        value = text[result.start : result.end].strip()
        if value == "":
            continue
        bucket = seen.setdefault(field, set())
        if value.lower() in bucket:
            continue
        bucket.add(value.lower())
        fields.setdefault(field, []).append(value)
    return fields


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--corpus", default="benchmarks/datasets/doc-extract/corpus.jsonl")
    parser.add_argument("--out", default="benchmarks/output/presidio-predictions.json")
    parser.add_argument("--model", default="en_core_web_sm")
    parser.add_argument("--label", default="presidio")
    args = parser.parse_args()

    documents = [json.loads(line) for line in Path(args.corpus).read_text().splitlines() if line]
    engine = build_engine(args.model)

    predictions: dict[str, dict[str, list[str]]] = {}
    latencies: list[float] = []

    # The engine is built outside the timer, and the first analysis is a warm-up
    # that is discarded: spaCy loads model weights lazily, so the first call of
    # the process costs ~2 s and belongs to process start, not to extraction.
    # Without this, the mean was 115 ms/document and the p95 was 29 — a spread
    # that measured exactly one warm-up call.
    if documents:
        extract_document(engine, documents[0]["text"])

    for document in documents:
        started = time.perf_counter()
        predictions[document["id"]] = extract_document(engine, document["text"])
        latencies.append((time.perf_counter() - started) * 1000.0)

    latencies.sort()
    payload = {
        "label": args.label,
        "tool": f"Presidio ({args.model})",
        "version": "presidio-analyzer",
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
