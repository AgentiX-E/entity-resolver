"""Prepare the corpus-scale blocking inputs from the gated OpenSanctions Pairs release.

The board in `benchmarks/suites/opensanctions-blocking.ts` measures shipped
blocking keys over the full OpenSanctions Pairs corpus (1,002,093 entities in
459,763 clusters, 755,540 labelled pairs). This script streams the two pinned
files of the Hugging Face release (`pairs.json.gz` and
`clusters/clusters.jsonl.gz`, commit `602a2203`) and writes three compact,
git-ignored JSONL files:

    entities.jsonl.gz  {"id": ..., "name": "<all names joined>", "primary": ..., "generic": bool}
    pairs.jsonl.gz     {"left": <id>, "right": <id>, "judgement": "positive"|"negative"}
    clusters.jsonl.gz  {"id": <entity id>, "cluster": <cluster id>}
    meta.json          counts and the verified digests

The gated release is read with the organisation `HF_TOKEN`; the pairs file can
also be read from the pinned OpenSanctions snapshot when a token is absent (an
explicit `--pairs` file overrides both for local fixtures). Neither records
nor personal data are committed: the output directory lives in the workflow's
scratch space.

Usage:
    HF_TOKEN=... python3 benchmarks/datasets/opensanctions-blocking/prepare.py \
        --out-dir=/tmp/os-blocking
"""
import argparse
import gzip
import hashlib
import json
import os
import sys
import urllib.request

REPO = "sanctions-er-anon/opensanctions_pairs"
# The `clusters/` file was published after the `v1` tag, so both files are pinned
# to the commit that carries them: the pairs blob (`8aaff3c0…`) is identical to
# the one under `v1`.
REVISION = "602a2203a7f600564a149ffe487388f3306e0809"
HUB_FILES = {"pairs": "pairs.json.gz", "clusters": "clusters/clusters.jsonl.gz"}

DIRECT_PAIRS_URL = "https://data.opensanctions.org/contrib/training/pairs-20251209.json.gz"
PAIRS_SHA256 = "4044cf5f6edb0d2cdccf11326063f905408224c3b2fe261baa0d779d80a0edd1"
DIRECT_CACHE = "/tmp/opensanctions-pairs-20251209.json.gz"

# Release-level integrity checks: the authors' export reports 1,002,093
# entities in 459,763 clusters and the pairs file holds 755,540 labelled pairs.
EXPECTED_ENTITIES = 1_002_093
EXPECTED_PAIRS = 755_540


