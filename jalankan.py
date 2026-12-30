"""Menyalakan FireGuard Intelligence di laptop lalu membuka browser."""
import os
import secrets
import socket
import sys
import threading
import time
import webbrowser
from pathlib import Path

BACKEND = Path(__file__).resolve().parent / "backend"
ENV = BACKEND / ".env"
EMAIL = "admin@fireguard.local"


def siapkan_env():
    """Membuat backend/.env sekali saja, dengan kunci acak. Login dan unduhan mati dulu."""
    if ENV.exists():
        return
    sandi = f"{secrets.token_urlsafe(9)}7a"
    ENV.write_text(f"# Berkas rahasia. Jangan dibagikan.\nENVIRONMENT=development\nAUTH_MODE=local\nSECRET_KEY={secrets.token_hex(32)}\nADMIN_EMAIL={EMAIL}\nADMIN_PASSWORD={sandi}\n\n# Ganti false menjadi true untuk menyalakan login admin dan fitur unduhan.\nACCOUNTS_ENABLED=false\nDOWNLOADS_ENABLED=false\n\n# Tempel MAP_KEY NASA FIRMS setelah tanda sama dengan, lalu jalankan ulang.\nFIRMS_MAP_KEY=\n", encoding="utf-8")


def baca(kunci):
    for b in ENV.read_text(encoding="utf-8-sig").splitlines():
        if b.startswith(kunci + "="):
            return b.split("=", 1)[1].strip()
    return ""


def port_kosong(mulai=8000):
    for p in range(mulai, mulai + 50):
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", p)) != 0:
                return p
    raise SystemExit("Tidak ada port kosong antara 8000 dan 8049.")


def buka(port):
    for _ in range(360):
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", port)) == 0:
                webbrowser.open(f"http://127.0.0.1:{port}")
                return
        time.sleep(0.5)


if __name__ == "__main__":
    siapkan_env()
    os.chdir(BACKEND)
    sys.path.insert(0, str(BACKEND))
    port = port_kosong()
    print(f"\nFireGuard Intelligence: http://127.0.0.1:{port}")
    print("Pertama kali jalan, data dimuat dulu sekitar 10 sampai 60 detik.")
    if baca("ACCOUNTS_ENABLED").lower() in ("true", "1", "yes", "on") and baca("AUTH_MODE") != "supabase":
        print(f"\nMasuk sebagai admin\n  Email      : {baca('ADMIN_EMAIL') or EMAIL}\n  Kata sandi : {baca('ADMIN_PASSWORD')}")
    print("\nTutup jendela ini untuk mematikannya.\n")
    if "--tanpa-browser" not in sys.argv:
        threading.Thread(target=buka, args=(port,), daemon=True).start()
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=port, log_level="warning")
