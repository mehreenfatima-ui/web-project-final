"""Builds tourism.index + tourism_meta.json from your photo gallery.  Run it again whenever you add or change photos.

    python build_index.py

Your photos go in  static/images/  and are described in  gallery.csv  (one row per photo):

    filename,title,category,destination_slug
    hunza-baltit-fort.jpg,Baltit Fort at sunrise,Heritage,hunza-valley
    swat-malam-jabba.jpg,Malam Jabba chairlift,Mountains,swat-valley

destination_slug must be one of the slugs in the app's database (hunza-valley, swat-valley, naran-kaghan, lahore-fort-area,
skardu, murree, neelum-valley, chitral). The packages are read straight from ../server/data/tourism.db, so the package ids the
API returns are the real ones and the website can link to /packages/<id>.
"""
import csv
import json
import sqlite3
import sys
from pathlib import Path

import faiss
import numpy as np
from PIL import Image
from sentence_transformers import SentenceTransformer

BASE = Path(__file__).resolve().parent
IMAGES = BASE / "static" / "images"
CSV_FILE = BASE / "gallery.csv"
DB_FILE = BASE.parent / "server" / "data" / "tourism.db"
MODEL_NAME = "clip-ViT-B-32"


def load_destinations_and_packages():
    if not DB_FILE.exists():
        sys.exit(f"Cannot find the app database at {DB_FILE}. Start the Node server once so it creates it, or fix DB_FILE in this script.")
    con = sqlite3.connect(DB_FILE)
    con.row_factory = sqlite3.Row
    dests = {r["slug"]: dict(r) for r in con.execute("SELECT id, slug, name FROM destinations")}
    by_id = {d["id"]: d for d in dests.values()}
    packages = []
    for r in con.execute("SELECT id, destination_id, title, days, description FROM packages ORDER BY destination_id, days"):
        d = by_id[r["destination_id"]]
        packages.append({
            "package_id": r["id"], "title": r["title"], "days": r["days"], "description": r["description"],
            "destination": d["name"], "destination_slug": d["slug"],
        })
    con.close()
    return dests, packages


def main():
    if not CSV_FILE.exists():
        sys.exit("gallery.csv not found. See the top of this file for its format (filename,title,category,destination_slug).")
    dests, packages = load_destinations_and_packages()

    rows, problems = [], []
    with open(CSV_FILE, newline="", encoding="utf-8-sig") as f:
        for n, row in enumerate(csv.DictReader(f), start=2):
            row = {k.strip(): (v or "").strip() for k, v in row.items() if k}
            path = IMAGES / row.get("filename", "")
            if not row.get("filename") or not path.is_file():
                problems.append(f"line {n}: image '{row.get('filename')}' is not in static/images/")
            elif row.get("destination_slug") not in dests:
                problems.append(f"line {n}: unknown destination_slug '{row.get('destination_slug')}' (use one of: {', '.join(dests)})")
            else:
                rows.append((row, path))
    if problems:
        sys.exit("Fix these in gallery.csv first:\n  " + "\n  ".join(problems))
    if not rows:
        sys.exit("gallery.csv has no photos yet.")

    print(f"Loading {MODEL_NAME} (first run downloads about 600 MB)...")
    model = SentenceTransformer(MODEL_NAME, device="cpu")

    vectors, records = [], []
    for i, (row, path) in enumerate(rows, start=1):
        with Image.open(path) as im:
            vec = model.encode([im.convert("RGB")], normalize_embeddings=True)[0]
        vectors.append(vec)
        d = dests[row["destination_slug"]]
        records.append({
            "path": f"static/images/{path.name}",
            "title": row.get("title") or path.stem,
            "category": row.get("category") or "General",
            "destination": d["name"],
            "destination_slug": d["slug"],
            "package_ids": [p["package_id"] for p in packages if p["destination_slug"] == d["slug"]],
        })
        print(f"  [{i}/{len(rows)}] {path.name}")

    matrix = np.asarray(vectors, dtype="float32")
    faiss.normalize_L2(matrix)
    index = faiss.IndexFlatIP(matrix.shape[1])   # inner product on unit vectors = cosine similarity
    index.add(matrix)
    faiss.write_index(index, str(BASE / "tourism.index"))
    (BASE / "tourism_meta.json").write_text(json.dumps({"records": records, "packages": packages}, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Done: {len(records)} photos, {len(packages)} packages. Now run:  uvicorn main:app --reload --port 8000")


if __name__ == "__main__":
    main()
