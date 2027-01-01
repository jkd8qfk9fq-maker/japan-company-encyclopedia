"""What each indicator snapshot was read from (JCE-462): src/data/indicators/provenance.json.

Both fetchers report here. A publisher's file that changes without its figures changing, or the reverse, can then be
told apart afterwards; and a series whose fetch failed keeps the record of the fetch its figures came from.
"""

import hashlib
import json
from datetime import datetime
from functools import wraps
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2]
PATH = ROOT / "src" / "data" / "indicators" / "provenance.json"
# This run only, and not content: record-status.py reads it (JCE-467).
ATTEMPTS = ROOT / "out" / "indicator-attempts.json"

_read: list[str] = []


def note_raw(data: bytes) -> None:
    """Remember a received file. Listing pages only lead to the file and carry tokens that change on every visit."""
    if data.lstrip(b"\xef\xbb\xbf \t\r\n")[:1] != b"<":
        _read.append(hashlib.sha256(data).hexdigest())


def once(function):
    """Like lru_cache, but a later caller is still credited with the files the first call read."""
    kept: dict = {}

    @wraps(function)
    def call(*args):
        if args not in kept:
            start = len(_read)
            value = function(*args)
            kept[args] = (value, _read[start:])
        else:
            _read.extend(kept[args][1])
        return kept[args][0]

    return call


def begin() -> None:
    """Forget what a previous series read; one that failed half-way must not lend its files to the next."""
    _read.clear()


def attempted(indicator_id: str, error: object = None) -> None:
    """Whether the series could be read in this run, and if not, why."""
    log = json.loads(ATTEMPTS.read_text(encoding="utf-8")) if ATTEMPTS.exists() else {}
    at = datetime.now(ZoneInfo("Asia/Tokyo")).isoformat(timespec="seconds")
    log[indicator_id] = {"at": at, "ok": error is None, **({"reason": str(error)[:300] or type(error).__name__} if error is not None else {})}
    ATTEMPTS.parent.mkdir(parents=True, exist_ok=True)
    ATTEMPTS.write_text(json.dumps(log, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def record(indicator_id: str, published_on: str | None = None) -> None:
    digests = list(dict.fromkeys(_read))
    if not digests:
        raise SystemExit(f"{indicator_id}: no source file was noted")
    # One file keeps its own hash, so it can be checked with sha256sum; several are hashed together, in reading order.
    digest = digests[0] if len(digests) == 1 else hashlib.sha256("\n".join(digests).encode()).hexdigest()
    log = json.loads(PATH.read_text(encoding="utf-8")) if PATH.exists() else {}
    log[indicator_id] = {
        "fetchedAt": datetime.now(ZoneInfo("Asia/Tokyo")).isoformat(timespec="seconds"),
        "files": len(digests),
        "sha256": digest,
        **({"publishedOn": published_on} if published_on else {}),
    }
    PATH.write_text(json.dumps(dict(sorted(log.items())), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
