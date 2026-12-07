import json
import time
import urllib.error
import urllib.request
import urllib.parse
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

# Representative district headquarters, not district-wide averages.
DISTRICTS = {"Jammu":(32.73,74.87),"Samba":(32.56,75.12),"Kathua":(32.37,75.52),"Udhampur":(32.92,75.14),"Reasi":(33.08,74.83),"Ramban":(33.24,75.24),"Doda":(33.15,75.55),"Kishtwar":(33.31,75.77),"Rajouri":(33.38,74.31),"Poonch":(33.77,74.09),"Srinagar":(34.08,74.80),"Ganderbal":(34.23,74.78),"Budgam":(34.02,74.72),"Baramulla":(34.20,74.34),"Bandipora":(34.42,74.64),"Kupwara":(34.53,74.26),"Anantnag":(33.73,75.15),"Kulgam":(33.64,75.02),"Pulwama":(33.87,74.90),"Shopian":(33.72,74.83)}
FEATURES = ["rain_1d","rain_3d","rain_7d","temperature"]
def run():
    results = {}
    cases = []
    for name,(lat,lon) in DISTRICTS.items():
        params = dict(latitude=lat,longitude=lon,start_date="2018-01-01",end_date="2026-11-30",daily="precipitation_sum,temperature_2m_mean",timezone="Asia/Kolkata")
        url = "https://archive-api.open-meteo.com/v1/archive?" + urllib.parse.urlencode(params)
        print("Fetching "+name, flush=True)
        for attempt in range(3):
            try:
                with urllib.request.urlopen(url,timeout=25) as response:
                    daily=json.load(response)["daily"]
                break
            except (urllib.error.URLError, TimeoutError) as exc:
                if attempt == 2: raise RuntimeError("Weather download failed for "+name) from exc
                print(f"Retry {attempt+1}: {exc}",flush=True)
                time.sleep(5*(attempt+1))
        df=pd.DataFrame(daily)
        df["rain_1d"]=df.precipitation_sum
        df["rain_3d"]=df.rain_1d.rolling(3).sum()
        df["rain_7d"]=df.rain_1d.rolling(7).sum()
        df["temperature"]=df.temperature_2m_mean
        df=df.dropna(subset=FEATURES)
        train=df[df.time<"2025-01-01"]
        test=df[(df.time>="2025-01-08") & (df.time<"2026-01-01")]
        recent=df[df.time>="2026-01-08"]
        if len(recent)<300: raise ValueError("Insufficient 2026 data: "+name)
        if len(train)<1000 or len(test)<300: raise ValueError("Insufficient data: "+name)
        model=IsolationForest(n_estimators=100,contamination=.05,random_state=42).fit(train[FEATURES].to_numpy())
        inputs=np.vstack([np.array([[10,25,50,20],[250,450,700,22],[0,0,0,10]]),test[FEATURES].sample(10,random_state=42).to_numpy(),recent[FEATURES].sample(10,random_state=42).to_numpy()])
        for x,score,pred in zip(inputs,-model.score_samples(inputs),model.predict(inputs)):
            cases.append(dict(district=name,inputs=x.tolist(),score=float(score),anomaly=bool(pred==-1)))
        trees=[]
        for estimator,features in zip(model.estimators_,model.estimators_features_):
            t=estimator.tree_
            trees.append(dict(left=t.children_left.tolist(),right=t.children_right.tolist(),feature=[int(features[f]) if f>=0 else -1 for f in t.feature],threshold=t.threshold.tolist(),count=t.n_node_samples.tolist()))
        results[name]=dict(lat=lat,lon=lon,trees=trees,max_samples=int(model.max_samples_),offset=float(model.offset_),train_rows=len(train),test_rows=len(test),test_anomaly_rate=float(np.mean(model.predict(test[FEATURES].to_numpy())==-1)),recent_rows=len(recent),recent_anomaly_rate=float(np.mean(model.predict(recent[FEATURES].to_numpy())==-1)))
    out=Path("public/anomaly-model.json")
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(dict(features=FEATURES,districts=results,training_end="2024-12-31",source="Open-Meteo historical weather"),separators=(",",":")))
    Path("ml/anomaly/parity-cases.json").write_text(json.dumps(cases))
if __name__=="__main__": run()
