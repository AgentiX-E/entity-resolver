"""Download the pinned WDC Block medium tables.

The medium task of the WDC Block benchmark (Brinkmann, Shraga and Bizer, 2024)
is table A 5,000 offers x table B 200,000 offers with a 4,500-pair labelled
test set. The archive is 39 MB and is not checked in; this script fetches it,
verifies the pinned SHA-256 and unpacks the three tables the two-round arm
reads (`tableA.csv`, `tableB.csv`, `test.csv`).

The origin throttles bursts with HTTP 429, so the fetch backs off between
attempts and validates the byte count before unpacking.

Usage:
  python3 benchmarks/datasets/wdc-block-m/prepare.py [output_dir]
"""
import hashlib
import os
import sys
import time
import urllib.request
import zipfile

ARCHIVE_URL = (
    "https://data.dws.informatik.uni-mannheim.de/largescaleproductcorpus/data/"
    "wdc-block/wdcproducts80cc20rnd050un_block_m_train_m.zip"
)
ARCHIVE_SHA256 = "1adc564ceab055c854dadc28af564638ff35e0cee72b7761e62d8faa79730c7b"
ARCHIVE_BYTES = 39629184
ARCHIVE_FILE = "wdc-block-m.zip"
MEMBERS = ("tableA.csv", "tableB.csv", "test.csv")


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
            if os.path.getsize(target) == ARCHIVE_BYTES:
                return
            raise IOError(f"short download: {os.path.getsize(target)} of {ARCHIVE_BYTES} bytes")
        except Exception as error:  # retry throttled or truncated downloads
            if attempt == 5:
                raise
            wait = 2 ** attempt
            print(f"retry {url} in {wait}s: {error}")
            time.sleep(wait)


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
    os.makedirs(out, exist_ok=True)
    archive = os.path.join(out, ARCHIVE_FILE)
    if not os.path.exists(archive) or sha256_of(archive) != ARCHIVE_SHA256:
        fetch(ARCHIVE_URL, archive)
    actual = sha256_of(archive)
    if actual != ARCHIVE_SHA256:
        raise SystemExit(f"checksum mismatch for {ARCHIVE_FILE}: expected {ARCHIVE_SHA256}, got {actual}")
    with zipfile.ZipFile(archive) as bundle:
        for member in MEMBERS:
            target = os.path.join(out, member)
            if os.path.exists(target):
                continue
            # The archive stores its tables under a task directory prefix.
            names = [name for name in bundle.namelist() if name.endswith("/" + member) or name == member]
            if len(names) != 1:
                raise SystemExit(f"expected one {member} in {ARCHIVE_FILE}, found {names}")
            with bundle.open(names[0]) as source, open(target, "wb") as handle:
                    while True:
                        chunk = source.read(1 << 20)
                        if not chunk:
                            break
                        handle.write(chunk)
    os.remove(archive)
    print(f"WDC Block medium tables ready under {out} (sha256 {actual})")


if __name__ == "__main__":
    main()