def sha256_of(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def hub_or_direct_pairs(token):
    from huggingface_hub import hf_hub_download

    if token:
        try:
            return hf_hub_download(
                repo_id=REPO,
                filename=HUB_FILES["pairs"],
                repo_type="dataset",
                revision=REVISION,
                token=token,
            )
        except Exception as error:  # fall back to the published snapshot
            print(f"Hugging Face pairs unavailable ({error}); using the direct snapshot")
    if not os.path.exists(DIRECT_CACHE):
        print(f"downloading {DIRECT_PAIRS_URL}")
        request = urllib.request.Request(
            DIRECT_PAIRS_URL, headers={"User-Agent": "entity-resolver-benchmark"}
        )
        with urllib.request.urlopen(request, timeout=300) as response, open(DIRECT_CACHE, "wb") as sink:
            while True:
                chunk = response.read(1 << 20)
                if not chunk:
                    break
                sink.write(chunk)
    return DIRECT_CACHE


def hub_clusters(token):
    from huggingface_hub import hf_hub_download

    if not token:
        raise SystemExit(
            "HF_TOKEN is required to read clusters/clusters.jsonl.gz from the gated release"
        )
    return hf_hub_download(
        repo_id=REPO,
        filename=HUB_FILES["clusters"],
        repo_type="dataset",
        revision=REVISION,
        token=token,
    )


def as_strings(value):
    if value is None:
        return []
    if isinstance(value, list):
        return [str(v).strip() for v in value if v is not None and str(v).strip()]
    text = str(value).strip()
    return [text] if text else []


def entity_names(entity):
    """Return (primary, all names joined, generic placeholder flag).

    Relationship entities in the release (Occupancy, Succession, Ownership,
    Family, ...) carry their schema label as the caption, so their caption is
    the schema name. The flag records that placeholder rather than a name; it
    is evaluation metadata only and never enters a blocking key.
    """
    properties = entity.get("properties")
    if not isinstance(properties, dict):
        properties = {}
    names = as_strings(properties.get("name")) + as_strings(properties.get("alias"))
    caption = as_strings(entity.get("caption"))
    primary = names[0] if names else (caption[0] if caption else "")
    if not names and caption:
        names = caption
    schema = str(entity.get("schema") or "").strip().lower()
    generic = bool(caption) and schema != "" and caption[0].strip().lower() == schema
    return primary, " ".join(names), generic


def open_text(path):
    if path.endswith(".gz"):
        return gzip.open(path, "rt", encoding="utf-8")
    return open(path, "rt", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--pairs", default="", help="local pairs JSONL(.gz) instead of the release")
    parser.add_argument("--clusters", default="", help="local clusters JSONL(.gz) instead of the release")
    args = parser.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")

    pairs_path = args.pairs or hub_or_direct_pairs(token)
    clusters_path = args.clusters or hub_clusters(token)
    pairs_digest = sha256_of(pairs_path)
    clusters_digest = sha256_of(clusters_path)
    if not args.pairs and pairs_digest != PAIRS_SHA256:
        raise SystemExit(f"pairs checksum mismatch: expected {PAIRS_SHA256}, got {pairs_digest}")

    entities = {}
    generic_entities = set()
    sources = set()
    pairs_written = 0
    positives = 0
    skipped_pairs = 0
    with open_text(pairs_path) as stream, gzip.open(
        os.path.join(args.out_dir, "pairs.jsonl.gz"), "wt", encoding="utf-8"
    ) as pair_sink:
        for line in stream:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            judgement = row.get("judgement")
            left = row.get("left")
            right = row.get("right")
            if (
                judgement not in ("positive", "negative")
                or not isinstance(left, dict)
                or not isinstance(right, dict)
            ):
                skipped_pairs += 1
                continue
            left_id = str(left.get("id") or "")
            right_id = str(right.get("id") or "")
            if not left_id or not right_id:
                skipped_pairs += 1
                continue
            pair_sink.write(
                json.dumps({"left": left_id, "right": right_id, "judgement": judgement})
                + "\n"
            )
            pairs_written += 1
            if judgement == "positive":
                positives += 1
            for side in (left, right):
                side_id = str(side.get("id"))
                datasets = side.get("datasets")
                if isinstance(datasets, list):
                    for name in datasets:
                        if name:
                            sources.add(str(name))
                if side_id in entities:
                    continue
                primary, joined, generic = entity_names(side)
                entities[side_id] = (primary, joined, generic)
                if generic:
                    generic_entities.add(side_id)

    with gzip.open(
        os.path.join(args.out_dir, "entities.jsonl.gz"), "wt", encoding="utf-8"
    ) as sink:
        for entity_id in sorted(entities):
            primary, joined, generic = entities[entity_id]
            sink.write(
                json.dumps(
                    {"id": entity_id, "name": joined, "primary": primary, "generic": generic}
                )
                + "\n"
            )

    cluster_rows = 0
    clusters = set()
    with open_text(clusters_path) as stream, gzip.open(
        os.path.join(args.out_dir, "clusters.jsonl.gz"), "wt", encoding="utf-8"
    ) as sink:
        for line in stream:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            entity_id = str(row.get("entity_id") or "")
            cluster_id = str(row.get("cluster_id") or "")
            if not entity_id or not cluster_id:
                continue
            sink.write(json.dumps({"id": entity_id, "cluster": cluster_id}) + "\n")
            cluster_rows += 1
            clusters.add(cluster_id)

    meta = {
        "repo": REPO,
        "revision": REVISION,
        "pairsSha256": pairs_digest,
        "clustersSha256": clusters_digest,
        "pairs": pairs_written,
        "positives": positives,
        "skippedPairs": skipped_pairs,
        "entities": len(entities),
        "genericEntities": len(generic_entities),
        "clusters": len(clusters),
        "clusterRows": cluster_rows,
        "sources": len(sources),
    }
    with open(os.path.join(args.out_dir, "meta.json"), "w", encoding="utf-8") as sink:
        json.dump(meta, sink, indent=2)

    print(
        f"prepared pairs={pairs_written} positives={positives} entities={len(entities)} "
        f"genericEntities={len(generic_entities)} "
        f"clusters={len(clusters)} clusterRows={cluster_rows} sources={len(sources)} "
        f"pairsSha256={pairs_digest[:12]} clustersSha256={clusters_digest[:12]}"
    )
    if not args.pairs and len(entities) != EXPECTED_ENTITIES:
        print(
            f"warning: entity count {len(entities)} differs from the release count {EXPECTED_ENTITIES}",
            file=sys.stderr,
        )
    if not args.pairs and pairs_written != EXPECTED_PAIRS:
        print(
            f"warning: pair count {pairs_written} differs from the release count {EXPECTED_PAIRS}",
            file=sys.stderr,
        )
    return 0 if pairs_written > 0 and len(entities) > 0 else 4


if __name__ == "__main__":
    raise SystemExit(main())
