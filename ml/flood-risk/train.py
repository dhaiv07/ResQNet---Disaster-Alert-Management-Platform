"""Research baseline: train only on independently verified district-day labels.
Features must be available before the prediction cutoff. No synthetic labels.
"""
import argparse, json
from pathlib import Path
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import average_precision_score, roc_auc_score, brier_score_loss, precision_score, recall_score
import joblib

FEATURES = ["rain_24h_mm", "rain_72h_mm", "rain_7d_mm", "soil_moisture", "river_discharge_m3s"]
def main():
    p = argparse.ArgumentParser()
    p.add_argument("csv")
    p.add_argument("--output", default="risk-artifacts")
    a = p.parse_args()
    d = pd.read_csv(a.csv)
    required = ["district", "cutoff", "flood_next_24h", "label_source"] + FEATURES
    if not set(required).issubset(d.columns):
        raise ValueError("Missing required columns: " + str(set(required)-set(d.columns)))
    d = d[required].copy()
    d["cutoff"] = pd.to_datetime(d.cutoff, utc=True, errors="raise")
    if d.isna().any().any() or d.duplicated(["district","cutoff"]).any():
        raise ValueError("Missing values or duplicate district-day records")
    if not d.flood_next_24h.isin([0,1]).all() or not d.label_source.str.strip().ne("").all():
        raise ValueError("Verified binary labels and provenance required")
    import numpy as np
    if not np.isfinite(d[FEATURES].to_numpy(dtype=float)).all() or (d[FEATURES] < 0).any().any() or (d.soil_moisture > 1).any():
        raise ValueError("Invalid environmental features")
    dates = sorted(d.cutoff.unique())
    if len(dates) < 30:
        raise ValueError("Insufficient temporal coverage")
    split = dates[int(len(dates)*.8)]
    train = d[d.cutoff < split - pd.Timedelta(days=1)]
    test = d[d.cutoff >= split]
    if any(x.flood_next_24h.nunique()!=2 for x in [train,test]):
        raise ValueError("Both classes required in train and held-out periods")
    model = RandomForestClassifier(n_estimators=300,min_samples_leaf=10,class_weight="balanced",random_state=42,n_jobs=-1)
    model.fit(train[FEATURES],train.flood_next_24h)
    y = test.flood_next_24h
    prob = model.predict_proba(test[FEATURES])[:,1]
    pred = prob >= .5
    metrics = dict(average_precision=average_precision_score(y,prob),roc_auc=roc_auc_score(y,prob),brier=brier_score_loss(y,prob),precision=precision_score(y,pred,zero_division=0),recall=recall_score(y,pred,zero_division=0),test_prevalence=float(y.mean()),train_rows=len(train),test_rows=len(test),test_start=str(split),status="research_only_uncalibrated")
    out = Path(a.output)
    out.mkdir(parents=True,exist_ok=True)
    joblib.dump(model,out/"model.joblib")
    (out/"metrics.json").write_text(json.dumps(metrics,indent=2))
    print(json.dumps(metrics,indent=2))
if __name__ == "__main__":
    main()
