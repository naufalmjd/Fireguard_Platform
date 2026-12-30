"""Memasang hasil notebook Colab yang baru ke aplikasi.

Cara pakai: taruh fireguard_ekspor.zip di folder ini, tutup server, lalu jalankan
    python perbarui_data.py            mencari ZIP terbaru di folder ini dan di folder Downloads
    python perbarui_data.py nama.zip   memakai berkas tertentu
"""
import json
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from datetime import datetime
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

AKAR = Path(__file__).resolve().parent
BACKEND = AKAR / "backend"
ART = BACKEND / "artifacts"
PETA = {
    "manifest.json": "manifest.json", "metrik/evaluasi.json": "metrics/evaluasi.json", "gambar/cnn_contoh.png": "images/cnn_samples.png",
    **{f"data/{n}": f"data/{n}" for n in ("anomali.parquet", "hotspot_terkini_klaster.parquet", "panel_fitur.parquet", "prediksi_uji.parquet",
                                          "risiko_terbaru.parquet", "sel_sampel.parquet", "registri_dataset.csv")},
    **{f"model/{n}": f"model/{n}" for n in ("rf_risiko.joblib", "xgb_tingkat_risiko.json", "iforest_anomali.joblib", "skema.json")},
}
OPSIONAL = {"gambar/cnn_contoh.png"}


def berhenti(pesan):
    raise SystemExit("\n" + pesan)


def cari_zip():
    if len(sys.argv) > 1:
        p = Path(sys.argv[1]).expanduser()
        return p if p.exists() else berhenti(f"{p} tidak ditemukan.")
    ada = [p for d in (AKAR, Path.home() / "Downloads") if d.exists() for p in d.glob("fireguard_ekspor*.zip")]
    if not ada:
        berhenti("fireguard_ekspor.zip tidak ditemukan. Taruh berkas itu di folder ini.")
    return max(ada, key=lambda p: p.stat().st_mtime)


def baca(z):
    kurang = [n for n in PETA if n not in z.namelist() and n not in OPSIONAL]
    if kurang:
        berhenti("ZIP ini tidak lengkap, jadi data lama dibiarkan. Yang tidak ada: " + ", ".join(kurang))
    m = json.loads(z.read("metrik/evaluasi.json"))["metrik"]
    wajib = [k for k in ("random_forest", "xgboost", "lstm", "dbscan", "isolation_forest") if k not in m]
    if wajib:
        berhenti("Model berikut tidak terlatih di notebook, jadi data lama dibiarkan: " + ", ".join(wajib))
    return json.loads(z.read("manifest.json")), json.loads(z.read("model/skema.json"))


def samakan_sklearn(butuh):
    """Model tersimpan hanya aman dibuka dengan versi scikit-learn yang sama."""
    try:
        if version("scikit-learn") == butuh:
            return
    except PackageNotFoundError:
        pass
    print(f"Memasang scikit-learn {butuh} agar sama dengan Colab.")
    if subprocess.run([sys.executable, "-m", "pip", "install", "--disable-pip-version-check", "--only-binary", ":all:", f"scikit-learn=={butuh}"]).returncode:
        berhenti("Pemasangan scikit-learn gagal. Periksa internet. Data lama belum diubah.")
    req = BACKEND / "requirements-ml.txt"
    req.write_text(re.sub(r"(?m)^scikit-learn==.*$", f"scikit-learn=={butuh}", req.read_text(encoding="utf-8")), encoding="utf-8")


def main():
    p = cari_zip()
    print("Berkas:", p)
    if not zipfile.is_zipfile(p):
        berhenti("Berkas ini bukan ZIP yang utuh. Unduh ulang dari Colab. Data lama belum diubah.")
    with zipfile.ZipFile(p) as z:
        manifes, skema = baca(z)
        samakan_sklearn(manifes["pustaka"]["scikit_learn"])
        cadangan = AKAR / "cadangan" / datetime.now().strftime("%Y%m%d_%H%M%S")
        cadangan.mkdir(parents=True)
        db = BACKEND / "storage" / "fireguard.db"
        try:
            for f in sorted(db.parent.glob("fireguard.db*"), key=lambda x: len(x.name), reverse=True):
                shutil.move(str(f), str(cadangan / f.name))
        except PermissionError:
            berhenti("Database sedang dipakai. Tutup jendela server, lalu jalankan lagi.")
        shutil.copytree(ART, cadangan / "artifacts")
        with tempfile.TemporaryDirectory() as t:
            for asal, tujuan in PETA.items():
                if asal in z.namelist():
                    (ART / tujuan).parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(z.extract(asal, t), ART / tujuan)
    print("Menghitung faktor terpenting dari model baru.")
    if subprocess.run([sys.executable, str(BACKEND / "prepare_importance.py")]).returncode:
        berhenti(f"Perhitungan gagal. Data lama ada di {cadangan}.")
    print(f"\nSelesai. Sensor {skema.get('sensor', 'MODIS')}, prediksi untuk {manifes['bulan_prediksi']}.")
    print(f"Cadangan data lama: {cadangan}")
    print("Jalankan server seperti biasa. Data baru dimuat saat server menyala.")


if __name__ == "__main__":
    main()
