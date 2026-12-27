"""Download the pinned TGTM Directory company-matching pairs.

The TGTM Directory (https://thegtmdirectory.com/data/company-matching,
edition 2026-10, CC0-1.0) publishes 1,700 labelled company pairs: 1,600 test
pairs across five groups plus 100 recent-rename positives. The board in
`benchmarks/suites/tgtm-company.ts` reads this single file and verifies its
SHA-256 against the pinned digest before scoring.

Usage:
  python3 benchmarks/datasets/tgtm-company/prepare.py [output_dir]
"""
import hashlib
import os
import sys
import urllib.request

PAIRS_URL = "https://thegtmdirectory.com/data/company-matching/company-matching-pairs.json"
PAIRS_SHA256 = "625bab807348193ab0b14fed3d0be7cabf58790778d62fdf9a5f90381f052887"
PAIRS_FILE = "company-matching-pairs.json"


def sha256_of(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fetch(url, target):
    # The origin rejects the default `Python-urllib` agent with HTTP 403, so
    # identify the benchmark client explicitly.
    request = urllib.request.Request(url, headers={"User-Agent": "entity-resolver-benchmark/1.0"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request) as response, open(target, "wb") as handle:
                handle.write(response.read())
            return
        except Exception as error:  # retry transient upstream failures
            if attempt == 4:
                raise
            print(f"retry {url}: {error}")


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
    os.makedirs(out, exist_ok=True)
    target = os.path.join(out, PAIRS_FILE)
    if not os.path.exists(target) or sha256_of(target) != PAIRS_SHA256:
        fetch(PAIRS_URL, target)
    actual = sha256_of(target)
    if actual != PAIRS_SHA256:
        raise SystemExit(
            f"checksum mismatch for {PAIRS_FILE}: expected {PAIRS_SHA256}, got {actual}"
        )
    print(f"TGTM company-matching pairs ready under {out} (sha256 {actual})")


if __name__ == "__main__":
    main()
