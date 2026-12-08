"""Diagnose flood coordinates and construct matched historical report/background weather samples.
Background dates are unlabeled, not confirmed non-events. No forecast probabilities.
"""
import json,re,time,urllib.request,urllib.parse
from pathlib import Path
import pandas as pd
import numpy as np
from shapely.geometry import shape,Point
from shapely.prepared import prep
ROOT=Path("risk-data")
def main():
    out=ROOT/"audit"
    geo=json.loads(Path("public/map/districts.json").read_text())
    districts=[(f["properties"]["name"],prep(shape(f["geometry"]))) for f in geo["features"]]
    def parse(v):
        try:return float(v)
        except (TypeError,ValueError):
            s=str(v).strip()
            m=re.fullmatch(r"([0-9.]+)\s*°?\s*([NSEW])",s,re.I)
            if m:return float(m[1])*(-1 if m[2].upper() in "SW" else 1)
            return float("nan")
    def locate(lat,lon):
        if not np.isfinite([lat,lon]).all():return ""
        p=Point(lon,lat)
        hits=[n for n,g in districts if g.covers(p)]
        return hits[0] if len(hits)==1 else ""
    diagnostic={}
    for filename in ["India_Flood_Inventory_v3.csv","metadata_indofloods.csv"]:
        d=pd.read_csv(ROOT/"raw"/filename)
        state=d[d.State.fillna("").str.contains(r"jammu\s*(?:and|&)\s*kashmir",case=False,regex=True)].copy()
        a=state.Latitude.map(parse);b=state.Longitude.map(parse)
        state["mapped_district"]=[locate(x,y) for x,y in zip(a,b)]
        diagnostic[filename]={"state_matches":len(state),"latitude_examples":state.Latitude.head(12).astype(str).tolist(),"longitude_examples":state.Longitude.head(12).astype(str).tolist(),"numeric_pairs":int((a.notna()&b.notna()).sum()),"mapped_normal":int((state.mapped_district!="").sum()),"mapped_if_swapped":sum(bool(locate(y,x)) for x,y in zip(a,b))}
        if "Districts" in state:
            diagnostic[filename]["district_text_examples"]=state.Districts.head(20).astype(str).tolist()
        state.to_csv(out/("state_"+filename),index=False)
    print("FLOOD_DIAGNOSTIC "+json.dumps(diagnostic),flush=True)
    (out/"flood_diagnostic.json").write_text(json.dumps(diagnostic,indent=2))
    d=pd.read_csv(out/"landslide_candidates.csv")
    d["day"]=pd.to_datetime(d.parsed_date,utc=True).dt.date
    # Limit terrain uncertainty; preserve all nearby report dates for exclusion.
    precise=d[d.location_accuracy.astype(str).str.lower().isin(["exact","1km"])].copy()
    precise=precise.drop_duplicates(["mapped_district","day"])
    rows=[];failures=[]
    for _,r in precise.iterrows():
        day=pd.Timestamp(r.day)
        # Same-site, same-season offsets; antecedent windows end before each target day.
        offsets=[0,-28,28,-56,56]
        start=(day+pd.Timedelta(days=min(offsets)-14)).date()
        end=(day+pd.Timedelta(days=max(offsets)-1)).date()
        params=dict(latitude=r.latitude,longitude=r.longitude,start_date=str(start),end_date=str(end),daily="precipitation_sum,temperature_2m_mean",timezone="Asia/Kolkata")
        url="https://archive-api.open-meteo.com/v1/archive?"+urllib.parse.urlencode(params)
        try:
            for attempt in range(3):
                try:
                    with urllib.request.urlopen(url,timeout=40) as f:data=json.load(f)
                    break
                except Exception:
                    if attempt==2:raise
                    time.sleep(2**attempt)
            w=pd.DataFrame(data["daily"]);w.index=pd.to_datetime(w.time)
            rain=w.precipitation_sum
            near=d[d.mapped_district==r.mapped_district].day
            for offset in offsets:
                target=day+pd.Timedelta(days=offset)
                if offset and any(abs((pd.Timestamp(x)-target).days)<=7 for x in near):continue
                window=rain.reindex(pd.date_range(target-pd.Timedelta(days=14),periods=14))
                if window.isna().any():continue
                rows.append(dict(event_group=str(r.event_id),district=r.mapped_district,latitude=r.latitude,longitude=r.longitude,location_accuracy=r.location_accuracy,target_day=str(target.date()),report_day=str(day.date()),sample="reported_event" if offset==0 else "unlabeled_background",rain_24h_mm=float(window.iloc[-1]),rain_72h_mm=float(window.iloc[-3:].sum()),rain_7d_mm=float(window.iloc[-7:].sum()),rain_14d_mm=float(window.sum()),weather_source=url))
        except Exception as e:failures.append({"event":str(r.event_id),"error":str(e)})
        time.sleep(.3)
    frame=pd.DataFrame(rows)
    frame.to_csv(out/"weather_samples.csv",index=False)
    summary={"status":"exploratory_not_training_ready","precise_event_candidates":len(precise),"samples":len(frame),"sample_types":frame["sample"].value_counts().to_dict() if len(frame) else {},"failures":failures,"negative_labels":0,"limitations":"Background dates are unknown, not negatives. Same-site sampling controls static terrain; no terrain features or operational risk probability inferred."}
    (out/"weather_coverage.json").write_text(json.dumps(summary,indent=2))
    print("WEATHER_COVERAGE "+json.dumps(summary),flush=True)
if __name__=="__main__":main()
