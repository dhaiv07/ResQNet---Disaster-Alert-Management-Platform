"""Acquire primary inventories; preserve raw evidence, never infer absent events."""
import hashlib,json,urllib.request,urllib.parse
from pathlib import Path
import pandas as pd
ROOT=Path("risk-data/raw")
def get(url):
    with urllib.request.urlopen(url,timeout=120) as f:return f.read()
def main():
    ROOT.mkdir(parents=True,exist_ok=True)
    manifest={}
    for name,record,md5 in [
      ("India_Flood_Inventory_v3.csv",16994648,"fea75a9ff9eba8fb328eaddfacd21d67"),
      ("floodevents_indofloods.csv",14584655,"729f3f857e4d4dce33fbe8b67c492172"),
      ("metadata_indofloods.csv",14584655,"8228295ef7133fb46c92dd7ff0066c14")]:
        url=f"https://zenodo.org/records/{record}/files/{name}?download=1"
        raw=get(url)
        if hashlib.md5(raw).hexdigest()!=md5:raise ValueError("Checksum mismatch "+name)
        (ROOT/name).write_bytes(raw)
        d=pd.read_csv(ROOT/name,low_memory=False)
        manifest[name]={"url":url,"sha256":hashlib.sha256(raw).hexdigest(),"rows":len(d),"columns":list(d.columns)}
    url="https://gis.earthdata.nasa.gov/portal/rest/services/Landslides/COOLR_Reports_Points/MapServer/0/query"
    def query(**kw):
        data=json.loads(get(url+"?"+urllib.parse.urlencode({"f":"json",**kw})))
        if "error" in data:raise ValueError(data["error"])
        return data
    geo=dict(geometry="73,32,77.5,35.5",geometryType="esriGeometryEnvelope",inSR=4326,spatialRel="esriSpatialRelIntersects",where="1=1")
    ids=query(**geo,returnIdsOnly="true").get("objectIds") or []
    rows=[]
    for i in range(0,len(ids),100):
        batch=ids[i:i+100]
        response=query(objectIds=",".join(map(str,batch)),outFields="*",returnGeometry="false")
        if len(response.get("features",[]))!=len(batch):raise ValueError("Incomplete NASA batch")
        rows.extend(f["attributes"] for f in response["features"])
    if not rows:raise ValueError("No NASA reports returned in regional bounding box")
    name="coolr_regional_reports.csv"
    pd.DataFrame(rows).to_csv(ROOT/name,index=False)
    manifest[name]={"url":url,"query_bbox":geo["geometry"],"rows":len(rows),"sha256":hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),"columns":list(rows[0]),"scope":"Bounding box only; district clipping and label audit still required"}
    (ROOT/"manifest.json").write_text(json.dumps(manifest,indent=2))
    print(json.dumps(manifest,indent=2))
if __name__=="__main__":main()
