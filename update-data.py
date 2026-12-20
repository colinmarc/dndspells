#!/usr/bin/env python3

import json
import urllib.request
from pathlib import Path

BASE = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data"
ROOT = Path(__file__).parent
DATA = ROOT / "data"
IDS = ROOT / "spell-ids.json"

CLASSES = ["artificer", "bard", "cleric", "druid", "paladin", "ranger", "sorcerer", "warlock", "wizard"]


def fetch(path):
    print(f"fetching {path}")
    with urllib.request.urlopen(f"{BASE}/{path}") as resp:
        body = resp.read()
    out = DATA / path
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(body)
    return json.loads(body)


def main():
    spell_index = fetch("spells/index.json")
    fetch("spells/sources.json")
    spells = []
    for filename in spell_index.values():
        spells += fetch(f"spells/{filename}")["spell"]

    class_index = fetch("class/index.json")
    for c in CLASSES:
        fetch(f"class/{class_index[c]}")

    ids = json.loads(IDS.read_text()) if IDS.exists() else []
    new = sorted({f"{sp['name']}|{sp['source']}" for sp in spells} - set(ids))
    ids += new

    IDS.write_text("[\n" + ",\n".join(json.dumps(k) for k in ids) + "\n]\n")
    print(f"{len(spells)} spells, {len(new)} new IDs, {len(ids)} total IDs")


if __name__ == "__main__":
    main()
