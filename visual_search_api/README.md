# Visual search API (Python)

Upload a photo, get look-alike photos from your gallery, plus the destinations and packages they belong to.

## Folder
    visual_search_api/
      main.py            the API (POST /search-by-image, GET /health)
      build_index.py     turns your gallery into tourism.index + tourism_meta.json
      gallery.csv        one row per photo: filename,title,category,destination_slug
      requirements.txt
      static/images/     YOUR gallery photos (served at /images/<filename>)

## One-time setup (VS Code terminal, inside visual_search_api/)
    python -m venv venv
    venv\Scripts\activate            (Mac/Linux: source venv/bin/activate)
    pip install -r requirements.txt

## Build the index (again whenever the gallery changes)
1. Copy your photos into `static/images/`.
2. List them in `gallery.csv` (see the top of `build_index.py`).
3. `python build_index.py`  (first run downloads the CLIP model, about 600 MB)

## Run
    uvicorn main:app --reload --port 8000
Open http://127.0.0.1:8000/docs, expand POST /search-by-image, click Try it out, upload a photo.

## Connect the website
In `client/.env` add:   VITE_VISUAL_SEARCH_URL=http://127.0.0.1:8000
Restart `npm run dev`. On the Picture search page a "Search our photo gallery" button appears after you add a picture.
When you deploy, set `ALLOWED_ORIGINS` to your website address instead of allowing everyone.
