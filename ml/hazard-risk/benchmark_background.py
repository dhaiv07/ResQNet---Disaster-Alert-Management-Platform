"""Retrospective reported-event vs background discrimination, not risk forecasting."""
import json
from pathlib import Path
import numpy as np
import pandas as pd
import shap
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.metrics import average_precision_score,roc_auc_score,precision_score,recall_score,f1_score
from xgboost import XGBClassifier
from lightgbm import LGBMClassifier
OUT=Path("risk-data/experiment")
def main():
    d=pd.read_csv(OUT/"samples.csv")
    d["target_day"]=pd.to_datetime(d.target_day)
    d["report_day"]=pd.to_datetime(d.report_day)
    # Drop groups lacking the positive report or matched background.
    d=d.groupby("group").filter(lambda g: set(g["sample"])=={"reported_event","unlabeled_background"})
    d["label"]=(d["sample"]=="reported_event").astype(int)
    features=["rain_24h_mm","rain_72h_mm","rain_7d_mm","rain_14d_mm","soil_moisture","elevation_m","terrain_gradient_deg"]
    dev=d[d.region.isin(["HP","UK"])]
    test=d[d.region=="JK"]
    dates=sorted(dev.report_day.unique())
    if len(dates)<20:raise ValueError("Too few independent dates for exploratory training")
    split=pd.Timestamp(dates[int(.75*len(dates))])
    train=dev[dev.report_day<split-pd.Timedelta(days=120)]
    val=dev[dev.report_day>=split]
    # Remove repeated spatial cells across all partitions; hold out J&K from model selection.
    train=train[~train.cell.isin(set(val.cell)|set(test.cell))]
    val=val[~val.cell.isin(test.cell)]
    for name,s in [("train",train),("validation",val),("JK",test)]:
        if s.label.value_counts().reindex([0,1],fill_value=0).min()<10 or s.group.nunique()<10:raise ValueError("Insufficient matched independent groups in "+name)
    for a,b in [(train,val),(train,test),(val,test)]:
        if set(a.group)&set(b.group):raise ValueError("Report group leakage")
    if not np.isfinite(d[features].to_numpy()).all():raise ValueError("Nonfinite features")
    models={"rainfall_logistic":make_pipeline(StandardScaler(),LogisticRegression(max_iter=1000)),"xgboost":XGBClassifier(n_estimators=100,max_depth=2,learning_rate=.05,random_state=42,n_jobs=2),"lightgbm":LGBMClassifier(n_estimators=100,num_leaves=7,min_child_samples=12,learning_rate=.05,random_state=42,n_jobs=2,verbosity=-1)}
    scores={}
    def measure(s,score):
        y=s.label; pred=score>=.5
        return dict(rows=len(s),groups=s.group.nunique(),reported=int(y.sum()),sample_prevalence=float(y.mean()),average_precision=float(average_precision_score(y,score)),roc_auc=float(roc_auc_score(y,score)),precision=float(precision_score(y,pred,zero_division=0)),recall=float(recall_score(y,pred,zero_division=0)),f1=float(f1_score(y,pred,zero_division=0)))
    for n,m in models.items():
        cols=features[:4] if n=="rainfall_logistic" else features
        m.fit(train[cols],train.label)
        scores[n]={"validation":measure(val,m.predict_proba(val[cols])[:,1]),"JK":measure(test,m.predict_proba(test[cols])[:,1])}
    chosen=max(["xgboost","lightgbm"],key=lambda n:scores[n]["validation"]["average_precision"])
    exp=shap.TreeExplainer(models[chosen],model_output="raw")(test[features])
    values=np.asarray(exp.values)
    if values.ndim!=2:raise ValueError("Unexpected SHAP shape")
    summary={"status":"retrospective_report_background_only","target":"reported event vs unlabeled matched date","not_probability":True,"selected_by_validation":chosen,"features":features,"split_date":str(split),"train_rows":len(train),"train_groups":train.group.nunique(),"scores":scores,"shap_mean_absolute_raw_margin":dict(zip(features,np.abs(values).mean(axis=0).tolist())),"limitations":["Unknown background labels; metrics are not disaster detection accuracy.","Case selection and reporting bias; small sample; historical reanalysis not operational forecast.","Static terrain matched within event sites; cannot infer causal terrain susceptibility.","J&K held out geographically, not necessarily later in time."]}
    (OUT/"benchmark.json").write_text(json.dumps(summary,indent=2))
    pd.DataFrame(values,columns=features).to_csv(OUT/"shap_values.csv",index=False)
    print("EXPLORATORY_BENCHMARK "+json.dumps(summary),flush=True)
if __name__=="__main__":main()
