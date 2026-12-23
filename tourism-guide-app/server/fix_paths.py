import json
import os

with open("tourism_meta.json", "r", encoding="utf-8") as f:
    data = json.load(f)

missing_files = []
updated_count = 0

def fix_entry(item):
    global updated_count
    if isinstance(item, dict):
        old_path = item.get("path", "")
        if old_path:
            filename = os.path.basename(old_path)
            item["filename"] = filename
            item["image_url"] = f"http://127.0.0{filename}"
            updated_count += 1

            if not os.path.exists(os.path.join("images", filename)):
                missing_files.append(filename)
    return item

# Update both 'records' and 'packages' if they contain paths
if isinstance(data, dict):
    for key in ["records", "packages"]:
        if key in data and isinstance(data[key], list):
            data[key] = [fix_entry(item) for item in data[key]]

with open("tourism_meta.json", "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2, ensure_ascii=False)

print(f"Done! Updated {updated_count} entries.")
if missing_files:
    print(f"Warning: {len(missing_files)} images were not found in server/images/:")
    print(missing_files[:5])
else:
    print("Success! Every single image matched a file in server/images/.")
