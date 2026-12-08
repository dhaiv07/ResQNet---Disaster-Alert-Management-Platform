"""Train separate research classifiers on audited labels; never create negatives."""
import argparse,json,hashlib
from pathlib import Path
import numpy as np
import pandas as pd
import joblib
import shap
from xgboost import XGBClassifier
from lightgbm import LGBMClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score,roc_auc_score,brier_score_loss,precision_score,recall_score,f1_score,confusion_matrix
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

COMMON=["rain_24h_mm","rain_72h_mm","rain_7d_mm","rain_14d_mm","soil_moisture","elevation_m","slope_deg"]
def main():
    p=argparse.ArgumentParser()
    p.add_argument("csv")
    p.add_argument("--hazard",choices=["landslide","flood"],required=True)
    p.add_argument("--held-out-region",required=True,help="Independent region or catchment group absent from training")
    p.add_argument("--output",default="risk-artifacts")
    a=p.parse_args()
    features=COMMON+(["river_distance_km","river_discharge_m3s"] if a.hazard=="flood" else [])
    required=["site_id","region","cutoff","feature_available_at","label","label_source","event_group","negative_evidence"]+features
    d=pd.read_csv(a.csv,keep_default_na=False)
    if not set(required)<=set(d):raise ValueError("Missing columns: "+str(set(required)-set(d)))
    for col in ["cutoff","feature_available_at"]:d[col]=pd.to_datetime(d[col],utc=True,errors="raise")
    d["label"]=pd.to_numeric(d.label,errors="raise")
    if not d.label.isin([0,1]).all() or d.duplicated(["site_id","cutoff"]).any():raise ValueError("Invalid labels or duplicate site/cutoff")
    for col in ["site_id","region","label_source","event_group"]:
        if not d[col].astype(str).str.strip().ne("").all():raise ValueError("Missing provenance: "+col)
    if not d.loc[d.label==0,"negative_evidence"].astype(str).str.strip().ne("").all():raise ValueError("Negative records require independent observation evidence")
    if (d.feature_available_at>d.cutoff).any():raise ValueError("Features after prediction cutoff")
    d[features]=d[features].apply(pd.to_numeric,errors="raise")
    if not np.isfinite(d[features].to_numpy()).all():raise ValueError("Nonfinite predictors")
    if (d[[f for f in features if f!="elevation_m"]]<0).any().any() or (d.soil_moisture>1).any() or (d.slope_deg>90).any():raise ValueError("Invalid features")
    if not ((d.rain_24h_mm<=d.rain_72h_mm)&(d.rain_72h_mm<=d.rain_7d_mm)&(d.rain_7d_mm<=d.rain_14d_mm)).all():raise ValueError("Inconsistent rolling precipitation")
    dev=d[d.region!=a.held_out_region]
    dates=sorted(dev.cutoff.unique())
    if len(dates)<90:raise ValueError("Insufficient temporal coverage")
    t1,t2=dates[int(len(dates)*.6)],dates[int(len(dates)*.8)]
    embargo=pd.Timedelta(days=15)
    train=dev[dev.cutoff<t1-embargo]
    val=dev[(dev.cutoff>=t1)&(dev.cutoff<t2-embargo)]
    test=dev[dev.cutoff>=t2]
    spatial=d[(d.region==a.held_out_region)&(d.cutoff>=t2)]
    splits=[train,val,test,spatial]
    for s in splits:
        if s.label.value_counts().reindex([0,1],fill_value=0).min()<10:raise ValueError("At least ten examples per class in each split required; this is only a minimum research gate")
    for i,s in enumerate(splits):
        for other in splits[i+1:]:
            if set(s.event_group)&set(other.event_group):raise ValueError("Event leakage between partitions")
    if set(spatial.site_id)&set(dev.site_id):raise ValueError("Spatial site leakage")
    models={"rainfall_baseline":make_pipeline(StandardScaler(),LogisticRegression(max_iter=1000)),
            "xgboost":XGBClassifier(n_estimators=250,max_depth=4,learning_rate=.05,subsample=.8,colsample_bytree=.8,random_state=42,n_jobs=2,eval_metric="logloss"),
            "lightgbm":LGBMClassifier(n_estimators=250,num_leaves=15,learning_rate=.05,random_state=42,n_jobs=2,verbosity=-1)}
    results={}
    for name,m in models.items():
        cols=["rain_24h_mm","rain_7d_mm"] if name=="rainfall_baseline" else features
        m.fit(train[cols],train.label)
        results[name]={"model":m,"cols":cols,"validation_ap":float(average_precision_score(val.label,m.predict_proba(val[cols])[:,1]))}
    winner=max(["xgboost","lightgbm"],key=lambda n:results[n]["validation_ap"])
    m=results[winner]["model"]
    # Validation-only sigmoid calibration. Case-control labels do not guarantee population calibration.
    def logit(prob):
        p=np.clip(prob,1e-6,1-1e-6);return np.log(p/(1-p)).reshape(-1,1)
    cal=LogisticRegression().fit(logit(m.predict_proba(val[features])[:,1]),val.label)
    def metrics(y,p):
        pred=p>=.5
        return dict(rows=len(y),positives=int(y.sum()),prevalence=float(y.mean()),pr_auc=float(average_precision_score(y,p)),roc_auc=float(roc_auc_score(y,p)),brier=float(brier_score_loss(y,p)),precision=float(precision_score(y,pred,zero_division=0)),recall=float(recall_score(y,pred,zero_division=0)),f1=float(f1_score(y,pred,zero_division=0)),confusion_matrix=confusion_matrix(y,pred,labels=[0,1]).tolist())
    summary={"status":"research_only","hazard":a.hazard,"target":"verified event onset in next 24 hours","features":features,"dataset_sha256":hashlib.sha256(Path(a.csv).read_bytes()).hexdigest(),"selected":winner,"validation_ap":{n:v["validation_ap"] for n,v in results.items()},"split_rows":{"train":len(train),"validation":len(val),"temporal_test":len(test),"spatial_test":len(spatial)},"held_out_region":a.held_out_region,"split_dates":[str(t1),str(t2)],"models":{}}
    for n,v in results.items():
        summary["models"][n]={k:metrics(s.label,v["model"].predict_proba(s[v["cols"]])[:,1]) for k,s in [("temporal",test),("spatial",spatial)]}
    summary["calibrated_sample_metrics"]={k:metrics(s.label,cal.predict_proba(logit(m.predict_proba(s[features])[:,1]))[:,1]) for k,s in [("temporal",test),("spatial",spatial)]}
    sample=spatial.sample(min(100,len(spatial)),random_state=42)[features]
    exp=shap.TreeExplainer(m,model_output="raw")(sample)
    values=np.asarray(exp.values)
    if values.ndim!=2:raise ValueError("Unexpected SHAP shape; inspect model output")
    summary["shap_mean_abs_raw_margin"]={f:float(v) for f,v in zip(features,np.abs(values).mean(axis=0))}
    out=Path(a.output)/a.hazard;out.mkdir(parents=True,exist_ok=True)
    joblib.dump({"model":m,"calibrator":cal,"features":features},out/"model.joblib")
    (out/"metrics.json").write_text(json.dumps(summary,indent=2))
    pd.DataFrame(values,columns=features).to_csv(out/"shap_values.csv",index=False)
    sample.to_csv(out/"shap_inputs.csv",index=False)
    print(json.dumps(summary,indent=2))
if __name__=="__main__":main()
