"""Download free 3D assets for Anekbit Studio onto the E: studio drive.

  python asset_get.py blenderkit    # free BlenderKit models (royalty-free / CC0 only), list below
  python asset_get.py polyhaven     # curated Poly Haven models, textures, HDRIs (all CC0)

Every download is recorded in <studio>/assets/CREDITS.csv (name, author, licence, source) so credits are never lost.
Already-downloaded items are skipped, so it is safe to run again.
"""
import csv
import json
import os
import sys
import urllib.parse
import urllib.request
import uuid

STUDIO = r"E:\Anekbit-Studio"
ASSETS = os.path.join(STUDIO, "assets")
UA = {"User-Agent": "anekbit-studio-asset-get/1.0"}
OK_LICENCES = {"royalty_free", "cc_zero"}
BRANDS = ("logitech", "corsair", "razer", "asus", "rog ", "msi", "nzxt", "hyperx", "steelseries", "alienware",
          "playstation", "ps5", "xbox", "nintendo", "apple", "iphone", "samsung", "sony", "nvidia", "geforce",
          "herman", "hm ", "ikea", "secretlab", "dxracer", "dell", "lenovo", "hp ", "acer", "benq", "lg ")

# key -> asset_base_id (hand-picked) or a search query (best free, logo-free hit)
BLENDERKIT = {   # hand-picked by id: free, royalty-free/CC0, no big brand logos, no real people
    "phone_android": "a6d503d4-f7ca-4bab-b310-98fd5ef6fb24",     # Generic Smartphone Obsidian Black (no maker logo)
    "pc_case": "f12815dc-6013-494e-b748-353fe5ad92a7",           # Gaming Computer Case
    "mouse": "66f55354-2b1f-4707-8846-edac0e0be62f",             # Gaming Mouse
    "headset": "4c30f6bc-ac15-4df4-a05f-1a163ab62013",           # Senzer SG500
    "headset_stand": "16e04b0a-d0e8-4855-9140-9705d9902496",     # Generic Headset with Stand Black
    "headphone_stand": "2f18e5ae-e3f8-4cc9-8d40-7227f02b7c2f",   # Headphone Stand Aluminum
    "chair_office": "5d54f3aa-32f2-483b-855f-952b0a375f38",      # Office chair black
    "chair_gaming": "eeb13223-8e2a-4556-9175-91b5347bc08b",      # Gaming chair
    "character_luke": "102eb4d4-c0dc-4c9e-acf2-5787ca1e06c4",    # Luke (realistic man holding a phone)
    "monitor_ultrawide": "f99a717a-7c63-4f05-9e63-56dae0d42f28", # Curved Ultrawide monitor Black
    "office_setup": "fefe2a0f-3763-4019-95bb-40e6d2ec1bca",      # Complete Office Workplace Setup (parts kit)
    "microphone": "a992570c-9857-4752-ad80-462485c6d3c2",        # Large diaphragm studio microphone
    "speakers": "3fc7d90d-45b0-4402-8e34-5ba9fc445ba8",          # Studio HD Monitors Black Pearl
    "gamepad": "c6406ab2-b8fc-4299-94f8-855cb102ca1d",           # Gamepad
    "desk": "df744fc8-20ce-41ef-9495-25d0f7727fdf",          # Office desk
    "wall_art": "aa6d2662-e91d-4381-800b-cd0667c3ee1d",          # Vectorial Painting Wall Art/Canvas Frame
    "painting": "0ac07fc8-e513-4e06-a4a3-dfee4d8b9590",          # Painting with frame
    "blinds": "ffb7015e-e77f-4d37-8765-210959f4385c",            # Procedural Blinds
    "wall_shelf": "91dafe21-8b6e-47bc-89bd-c3fb7e3712ef",         # Decor Shelf
    "floor_lamp": "0318ccab-565c-4169-ad40-0001f537aba2",          # Oslo Floor Lamp
    "plant_small": "82617122-e368-4bda-97c7-a2ca03048a88",         # Potted Plant 04
    "router": "827a0343-c791-4873-a81d-05794f3a1f53",              # Sfi Fi WiFi Router
    "acoustic_panels": "5b830cee-fe80-45c6-8fe0-e739a108d158",     # Foam Soundproof Wall Panels
    "beanbag": "7558114c-0835-4bb4-a2ee-9f043878d612",             # Bean Bag sofa and side table
}

