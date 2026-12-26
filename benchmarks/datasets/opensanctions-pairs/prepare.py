"""
Prepare a local sample of OpenSanctions Pairs for the pairwise board.

The corpus is gated on Hugging Face (accept the terms once, approval is
automatic) and is distributed as parquet shards with the full entity JSON in
`left_json` / `right_json`. This script streams the requested config and
writes one JSON line per labelled pair:

    {"left": {...entity...}, "right": {...entity...}, "judgement": "positive"}

Usage (in CI the token comes from the `HF_TOKEN` secret):

    python3 benchmarks/datasets/opensanctions-pairs/prepare.py \
        --config=sample_1000 --out=/tmp/opensanctions-pairs.jsonl

The full release is 755,540 pairs; `--stride=N` keeps every Nth row for a
reproducible larger sample without committing any records.
"""
import argparse
import json
import os
import sys


def entity_from_row(row: dict, side: str) -> dict | None:
    raw = row.get(f"{side}_json")
    if isinstance(raw, bytes):
        raw = raw.decode("utf-8")
    if isinstance(raw, str) and raw.strip():
        value = json.loads(raw)
        if isinstance(value, dict):
            return value
    value = row.get(side)
    if isinstance(value, dict):
        return value
    if isinstance(value, str) and value.strip():
        try:
            parsed = json.loads(value)
        except json.JSONDecodeError:
            return None
        return parsed if isinstance(parsed, dict) else None
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", default="sample_1000")
    parser.add_argument("--revision", default="v1")
    parser.add_argument("--out", required=True)
    parser.add_argument("--stride", type=int, default=1)
    parser.add_argument("--limit", type=int, default=0)
    args = parser.parse_args()

    try:
        from datasets import load_dataset
    except Exception as error:  # pragma: no cover - environment guard
        print(f"datasets is required: {error}", file=sys.stderr)
        return 2

    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
    if not token:
        print("HF_TOKEN is not set; the dataset is gated and cannot be read", file=sys.stderr)
        return 3

    ds = load_dataset(
        "sanctions-er-anon/opensanctions_pairs",
        args.config,
        split="train",
        revision=args.revision,
        token=token,
    )
    kept = 0
    positives = 0
    skipped = 0
    with open(args.out, "w", encoding="utf-8") as sink:
        for index, row in enumerate(ds):
            if args.stride > 1 and index % args.stride != 0:
                continue
            judgement = row.get("judgement")
            if judgement not in ("positive", "negative"):
                skipped += 1
                continue
            left = entity_from_row(row, "left")
            right = entity_from_row(row, "right")
            if left is None or right is None:
                skipped += 1
                continue
            sink.write(json.dumps({"left": left, "right": right, "judgement": judgement}) + "\n")
            kept += 1
            if judgement == "positive":
                positives += 1
            if args.limit and kept >= args.limit:
                break
    print(f"wrote {kept} pairs ({positives} positive, {skipped} skipped) to {args.out}")
    return 0 if kept > 0 else 4


if __name__ == "__main__":
    raise SystemExit(main())
