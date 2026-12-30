"""Permutation importance of the Random Forest on held-out data (2024 onwards). Run after replacing the model."""
import json
from pathlib import Path
import joblib
import pandas as pd
from sklearn.inspection import permutation_importance

A = Path(__file__).parent / "artifacts"
F = json.loads((A / "model/skema.json").read_text(encoding="utf-8"))["fitur_tabular"]
u = pd.read_parquet(A / "data/prediksi_uji.parquet")
u = u.sample(min(6000, len(u)), random_state=42)
r = permutation_importance(joblib.load(A / "model/rf_risiko.joblib"), u[F], u.y_ada.astype(int), scoring="roc_auc", n_repeats=8, random_state=42)
json.dump(dict(method="Permutation importance, drop in ROC-AUC", rows=len(u), repeats=8,
               values=[dict(feature=f, mean=round(float(m), 6), std=round(float(s), 6)) for f, m, s in zip(F, r.importances_mean, r.importances_std)]),
          open(A / "metrics/feature_importance.json", "w"), indent=1)
