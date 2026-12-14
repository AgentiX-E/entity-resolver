"""GLiNER zero-shot span-decoder baseline for document extraction.

GLiNER (arXiv:2311.08526, Apache-2.0) is the training-free counterpart to a
large language model: a bidirectional encoder that scores every span against
natural-language entity labels in one pass. It needs no fine-tuning for a new
schema, runs locally, and is the open-source zero-shot NER system this project
has to beat to claim SOTA without a model call. The multilingual checkpoint is
used because the frontier board spans twelve languages.

The six field names are passed as ordinary natural-language labels. There is no
prompt, no candidate layer, no verification and no second pass — one encoder
forward pass over chunks of the document, exactly what a zero-shot span decoder
offers out of the box. The model's context window (`max_len` 384 words) is why
long documents are split into overlapping character windows; that is standard
inference practice, not a pipeline.

The script only produces predictions. Scoring happens in TypeScript through
`benchmarks/external.ts`, which calls the same `scoreFields` the
entity-resolver numbers use.

    python benchmarks/gliner_extract.py \
        --corpus=benchmarks/datasets/doc-extract/corpus.jsonl \
        --out=benchmarks/output/gliner-tuned-predictions.json
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from gliner import GLiNER

# Label -> entity-resolver field. Descriptive labels avoid the model matching
# field names themselves ("email", "phone") as if they were values.
LABEL_TO_FIELD = {
    "person name": "full_name",
    "organization": "organization",
    "email address": "email",
    "telephone number": "phone",
    "postal address": "address",
    "job title": "job_title",
}

SUPPORTED_FIELDS = sorted(set(LABEL_TO_FIELD.values()))

# Character windows for the 384-word encoder limit. Overlap keeps a boundary
# entity readable in at least one window; deduplication happens afterwards.
CHUNK_CHARS = 900
OVERLAP_CHARS = 150


def windows(text: str, size: int = CHUNK_CHARS, overlap: int = OVERLAP_CHARS) -> list[str]:
    """Split text into overlapping windows without dropping the tail."""
    if len(text) <= size:
        return [text]
    step = size - overlap
    chunks: list[str] = []
    start = 0
    while start < len(text):
        chunks.append(text[start : start + size])
        if start + size >= len(text):
            break
        start += step
    return chunks


def extract_document(model: "GLiNER", text: str, threshold: float) -> dict[str, list[str]]:
    """Field -> distinct surface forms, in first-appearance order."""
    labels = list(LABEL_TO_FIELD.keys())
    fields: dict[str, list[str]] = {}
    seen: dict[str, set[str]] = {}
    for chunk in windows(text):
        for ent in model.predict_entities(chunk, labels, threshold=threshold):
            field = LABEL_TO_FIELD.get(ent.get("label", ""))
            if field is None:
                continue
            value = str(ent.get("text", "")).strip()
            if value == "":
                continue
            key = " ".join(value.lower().split())
            bucket = seen.setdefault(field, set())
            if key in bucket:
                continue
            bucket.add(key)
            fields.setdefault(field, []).append(value)
    return fields


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--corpus", default="benchmarks/datasets/doc-extract/corpus.jsonl")
    parser.add_argument("--out", default="benchmarks/output/gliner-predictions.json")
    parser.add_argument("--model", default="urchade/gliner_multi-v2.1")
    parser.add_argument("--threshold", type=float, default=0.5)
    parser.add_argument("--label", default="gliner")
    args = parser.parse_args()

    # Imported after argument parsing so `windows` and the label map can be
    # imported by tests without the multi-gigabyte runtime installed.
    import gliner
    from gliner import GLiNER

    documents = [json.loads(line) for line in Path(args.corpus).read_text().splitlines() if line]
    model = GLiNER.from_pretrained(args.model)

    # Warm-up: the first call compiles/initialises the encoder graph.
    if documents:
        extract_document(model, documents[0]["text"], args.threshold)

    predictions: dict[str, dict[str, list[str]]] = {}
    latencies: list[float] = []
    for document in documents:
        started = time.perf_counter()
        predictions[document["id"]] = extract_document(
            model, document["text"], args.threshold
        )
        latencies.append((time.perf_counter() - started) * 1000.0)

    latencies.sort()
    payload = {
        "label": args.label,
        "tool": f"GLiNER ({args.model})",
        "version": f"gliner-{gliner.__version__}",
        "model": args.model,
        "threshold": args.threshold,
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
