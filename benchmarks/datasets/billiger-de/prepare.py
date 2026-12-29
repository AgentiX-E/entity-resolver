"""Download a pinned Billiger.de Products split (German).

Billiger.de Products (Steiner, Elagin, Peeters, Knopp and Bizer, BTW 2026,
arXiv:2609.37713, v1.1) publishes its test splits as gzipped JSON lines with
both offers inline: labelled pairs over unique left and right offers. Each
split is named `<corner-case ratio>cc20rnd<unseen ratio>un`; the recommended
configuration is `80cc050un` (80% corner cases, 50% unseen products), which
holds 4,427 labelled pairs over 994 left and 987 right offers. The arm also
reads `20cc050un` (lower corner-case ratio) and `80cc100un` (fully unseen
products) to test whether the identity card transfers across variants.

Every split is pinned by SHA-256 and byte count. The GitHub raw origin can
drop a transfer mid-stream, so the fetch backs off between attempts and
validates the byte count before keeping the file.

Usage:
  python3 benchmarks/datasets/billiger-de/prepare.py [split] [output_dir]
"""
import hashlib
import os
import sys
import time
import urllib.request

BASE_URL = (
    "https://raw.githubusercontent.com/wbsg-uni-mannheim/billiger-de-products/"
    "main/data/solute_de/gold-standards_adjusted/"
)

SPLITS = {
    "80cc050un": {
        "file": "products80cc20rnd050un_gs.json.gz",
        "sha256": "a6f703bf3e454587316eb00e509700723a563230e195be18cb4c823176f7b5f3",
        "bytes": 2587687,
    },
    "20cc050un": {
        "file": "products20cc80rnd050un_gs.json.gz",
        "sha256": "7577a2947e0f403d0f44a80793ecdd56dc9d57f154acba9c6c35776a7c1ff908",
        "bytes": 2647962,
    },
    "80cc100un": {
        "file": "products80cc20rnd100un_gs.json.gz",
        "sha256": "11a2b7b662784326ea4173a81a87e1c4f71bd3247919e42560e988d1ca55dffd",
        "bytes": 2545865,
    },
}


def sha256_of(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fetch(url, target, expected_bytes):
    request = urllib.request.Request(url, headers={"User-Agent": "entity-resolver-benchmark/1.0"})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(request, timeout=300) as response, open(target, "wb") as handle:
                while True:
                    chunk = response.read(1 << 20)
                    if not chunk:
                        break
                    handle.write(chunk)
            if os.path.getsize(target) == expected_bytes:
                return
            raise IOError(f"short download: {os.path.getsize(target)} of {expected_bytes} bytes")
        except Exception as error:  # retry throttled or truncated downloads
            if attempt == 5:
                raise
            wait = 2 ** attempt
            print(f"retry {url} in {wait}s: {error}")
            time.sleep(wait)


def main():
    split = sys.argv[1] if len(sys.argv) > 1 else "80cc050un"
    if split not in SPLITS:
        raise SystemExit(f"unknown Billiger.de split: {split} (one of {', '.join(sorted(SPLITS))})")
    spec = SPLITS[split]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(os.path.abspath(__file__))
    os.makedirs(out, exist_ok=True)
    target = os.path.join(out, spec["file"])
    if not os.path.exists(target) or sha256_of(target) != spec["sha256"]:
        fetch(BASE_URL + spec["file"], target, spec["bytes"])
    actual = sha256_of(target)
    if actual != spec["sha256"]:
        raise SystemExit(f"checksum mismatch for {spec['file']}: expected {spec['sha256']}, got {actual}")
    print(f"Billiger.de Products split {split} ready under {out} ({spec['file']}, sha256 {actual})")


if __name__ == "__main__":
    main()
