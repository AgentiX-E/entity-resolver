"""Download the pinned Billiger.de Products split (German, 80cc/050un).

Billiger.de Products (Steiner, Elagin, Peeters, Knopp and Bizer, BTW 2026,
arXiv:2609.37713, v1.1) publishes its test splits as gzipped JSON lines with
both offers inline: 4,427 labelled pairs over 994 left and 987 right offers.
The recommended configuration evaluates on `products80cc20rnd050un_gs.json.gz`
(80% corner cases, 50% unseen products). This script fetches that file,
verifies the pinned SHA-256 and byte count, and keeps it under the dataset
directory the arm reads.

The GitHub raw origin can drop a transfer mid-stream, so the fetch backs off
between attempts and validates the byte count before keeping the file.

Usage:
  python3 benchmarks/datasets/billiger-de/prepare.py [output_dir]
"""
import hashlib
import os
import sys
import time
import urllib.request

FILE_NAME = "products80cc20rnd050un_gs.json.gz"
FILE_URL = (
    "https://raw.githubusercontent.com/wbsg-uni-mannheim/billiger-de-products/"
    "main/data/solute_de/gold-standards_adjusted/" + FILE_NAME
)
FILE_SHA256 = "a6f703bf3e454587316eb00e509700723a563230e195be18cb4c823176f7b5f3"
FILE_BYTES = 2587687


def sha256_of(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fetch(url, target):
    request = urllib.request.Request(url, headers={"User-Agent": "entity-resolver-benchmark/1.0"})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(request, timeout=300) as response, open(target, "wb") as handle:
                while True:
                    chunk = response.read(1 << 20)
                    if not chunk:
                        break
                    handle.write(chunk)
            if os.path.getsize(target) == FILE_BYTES:
                return
            raise IOError(f"short download: {os.path.getsize(target)} of {FILE_BYTES} bytes")
        except Exception as error:  # retry throttled or truncated downloads
            if attempt == 5:
                raise
            wait = 2 ** attempt
            print(f"retry {url} in {wait}s: {error}")
            time.sleep(wait)


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
    os.makedirs(out, exist_ok=True)
    target = os.path.join(out, FILE_NAME)
    if not os.path.exists(target) or sha256_of(target) != FILE_SHA256:
        fetch(FILE_URL, target)
    actual = sha256_of(target)
    if actual != FILE_SHA256:
        raise SystemExit(f"checksum mismatch for {FILE_NAME}: expected {FILE_SHA256}, got {actual}")
    print(f"Billiger.de Products split ready under {out} ({FILE_NAME}, sha256 {actual})")


if __name__ == "__main__":
    main()