POLYHAVEN = {
    "hdris": ["brown_photostudio_02", "studio_small_09", "studio_small_08", "small_empty_room_1",
              "photo_studio_loft_hall", "artist_workshop", "lebombo", "christmas_photo_studio_04"],
    "textures": ["brown_planks_05", "brushed_concrete", "wood_floor_deck", "laminate_floor_02", "dark_wood",
                 "concrete_wall_008", "plastered_wall_04", "painted_plaster_wall", "fabric_pattern_07",
                 "denim_fabric", "leather_red_02", "carpet_floor", "black_painted_planks", "oak_veneer_01",
                 "metal_plate", "rough_plasterbrick_05", "white_plaster_02", "dirty_carpet", "velour_velvet",
                 "rubber_tiles"],
    "models": ["potted_plant_02", "potted_plant_04", "steel_frame_shelves_02", "decorative_book_set_01",
               "gamepad", "standing_picture_frame_01", "desk_lamp_arm_01", "book_encyclopedia_set_01",
               "ceramic_vase_01", "camera_01", "headphones", "wooden_display_shelves_01", "mug",
               "cardboard_box_01", "ottoman_01", "modern_coffee_table_01", "industrial_wall_lamp",
               "rubber_duck_toy", "tabletop_radio_vintage", "alarm_clock_01", "Sofa_01", "throw_pillows_01",
               "wall_shelf_01", "street_rat", "WoodenTable_01", "ArmChair_01", "pachira_aquatica_01"],
}


def get_json(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.load(r)


def fetch(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return False
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + ".part"
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r, open(tmp, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    os.replace(tmp, dest)
    return True


def credit(row):
    path = os.path.join(ASSETS, "CREDITS.csv")
    new = not os.path.exists(path)
    rows = []
    if not new:
        with open(path, newline="", encoding="utf-8") as f:
            rows = [r for r in csv.DictReader(f) if r["local"] != row["local"]]
    rows.append(row)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["source", "key", "name", "author", "licence", "url", "local"])
        w.writeheader()
        w.writerows(rows)


def bk_search(q):
    url = "https://www.blenderkit.com/api/v1/search/?" + urllib.parse.urlencode({"query": q, "page_size": 30})
    return get_json(url).get("results", [])


def blenderkit():
    for key, ref in BLENDERKIT.items():
        try:
            if "-" in ref and len(ref) == 36:
                hits = bk_search(f"asset_base_id:{ref}")
            else:
                hits = [h for h in bk_search(f"{ref} asset_type:model is_free:true order:-score")
                        if h.get("isFree") and h.get("license") in OK_LICENCES
                        and not any(b in (" " + h["name"].lower() + " ") for b in BRANDS)]
            if not hits:
                print(f"[bk] {key}: nothing suitable for {ref!r}")
                continue
            h = hits[0]
            files = {f["fileType"]: f["downloadUrl"] for f in h.get("files", [])}
            ftype = next((t for t in ("resolution_2K", "blend") if t in files), None)
            if not ftype:
                print(f"[bk] {key}: no blend file")
                continue
            dest = os.path.join(ASSETS, "blenderkit", key, f"{key}.blend")
            info = get_json(files[ftype] + "?" + urllib.parse.urlencode({"scene_uuid": str(uuid.uuid4())}))
            got = fetch(info["filePath"], dest)
            author = (h.get("author") or {}).get("fullName", "")
            credit({"source": "BlenderKit", "key": key, "name": h["name"], "author": author,
                    "licence": h.get("license"), "url": f"https://www.blenderkit.com/asset-gallery-detail/{h['id']}/",
                    "local": dest})
            print(f"[bk] {key}: {h['name']} ({h.get('license')}) {'downloaded' if got else 'already here'}"
                  f" {os.path.getsize(dest) // 1024} KB")
        except Exception as e:  # keep going; report at the end
            print(f"[bk] {key}: FAILED {e}")


def polyhaven(res="2k"):
    kinds = {"hdris": "hdri", "textures": "textures", "models": "models"}
    for group, ids in POLYHAVEN.items():
        for aid in ids:
            try:
                files = get_json(f"https://api.polyhaven.com/files/{aid}")
                folder = os.path.join(ASSETS, "polyhaven", kinds[group], aid)
                n = 0
                if group == "hdris":
                    f = files["hdri"][res]["hdr"]
                    n += fetch(f["url"], os.path.join(folder, f"{aid}_{res}.hdr"))
                elif group == "textures":
                    for m in ("Diffuse", "nor_gl", "Rough", "Displacement", "AO"):
                        if m in files and res in files[m]:
                            f = files[m][res].get("jpg") or files[m][res].get("png")
                            n += fetch(f["url"], os.path.join(folder, os.path.basename(f["url"])))
                else:
                    b = files["blend"][res]["blend"]
                    n += fetch(b["url"], os.path.join(folder, f"{aid}_{res}.blend"))
                    for rel, inc in b.get("include", {}).items():
                        n += fetch(inc["url"], os.path.join(folder, rel))
                credit({"source": "Poly Haven", "key": aid, "name": aid, "author": "Poly Haven", "licence": "CC0",
                        "url": f"https://polyhaven.com/a/{aid}", "local": folder})
                print(f"[ph] {group}/{aid}: {n} new file(s)")
            except Exception as e:
                print(f"[ph] {group}/{aid}: FAILED {e}")


if __name__ == "__main__":
    which = sys.argv[1:] or ["blenderkit", "polyhaven"]
    if "blenderkit" in which:
        blenderkit()
    if "polyhaven" in which:
        polyhaven()
    print("DONE")
