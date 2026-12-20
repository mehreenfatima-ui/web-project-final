import os
import json
import faiss
from PIL import Image
from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sentence_transformers import SentenceTransformer

app = FastAPI()

# Allow your Claude frontend (and Node server) to call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve local photos from server/images/
os.makedirs("images", exist_ok=True)
app.mount("/images", StaticFiles(directory="images"), name="images")

# Load CLIP model, FAISS index, and tourism_meta.json
model = SentenceTransformer("clip-ViT-B-32")
index = faiss.read_index("tourism.index")

with open("tourism_meta.json", "r", encoding="utf-8") as f:
    meta = json.load(f)

records = meta.get("records", [])
packages = meta.get("packages", [])

# Build a quick lookup map for packages (handles dict or list formats)
package_map = {}
if isinstance(packages, dict):
    package_map = packages
elif isinstance(packages, list):
    for pkg in packages:
        if isinstance(pkg, dict) and "id" in pkg:
            package_map[pkg["id"]] = pkg

@app.get("/")
def health_check():
    return {
        "status": "Python Visual Search API is running",
        "indexed_vectors": index.ntotal,
        "total_records": len(records)
    }

@app.post("/search")
async def search_by_image(file: UploadFile = File(...), top_k: int = 6):
    img = Image.open(file.file).convert("RGB")
    
    # Encode and normalize query image
    query_emb = model.encode([img]).astype("float32")
    faiss.normalize_L2(query_emb)
    
    # Search FAISS index
    scores, indices = index.search(query_emb, top_k)
    
    results = []
    for score, idx in zip(scores[0], indices[0]):
        if idx == -1 or idx >= len(records):
            continue
            
        item = records[idx].copy()
        filename = os.path.basename(item.get("filename") or item.get("path", ""))
        item["image_url"] = f"http://127.0.0{filename}"
        item["score"] = round(float(score), 3)
        
        # Attach full package details if package_ids exist
        matched_packages = [
            package_map[pid] for pid in item.get("package_ids", []) if pid in package_map
        ]
        item["packages"] = matched_packages
        results.append(item)
        
    return {"results": results}
