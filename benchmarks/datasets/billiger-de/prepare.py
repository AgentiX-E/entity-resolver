"""Download a pinned Billiger.de Products split.

Billiger.de Products (Steiner, Elagin, Peeters, Knopp and Bizer, BTW 2026,
arXiv:2609.37713, v1.1) publishes its test splits as gzipped JSON lines with
both offers inline: labelled pairs over unique left and right offers. Each
split is named `<corner-case ratio>cc20rnd<unseen ratio>un`; the recommended
configuration is `80cc050un` (80% corner cases, 50% unseen products), which
holds 4,427 labelled pairs over 994 left and 987 right offers. The arm also
reads `20cc050un` (lower corner-case ratio), `50cc050un` (mid corner-case
ratio), `80cc100un` (fully unseen products), the English translation of the
same split (`solute_en`, identical pair ids and labels) and the official
Seen validation split (`validation-sets`, used only to choose a threshold,
never to report a test score).

The cross-language release (`solute_cross_language.zip`) holds the 80 %
corner-case Half-Seen test set in five language combinations (DE-DE, DE-EN,
EN-DE, EN-EN and Mixed) with the same pair ids and labels in every file. The
zip is stored as a Git LFS object, so it is fetched from the LFS media
endpoint (`media.githubusercontent.com/media/...`), never from `raw`, which
would return the 133-byte pointer. The four non-German files are exposed as
`cross-de-en`, `cross-en-de`, `cross-en-en` and `cross-random`; the DE-DE
file is the existing `80cc050un` split and is not duplicated.

Every split is pinned by SHA-256 and byte count, the shared zip included.
The origin can drop a transfer mid-stream, so the fetch backs off between
attempts, writes to a `.part` file and validates the byte count before the
atomic rename. `path` is the path under the repository's `data/` directory
or, for the cross-language files, `member`, the path inside the zip; `file`
is the local name under the output directory (the English and cross-language
splits rename their files so they do not collide with the German one in the
shared directory).

Usage:
  python3 benchmarks/datasets/billiger-de/prepare.py [split] [output_dir]
"""
import hashlib
import os
import shutil
import sys
import time
import urllib.request
import zipfile

BASE_URL = (
    "https://raw.githubusercontent.com/wbsg-uni-mannheim/billiger-de-products/main/data/"
)

# The cross-language release is a Git LFS object. The `raw` host serves the
# pointer file for it; the `media` host serves the object itself.
CROSS_ZIP = {
    "url": (
        "https://media.githubusercontent.com/media/"
        "wbsg-uni-mannheim/billiger-de-products/main/data/solute_cross_language.zip"
    ),
    "file": "solute_cross_language.zip",
    "sha256": "dbda2f2fc245c52386a72727bbabef36edbdfa0aec52539cd3003226a5fb35a6",
    "bytes": 13332103,
}

SPLITS = {
    "80cc050un": {
        "path": "solute_de/gold-standards_adjusted/products80cc20rnd050un_gs.json.gz",
        "file": "products80cc20rnd050un_gs.json.gz",
        "sha256": "a6f703bf3e454587316eb00e509700723a563230e195be18cb4c823176f7b5f3",
        "bytes": 2587687,
    },
    "20cc050un": {
        "path": "solute_de/gold-standards_adjusted/products20cc80rnd050un_gs.json.gz",
        "file": "products20cc80rnd050un_gs.json.gz",
        "sha256": "7577a2947e0f403d0f44a80793ecdd56dc9d57f154acba9c6c35776a7c1ff908",
        "bytes": 2647962,
    },
    "50cc050un": {
        "path": "solute_de/gold-standards_adjusted/products50cc50rnd050un_gs.json.gz",
        "file": "products50cc50rnd050un_gs.json.gz",
        "sha256": "5d95713c473b956eaaf3c595dd63e4e684d6b060cd631ed83b896950d7427b2f",
        "bytes": 2646636,
    },
    "80cc100un": {
        "path": "solute_de/gold-standards_adjusted/products80cc20rnd100un_gs.json.gz",
        "file": "products80cc20rnd100un_gs.json.gz",
        "sha256": "11a2b7b662784326ea4173a81a87e1c4f71bd3247919e42560e988d1ca55dffd",
        "bytes": 2545865,
    },
    "en-80cc100un": {
        "path": "solute_en/gold-standards_adjusted/products80cc20rnd100un_gs.json.gz",
        "file": "products_en_80cc20rnd100un_gs.json.gz",
        "sha256": "0663cacb112f1e14d8e6d129905621d35f73303fe3052434514722484d8a8dea",
        "bytes": 2376729,
    },
    "valid-80cc000un": {
        "path": "solute_de/validation-sets/products80cc20rnd000un_valid_small.json.gz",
        "file": "products80cc20rnd000un_valid_small.json.gz",
        "sha256": "52cbf9e1590b507f45847ac46818ec97c68f4723465cfcfc8785740f506a9d83",
        "bytes": 1459799,
    },
    "cross-de-en": {
        "member": "solute_cross_language/products80cc20rnd050un_gs_de_en.json.gz",
        "file": "products80cc20rnd050un_gs_de_en.json.gz",
        "sha256": "7823a7a87b8808d1835019869dfa84ac1080f1b86c2550b3f933c90cf464d30a",
        "bytes": 2790479,
    },
    "cross-en-de": {
        "member": "solute_cross_language/products80cc20rnd050un_gs_en_de.json.gz",
        "file": "products80cc20rnd050un_gs_en_de.json.gz",
        "sha256": "12c7f763c6e41abaf275da9a17704688de03366de1b77ced02e2c61287f03838",
        "bytes": 2786529,
    },
    "cross-en-en": {
        "member": "solute_cross_language/products80cc20rnd050un_gs_en_en.json.gz",
        "file": "products80cc20rnd050un_gs_en_en.json.gz",
        "sha256": "256253768e83781b040030b90101f7ab8564f0941c58ee46a5731420eb4a570e",
        "bytes": 2405823,
    },
    "cross-random": {
        "member": "solute_cross_language/products80cc20rnd050un_gs_random.json.gz",
        "file": "products80cc20rnd050un_gs_random.json.gz",
        "sha256": "5dfb3e9f52a65caf7de7b0509fdcf4f63a82bed6d1ab3ef63df1b9f0967cccc6",
        "bytes": 2747432,
    },
}


