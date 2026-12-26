#!/usr/bin/env python3
"""Orange Track RSS feed'inde görseli çıkan Track araçlarına görsel ekler (site sahibinin izniyle, Ali'nin aktardığı).
   Yalnızca dosya adı Track verisindekiyle birebir aynı olanlar alınır. Engel / bot kontrolü çıkarsa atlanır, aşılmaz.
   Kullanım: python3 track_feed.py out   (out/hwc.json okunur; out/img ve out/track-img.json yazılır)"""
import io, json, os, re, sys, time, urllib.request
import numpy as np, cv2
from PIL import Image, ImageOps

FEED = "https://orangetrackdiecast.com/feed/"
SITE = "https://collection.alibabaterminal.com/data/track-img.json"   # sitede zaten olanlar
UA = "AliBabaCollectionBot/1.0 (+https://collection.alibabaterminal.com)"
RE_IMG = re.compile(r"https://orangetrackdiecast\.com/wp-content/uploads/[^\s\"'<>?]+\.(?:jpe?g|png|webp)", re.I)

def al(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": UA}), timeout=40) as r:
        return r.read(10_000_000)

def anahtar(u):
    return u.split("?")[0].rsplit("/", 1)[-1].rsplit(".", 1)[0].lower()

def adaylar(feed, veri, var):
    """Feed'de geçen, Track listesinde olan ve henüz görseli olmayan {anahtar: adres}."""
    iste = {anahtar(x["i"]) for l in veri["y"].values() for x in l if x.get("i")} - set(var)
    iste = {k for k in iste if re.fullmatch(r"[a-z0-9_-]+", k)}
    return {anahtar(u): u for u in RE_IMG.findall(feed) if anahtar(u) in iste}

def kes(im):
    """Kenardan başlayan beyaz zemini şeffaflaştırır; fotoğraf zeminli görsellere dokunmaz."""
    a = np.array(im.convert("RGB"))
    kenar = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    if (kenar.min(axis=1) >= 245).mean() < 0.9:
        return im.convert("RGBA")
    beyaz = (a.min(axis=2) >= 250).astype(np.uint8)
    beyaz = cv2.copyMakeBorder(beyaz, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=1)
    _, etiket = cv2.connectedComponents(beyaz, connectivity=4)
    on = (etiket[1:-1, 1:-1] != etiket[0, 0]).astype(np.uint8)
    on = cv2.erode(on, np.ones((3, 3), np.uint8))
    alfa = cv2.GaussianBlur(on * 255, (0, 0), 0.8)
    out = Image.fromarray(np.dstack([a, alfa]), "RGBA")
    return out.crop(out.getbbox())

def oku(f, yoksa):
    try:
        return json.load(open(f))
    except Exception:
        return yoksa

def kaydet(out, k, im):
    buyuk = im.copy(); buyuk.thumbnail((1100, 1100), Image.LANCZOS)
    buyuk.save(os.path.join(out, "img", k + ".webp"), quality=86, method=5)
    kucuk = im.copy(); kucuk.thumbnail((384, 384), Image.LANCZOS)
    tuval = Image.new("RGBA", (400, 400), (0, 0, 0, 0))
    tuval.paste(kucuk, ((400 - kucuk.width) // 2, (400 - kucuk.height) // 2), kucuk)
    tuval.save(os.path.join(out, "img/t", k + ".webp"), quality=86, method=5)

def durum_yaz(out, **d):
    """Panelin okuduğu son feed denemesi."""
    json.dump({"t": int(time.time() * 1000), **d}, open(os.path.join(out, "feed-durum.json"), "w"), ensure_ascii=False)

def main(out):
    os.makedirs(os.path.join(out, "img/t"), exist_ok=True)
    liste = os.path.join(out, "track-img.json")
    var = oku(liste, [])
    json.dump(var, open(liste, "w"))
    try:
        feed = al(FEED).decode("utf-8", "replace")
        if "<rss" not in feed[:2000]:
            raise ValueError("feed yerine başka sayfa geldi")
    except Exception as e:
        print("Feed alınamadı, atlandı:", e)
        durum_yaz(out, tamam=False, hata=str(e)[:120], alinan=0, alinamayan=[]); return
    try:
        sitede = json.loads(al(SITE))
    except Exception as e:
        print("Sitedeki liste okunamadı:", e); sitede = []
    bul = adaylar(feed, oku(os.path.join(out, "hwc.json"), {"y": {}}), var + sitede)
    olmadi = []
    for k, u in bul.items():
        try:
            im = Image.open(io.BytesIO(al(u)))
            kaydet(out, k, kes(ImageOps.exif_transpose(im)))
            var.append(k)
            print("alındı:", k)
        except Exception as e:
            print("alınamadı, atlandı:", k, e)
            olmadi.append({"k": k, "hata": str(e)[:80]})
    json.dump(sorted(var), open(liste, "w"))
    durum_yaz(out, tamam=True, alinan=len(bul) - len(olmadi), alinamayan=olmadi)
    print("yeni:", len(bul), "toplam:", len(var))

if __name__ == "__main__":
    main(sys.argv[1])
