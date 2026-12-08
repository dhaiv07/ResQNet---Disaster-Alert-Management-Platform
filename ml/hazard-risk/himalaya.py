"""Exploratory report-versus-background experiment, not disaster probability.
Weather and terrain are proxies; J&K remains a completely held-out region.
"""
import json,time,urllib.request,urllib.parse
from pathlib import Path
import numpy as np
import pandas as pd
from shapely.geometry import shape,Point
from shapely.prepared import prep

OUT=Path("risk-data/experiment")
def get(url,params):
    for i in range(3):
        try:
            with urllib.request.urlopen(url+"?"+urllib.parse.urlencode(params),timeout=35) as f:
                d=json.load(f)
            if "error" in d and d["error"]:raise ValueError(str(d))
            return d
        except Exception:
            if i==2:raise
            time.sleep(2**i)

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    url="https://gis.earthdata.nasa.gov/portal/rest/services/Landslides/COOLR_Reports_Points/MapServer/0/query"
    ids=get(url,dict(f="json",geometry="73,28.5,81.5,35.5",geometryType="esriGeometryEnvelope",inSR=4326,spatialRel="esriSpatialRelIntersects",where="1=1",returnIdsOnly="true")).get("objectIds") or []
    raw=[]
    for i in range(0,len(ids),100):
        batch=ids[i:i+100]
        v=get(url,dict(f="json",objectIds=",".join(map(str,batch)),outFields="*",returnGeometry="false"))
        if len(v.get("features",[]))!=len(batch):raise ValueError("Incomplete COOLR response")
        raw.extend(x["attributes"] for x in v["features"])
    d=pd.DataFrame(raw)
    d.to_csv(OUT/"himalayan_reports.csv",index=False)
    geo=json.loads(Path("public/map/districts.json").read_text())
    jk=[prep(shape(f["geometry"])) for f in geo["features"]]
    d["latitude"]=pd.to_numeric(d.latitude,errors="coerce");d["longitude"]=pd.to_numeric(d.longitude,errors="coerce")
    d=d.dropna(subset=["latitude","longitude"]).copy()
    def region(r):
        if any(g.covers(Point(r.longitude,r.latitude)) for g in jk):return "JK"
        state=str(r.admin_division_name).strip().lower()
        if str(r.country_name).strip().lower()!="india":return ""
        return {"himachal pradesh":"HP","uttarakhand":"UK","uttaranchal":"UK"}.get(state,"")
    d["region"]=d.apply(region,axis=1)
    d=d[d.region!=""].copy()
    d["day"]=pd.to_datetime(d.event_date,unit="ms" if pd.api.types.is_numeric_dtype(d.event_date) else None,utc=True,errors="coerce").dt.normalize().dt.tz_localize(None)
    d=d[d.day.notna()].copy()
    d["cell"]=d.latitude.round(1).astype(str)+":"+d.longitude.round(1).astype(str)
    selected=d[d.location_accuracy.astype(str).str.lower().isin(["exact","1km"]) & d.landslide_trigger.fillna("").str.contains(r"rain|downpour|precipitation|monsoon|tropical.cyclone",case=False,regex=True)].sort_values("day").drop_duplicates(["cell","day"])
    # Bound external requests; deterministic sample across each region, not chosen by outcomes.
    selected=pd.concat([v.sample(min(65,len(v)),random_state=42) for _,v in selected.groupby("region")])
    print("HIMALAYAN_SCREEN "+json.dumps({"raw":len(raw),"regional_reports":d.region.value_counts().to_dict(),"selected":selected.region.value_counts().to_dict()}),flush=True)
    rows=[];errors=[]; rejected={"rain_missing":0,"soil_missing":0,"near_report":0}; checked=0
    for _,r in selected.iterrows():
        try:
            offsets=[0,-28,28,-56,56]
            day=r.day
            params=dict(latitude=r.latitude,longitude=r.longitude,start_date=str((day-pd.Timedelta(days=70)).date()),end_date=str((day+pd.Timedelta(days=55)).date()),daily="precipitation_sum",hourly="soil_moisture_0_to_7cm",models="era5_seamless",timezone="Asia/Kolkata")
            w=get("https://archive-api.open-meteo.com/v1/archive",params)
            rain=pd.Series(w["daily"]["precipitation_sum"],index=pd.to_datetime(w["daily"]["time"]),dtype=float)
            soil=pd.Series(w["hourly"]["soil_moisture_0_to_7cm"],index=pd.to_datetime(w["hourly"]["time"]),dtype=float).resample("D").mean()
            # Open-Meteo elevation uses Copernicus DEM, NOT SRTM.
            # Central difference over ~2km estimates broad terrain gradient, not local 30m slope.
            delta=.009
            dl=delta/max(.1,np.cos(np.radians(r.latitude)))
            lat=[r.latitude,r.latitude+delta,r.latitude-delta,r.latitude,r.latitude]
            lon=[r.longitude,r.longitude,r.longitude,r.longitude+dl,r.longitude-dl]
            z=get("https://api.open-meteo.com/v1/elevation",dict(latitude=",".join(map(str,lat)),longitude=",".join(map(str,lon))))["elevation"]
            if len(z)!=5 or not np.isfinite(z).all():raise ValueError("Missing terrain")
            slope=float(np.degrees(np.arctan(np.hypot((z[1]-z[2])/2000,(z[3]-z[4])/2000))))
            near=d[(abs(d.latitude-r.latitude)<=.2)&(abs(d.longitude-r.longitude)<=.2)].day
            for offset in offsets:
                target=day+pd.Timedelta(days=offset)
                if offset and any(abs((x-target).days)<=7 for x in near):
                    rejected["near_report"]+=1;continue
                win=rain.reindex(pd.date_range(target-pd.Timedelta(days=14),periods=14))
                sm=soil.get(target-pd.Timedelta(days=1),np.nan)
                if win.isna().any():
                    rejected["rain_missing"]+=1;continue
                if not np.isfinite(sm):
                    rejected["soil_missing"]+=1;continue
                rows.append(dict(group=str(r.event_id),region=r.region,cell=r.cell,report_day=str(day.date()),target_day=str(target.date()),sample="reported_event" if offset==0 else "unlabeled_background",rain_24h_mm=win.iloc[-1],rain_72h_mm=win.iloc[-3:].sum(),rain_7d_mm=win.iloc[-7:].sum(),rain_14d_mm=win.sum(),soil_moisture=sm,elevation_m=z[0],terrain_gradient_deg=slope))
        except Exception as e:errors.append({"event":str(r.event_id),"error":str(e)})
        checked+=1
        if checked<=3 or checked%10==0:
            print("ENRICHMENT_PROGRESS "+json.dumps({"checked":checked,"total":len(selected),"rows":len(rows),"rejected":rejected,"errors":len(errors)}),flush=True)
        if checked==5 and not rows:raise ValueError("No usable rows in first five sites; inspect missing-feature diagnostics before continuing")
        time.sleep(.5)
    frame=pd.DataFrame(rows,columns=["group","region","cell","report_day","target_day","sample","rain_24h_mm","rain_72h_mm","rain_7d_mm","rain_14d_mm","soil_moisture","elevation_m","terrain_gradient_deg"])
    frame.to_csv(OUT/"samples.csv",index=False)
    summary={"raw_reports":len(raw),"selected":len(selected),"samples":len(frame),"counts":frame.groupby(["region","sample"]).size().unstack(fill_value=0).to_dict() if len(frame) else {},"failures":errors,"rejected":rejected,"weather":"Open-Meteo ERA5-Seamless historical reanalysis; not real-time archived forecast","terrain":"Copernicus DEM elevation API; approximate 2 km central-difference gradient; not SRTM","target":"catalog report vs unlabeled matched background; no confirmed negatives"}
    (OUT/"coverage.json").write_text(json.dumps(summary,indent=2))
    print("EXPERIMENT_COVERAGE "+json.dumps(summary),flush=True)
    if frame.empty:raise ValueError("No complete feature rows; benchmark blocked")
if __name__=="__main__":main()
