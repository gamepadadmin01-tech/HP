"""Free stock clips from Mixkit into E:\\Anekbit-Studio\\assets\\stock.  python -I stock_get.py <id-slug> ...
Keeps a clip only when its own page says "Stock Video Free License" (commercial use OK); "Restricted" ones are refused.
Every clip is logged in stock/CREDITS.csv with its page and licence."""
import csv, os, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
OUT = r"E:\Anekbit-Studio\assets\stock"; os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0"}
def get(u, t=60): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=t)
def one(slug):
    page = f"https://mixkit.co/free-stock-video/{slug}/"; num = slug.rsplit("-", 1)[1]
    try:
        h = get(page).read().decode("utf-8", "ignore")
        main = h.split("Related", 1)[0]
        lic = sorted(set(re.findall(r'data-license="(video\w+)"', main))) or sorted(set(re.findall(r"Stock Video (?:Free|Restricted) License", main)))
        if not lic or any("estricted" in x for x in lic): return slug, "REFUSED " + str(lic), None
        dst = os.path.join(OUT, slug + ".mp4")
        if not os.path.exists(dst):
            urls = [f"https://assets.mixkit.co/videos/{num}/{num}-{q}.mp4" for q in ("2160", "1440", "1080", "720")]
            for u in urls:
                try:
                    with get(u, 90) as r, open(dst + ".part", "wb") as f:
                        while (b := r.read(1 << 20)): f.write(b)
                    os.replace(dst + ".part", dst); break
                except urllib.error.HTTPError: continue
            else: return slug, "no file", None
        return slug, f"ok {os.path.getsize(dst)/1e6:.0f} MB {lic}", (slug, page, "Mixkit Stock Video Free License")
    except Exception as e: return slug, f"ERR {e}", None
if __name__ == "__main__":
    csvp = os.path.join(OUT, "CREDITS.csv"); have = set()
    if os.path.exists(csvp): have = {r[0] for r in csv.reader(open(csvp, encoding="utf-8"))}
    with ThreadPoolExecutor(3) as ex, open(csvp, "a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        for s, msg, row in ex.map(one, sys.argv[1:]):
            print(s, msg, flush=True)
            if row and s not in have: w.writerow(row)
