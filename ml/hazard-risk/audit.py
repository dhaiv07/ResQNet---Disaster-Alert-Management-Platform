"""Screen source records, not verified binary training labels."""
import json
from pathlib import Path
import pandas as pd
from shapely.geometry import shape,Point
from shapely.prepared import prep

ROOT=Path("risk-data/raw")
OUT=Path("risk-data/audit")
def main():
    OUT.mkdir(parents=True,exist_ok=True)
    geo=json.loads(Path("public/map/districts.json").read_text())
    districts=[(f["properties"]["name"],prep(shape(f["geometry"]))) for f in geo["features"]]
    def locate(lat,lon):
        try:
            p=Point(float(lon),float(lat))
            matches=[n for n,g in districts if g.covers(p)]
            return matches[0] if len(matches)==1 else ""
        except (TypeError,ValueError):return ""
    def spatial(d,lat,lon):
        d=d.copy()
        d["mapped_district"]=[locate(a,b) for a,b in zip(d[lat],d[lon])]
        return d
    def counts(s):return {str(k):int(v) for k,v in s.fillna("(missing)").value_counts().items()}
    def dates(s):
        if pd.api.types.is_numeric_dtype(s):
            return pd.to_datetime(s,unit="ms",utc=True,errors="coerce")
        return pd.to_datetime(s,format="mixed",utc=True,errors="coerce")
    ls=spatial(pd.read_csv(ROOT/"coolr_regional_reports.csv"),"latitude","longitude")
    local=ls[ls.mapped_district!=""].copy()
    local["parsed_date"]=dates(local.event_date)
    local["rain_trigger_candidate"]=local.landslide_trigger.fillna("").str.contains(r"rain|downpour|precipitation|monsoon|tropical.cyclone",case=False,regex=True)
    # Exact duplicate screening only; near duplicates need human review.
    key=["event_id","parsed_date","latitude","longitude"]
    valid=local[local.parsed_date.notna()].copy()
    dedup=valid.drop_duplicates(key)
    candidates=dedup[dedup.rain_trigger_candidate].copy()
    candidates.to_csv(OUT/"landslide_candidates.csv",index=False)
    fl=spatial(pd.read_csv(ROOT/"India_Flood_Inventory_v3.csv"),"Latitude","Longitude")
    flocal=fl[fl.mapped_district!=""].copy()
    flocal["parsed_start"]=dates(flocal["Start Date"])
    fvalid=flocal[flocal.parsed_start.notna()].drop_duplicates(["UEI","parsed_start","Latitude","Longitude"])
    fvalid.to_csv(OUT/"flood_candidates.csv",index=False)
    stations=spatial(pd.read_csv(ROOT/"metadata_indofloods.csv"),"Latitude","Longitude")
    gauges=stations[stations.mapped_district!=""].copy()
    gauges.to_csv(OUT/"regional_gauges.csv",index=False)
    events=pd.read_csv(ROOT/"floodevents_indofloods.csv")
    # EventID schema must be independently confirmed before linking to GaugeID.
    result={"status":"candidate_screening_only","boundary_source":"ResQNet public/map/districts.json","landslides":{"raw":len(ls),"inside":len(local),"valid_dates":len(valid),"exact_duplicates_removed":len(valid)-len(dedup),"rain_trigger_candidates":len(candidates),"districts":counts(candidates.mapped_district),"years":counts(candidates.parsed_date.dt.year.astype("Int64").astype(str)),"location_accuracy":counts(candidates.location_accuracy),"trigger_values":counts(local.landslide_trigger),"time_available":int(candidates.event_time.notna().sum())},"floods":{"raw":len(fl),"inside":len(flocal),"dated_deduplicated":len(fvalid),"districts":counts(fvalid.mapped_district),"reported_state_values":counts(fl["State"]),"years":counts(fvalid.parsed_start.dt.year.astype("Int64").astype(str))},"gauges":{"national":len(stations),"inside":len(gauges),"districts":counts(gauges.mapped_district),"event_inventory_rows":len(events),"event_id_examples":events.EventID.head(5).astype(str).tolist(),"gauge_id_examples":gauges.GaugeID.head(5).astype(str).tolist()},"verified_negative_labels":0,"training_ready":False,"limitations":["Point clipping misses multi-district event footprints and uncertain locations.","Date parsing is screening only; timezone, date precision and source evidence need review.","Exact deduplication does not identify all repeated reports.","No continuous non-event observation labels in these files."]}
    (OUT/"coverage.json").write_text(json.dumps(result,indent=2))
    print(json.dumps(result,indent=2))
if __name__=="__main__":main()
