"""Kecilkan GeoJSON untuk webgis: bulatkan koordinat ke 6 desimal (~0,1 m),
buang properti yang tidak dipakai, dan tulis tanpa spasi.

Pemakaian:
    python optimasi_geojson.py data/jalan_kotajogja.geojson
    python optimasi_geojson.py data/batas_kelurahan.geojson --jenis kelurahan

Hasil: <nama>.min.geojson di folder yang sama. Aslinya tidak diubah.
Cek hasilnya di peta, lalu ganti URL di jalan.js bila sudah yakin.
"""
import argparse, json, os

PROPERTI = {
    "jalan": ["ID", "NAMA_JLN", "JNS_JLN", "MSKMNTRN", "PANJANG_M", "KAPASITAS", "PERKERASAN", "ARAH"],
    "kelurahan": ["NAMOBJ", "WADMKC"],
}

def bulatkan(koordinat, desimal=6):
    if isinstance(koordinat[0], (int, float)):
        return [round(v, desimal) for v in koordinat[:2]]  # buang Z jika ada
    return [bulatkan(k, desimal) for k in koordinat]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("berkas")
    ap.add_argument("--jenis", choices=PROPERTI, default="jalan")
    args = ap.parse_args()

    with open(args.berkas, encoding="utf-8") as f:
        data = json.load(f)

    # Cocokkan nama properti tanpa peduli huruf besar/kecil (ID atau id)
    kunci = PROPERTI[args.jenis]
    for fitur in data["features"]:
        asal = {k.upper(): v for k, v in (fitur.get("properties") or {}).items()}
        fitur["properties"] = {k: asal[k] for k in kunci if k in asal}
        fitur["geometry"]["coordinates"] = bulatkan(fitur["geometry"]["coordinates"])
    data.pop("crs", None)

    keluar = os.path.splitext(args.berkas)[0] + ".min.geojson"
    with open(keluar, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))

    a, b = os.path.getsize(args.berkas), os.path.getsize(keluar)
    print(f"{args.berkas}: {a/1e6:.2f} MB -> {keluar}: {b/1e6:.2f} MB ({100 - 100*b/a:.0f}% lebih kecil)")

if __name__ == "__main__":
    main()
