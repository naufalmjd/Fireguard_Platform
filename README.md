# FireGuard Intelligence

Platform pemantauan dan prediksi kebakaran hutan global.

| Bagian | Teknologi |
|---|---|
| Frontend | React, Vite, TypeScript, Tailwind CSS, Radix, ECharts, MapLibre, deck.gl, Three.js |
| Backend | FastAPI, SQLAlchemy, Pydantic, WebSocket |
| Model | Random Forest, XGBoost, DBSCAN di server. CNN, LSTM, Isolation Forest sebagai hasil Colab |
| Database | SQLite di laptop. Supabase PostgreSQL dan PostGIS di produksi |

Pengguna Windows dapat langsung menjalankan `jalankan.bat` (atau `python jalankan.py`). Panduan deployment produksi tersedia di [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Pengembangan

```bash
cd backend && pip install -r requirements.txt -r requirements-ml.txt pytest
uvicorn app.main:app --reload          # http://127.0.0.1:8000/api/docs
pytest                                 # 16 uji API

cd frontend && npm ci
npm run dev                            # http://localhost:5173, meneruskan /api ke port 8000
npm run typecheck && npm run build
```

`API_URL` mengubah alamat backend untuk mode pengembangan. `TEST_DATABASE_URL` menjalankan uji pada PostgreSQL.

## Diagram

Sumbernya ada di `docs/diagrams` (PlantUML dan Mermaid). ERD dibuat dari berkas migrasi. Bangun ulang dengan `python docs/diagrams/build.py FOLDER_YANG_BERISI_MERMAID`.
