"""
Prepare a local sample of OpenSanctions Pairs for the pairwise board.

The corpus is gated on Hugging Face (accept the terms once, approval is
automatic) and distributed as raw files: `sample_1000.json` (a JSON document
with a `pairs` array) and `pairs.json.gz` (JSON Lines for the full 755,540
pairs). The script reads either the Hugging Face file, the verified direct
snapshot, or a local JSON/JSONL file (such as an official frozen split) and
writes one JSON line per labelled pair:

    {"left": {...entity...}, "right": {...entity...}, "judgement": "positive"}

Usage (in CI the token comes from the `HF_TOKEN` secret):

    python3 benchmarks/datasets/opensanctions-pairs/prepare.py \
        --config=sample_1000 --out=/tmp/opensanctions-pairs.jsonl

The full release is 755,540 pairs; `--stride=N` keeps every Nth row for a
reproducible larger sample without committing any records.
"""
import argparse
import gzip
import hashlib
import json
import os
import sys
import urllib.request

# The corpus snapshot is also published directly by OpenSanctions under the
# same release date and checksum as the gated Hugging Face v1 release; the
# fallback keeps the board reproducible when a token has not yet been granted
# access to the gated repository.
DIRECT_URL = "https://data.opensanctions.org/contrib/training/pairs-20251209.json.gz"
# sha256 of pairs-20251209.json.gz as pinned in the authors' split manifest.
DIRECT_SHA256 = "4044cf5f6edb0d2cdccf11326063f905408224c3b2fe261baa0d779d80a0edd1"
CACHE_PATH = "/tmp/opensanctions-pairs-20251209.json.gz"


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


def normalize_entity(raw: dict) -> dict:
    """Keep the fields the board reads and fold flat records into properties."""
    if isinstance(raw.get("properties"), dict):
        return raw
    properties = {
        key: value
        for key, value in raw.items()
        if key not in ("id", "schema", "caption", "referents", "datasets", "last_seen", "first_seen")
        and value not in (None, "", [])
    }
    return {**raw, "properties": properties}


def write_pair(sink, row: dict) -> bool:
    judgement = row.get("judgement")
    if judgement not in ("positive", "negative"):
        return False
    left = row.get("left")
    right = row.get("right")
    if not isinstance(left, dict) or not isinstance(right, dict):
        return False
    sink.write(
        json.dumps(
            {
                "left": normalize_entity(left),
                "right": normalize_entity(right),
                "judgement": judgement,
            }
        )
        + "\n"
    )
    return True


HUB_FILES = {"sample_1000": "sample_1000.json", "default": "pairs.json.gz"}


def download_hub_file(config: str, revision: str, token: str | None) -> str:
    """Fetch the raw file of a Hugging Face config, bypassing the datasets loader.

    The Hub configs are plain files (`sample_1000.json` is a JSON document with a
    `pairs` array, `pairs.json.gz` is JSON Lines); reading them directly keeps
    the preparation independent of the datasets builder's row-shaping rules.
    """
    if config not in HUB_FILES:
        raise ValueError(f"unsupported OpenSanctions config {config!r}; expected one of {sorted(HUB_FILES)}")
    from huggingface_hub import hf_hub_download

    return hf_hub_download(
        repo_id="sanctions-er-anon/opensanctions_pairs",
        filename=HUB_FILES[config],
        repo_type="dataset",
        revision=revision,
        token=token,
    )


def ensure_direct_cache(path: str) -> None:
    if not os.path.exists(path):
        print(f"downloading {DIRECT_URL} -> {path}")
        request = urllib.request.Request(
            DIRECT_URL, headers={"User-Agent": "entity-resolver-benchmark"}
        )
        with urllib.request.urlopen(request, timeout=120) as response, open(path, "wb") as sink:
            while True:
                chunk = response.read(1 << 20)
                if not chunk:
                    break
                sink.write(chunk)
    digest = hashlib.sha256()
    with open(path, "rb") as source:
        for chunk in iter(lambda: source.read(1 << 20), b""):
            digest.update(chunk)
    got = digest.hexdigest()
    if got != DIRECT_SHA256:
        raise SystemExit(f"checksum mismatch for {path}: expected {DIRECT_SHA256}, got {got}")
    print(f"verified snapshot sha256 {got[:12]}...")


def read_file(path: str):
    if path.endswith(".json"):
        with open(path, "rt", encoding="utf-8") as stream:
            document = json.load(stream)
        rows = document["pairs"] if isinstance(document, dict) and "pairs" in document else document
        if not isinstance(rows, list):
            raise SystemExit(f"unexpected JSON layout in {path}")
        yield from (row for row in rows if isinstance(row, dict))
        return
    opener = gzip.open if path.endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8") as stream:
        for line in stream:
            line = line.strip()
            if line:
                yield json.loads(line)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", default="sample_1000")
    parser.add_argument("--revision", default="v1")
    parser.add_argument("--source", choices=["auto", "hf", "direct"], default="auto")
    parser.add_argument("--file", default="", help="read a local pairs JSON/JSONL(gz) file")
    parser.add_argument("--out", required=True)
    parser.add_argument("--stride", type=int, default=1)
    parser.add_argument("--limit", type=int, default=0)
    args = parser.parse_args()

    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
    rows = None
    source = args.source
    detail = ""
    if args.file:
        print(f"reading local file {args.file}")
        rows = read_file(args.file)
        detail = f"local file {os.path.basename(args.file)}"
    elif source in ("auto", "hf"):
        if not token:
            if source == "hf":
                print("HF_TOKEN is not set; cannot read the gated Hugging Face release", file=sys.stderr)
                return 3
            print("HF_TOKEN is not set; falling back to the direct OpenSanctions snapshot")
        else:
            try:
                hub_path = download_hub_file(args.config, args.revision, token)
                print(f"reading Hugging Face {args.config} (revision {args.revision}) -> {hub_path}")
                rows = read_file(hub_path)
                detail = f"Hugging Face {args.config} (revision {args.revision})"
            except Exception as error:
                if source == "hf":
                    raise
                print(f"Hugging Face release unavailable ({error}); falling back to direct snapshot")
    if rows is None:
        ensure_direct_cache(CACHE_PATH)
        print(f"reading direct OpenSanctions snapshot {DIRECT_URL}")
        rows = read_file(CACHE_PATH)
        detail = f"direct snapshot {DIRECT_URL} (sha256 {DIRECT_SHA256[:12]}...)"

    kept = 0
    positives = 0
    skipped = 0
    with open(args.out, "w", encoding="utf-8") as sink:
        for index, row in enumerate(rows):
            if args.stride > 1 and index % args.stride != 0:
                continue
            if not write_pair(sink, row):
                skipped += 1
                continue
            kept += 1
            if row.get("judgement") == "positive":
                positives += 1
            if args.limit and kept >= args.limit:
                break
    print(f"wrote {kept} pairs ({positives} positive, {skipped} skipped) to {args.out}")
    print(
        f"prepared {kept} pairs ({positives} positive, {skipped} skipped) from {detail}; "
        f"stride {args.stride}, limit {args.limit}, config {args.config}"
    )
    return 0 if kept > 0 else 4


if __name__ == "__main__":
    raise SystemExit(main())
