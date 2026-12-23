import io
import json
import os
import faiss
import numpy as np
from PIL import Image
from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sentence_transformers import SentenceTransformer

app = FastAPI(title="Pakistan Tourism Visual Search API")

# Allow your local frontend (React, HTML, Flutter, etc.) to call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Restrict to your actual domain when deploying
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve local gallery images at http://localhost:8000/images/<filename>
if os.path.exists("static/images"):
    app.mount("/images", StaticFiles(directory="static/images"), name="images")

# Load model, index, and metadata once on startup
model = SentenceTransformer("clip-ViT-B-32", device="cpu")
index = faiss.read_index("tourism.index")

with open("tourism_meta.json", "r", encoding="utf-8") as f:
    meta_data = json.load(f)

records = meta_data["records"]
pkg_lookup = {p["package_id"]: p for p in meta_data["packages"]}

@app.post("/search-by-image")
async def search_by_image(file: UploadFile = File(...), top_k: int = 6):
    contents = await file.read()
    q_img = Image.open(io.BytesIO(contents)).convert("RGB")

    q_emb = model.encode([q_img]).astype("float32")
    faiss.normalize_L2(q_emb)
    scores, indices = index.search(q_emb, top_k)

    visual_matches = []
    destinations = []
    package_ids = []

    for score, idx in zip(scores[0], indices[0]):
        if idx < 0:
            continue
        rec = records[idx]
        filename = os.path.basename(rec["path"])

        visual_matches.append({
            "title": rec["title"],
            "category": rec["category"],
            "destination": rec["destination"],
            "image_url": f"/images/{filename}",
            "score": round(float(score), 3)
        })

        if rec["destination"] not in destinations:
            destinations.append(rec["destination"])
        for pid in rec.get("package_ids", []):
            if pid not in package_ids:
                package_ids.append(pid)

    recommended_packages = [pkg_lookup[pid] for pid in package_ids if pid in pkg_lookup]

    return {
        "related_destinations": destinations,
        "recommended_packages": recommended_packages,
        "visual_matches": visual_matches
    }