def sha256_of(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def is_pinned(path, spec):
    """True when `path` exists with the pinned byte count and SHA-256."""
    return (
        os.path.exists(path)
        and os.path.getsize(path) == spec["bytes"]
        and sha256_of(path) == spec["sha256"]
    )


def fetch(url, target, expected_bytes):
    request = urllib.request.Request(url, headers={"User-Agent": "entity-resolver-benchmark/1.0"})
    part = target + ".part"
    for attempt in range(6):
        try:
            with urllib.request.urlopen(request, timeout=300) as response, open(part, "wb") as handle:
                shutil.copyfileobj(response, handle, 1 << 20)
            if os.path.getsize(part) != expected_bytes:
                raise IOError(f"short download: {os.path.getsize(part)} of {expected_bytes} bytes")
            os.replace(part, target)
            return
        except Exception as error:  # retry throttled or truncated downloads
            if os.path.exists(part):
                os.remove(part)
            if attempt == 5:
                raise
            wait = 2 ** attempt
            print(f"retry {url} in {wait}s: {error}")
            time.sleep(wait)


def cross_zip(out):
    """Fetch the pinned cross-language zip once and return its local path."""
    target = os.path.join(out, CROSS_ZIP["file"])
    if not is_pinned(target, CROSS_ZIP):
        fetch(CROSS_ZIP["url"], target, CROSS_ZIP["bytes"])
    if not is_pinned(target, CROSS_ZIP):
        actual = sha256_of(target) if os.path.exists(target) else "missing"
        raise SystemExit(
            f"checksum mismatch for {CROSS_ZIP['file']}: expected {CROSS_ZIP['sha256']}, got {actual}"
        )
    return target


def extract_member(zip_path, spec, target):
    """Extract one pinned member of the cross-language zip to `target`."""
    part = target + ".part"
    with zipfile.ZipFile(zip_path) as archive:
        with archive.open(spec["member"]) as source, open(part, "wb") as sink:
            shutil.copyfileobj(source, sink, 1 << 20)
    os.replace(part, target)


def main():
    split = sys.argv[1] if len(sys.argv) > 1 else "80cc050un"
    if split not in SPLITS:
        raise SystemExit(f"unknown Billiger.de split: {split} (one of {', '.join(sorted(SPLITS))})")
    spec = SPLITS[split]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(os.path.abspath(__file__))
    os.makedirs(out, exist_ok=True)
    target = os.path.join(out, spec["file"])
    if not is_pinned(target, spec):
        if "member" in spec:
            extract_member(cross_zip(out), spec, target)
        else:
            fetch(BASE_URL + spec["path"], target, spec["bytes"])
    actual = sha256_of(target)
    if actual != spec["sha256"]:
        raise SystemExit(f"checksum mismatch for {spec['file']}: expected {spec['sha256']}, got {actual}")
    print(f"Billiger.de Products split {split} ready under {out} ({spec['file']}, sha256 {actual})")


if __name__ == "__main__":
    main()
