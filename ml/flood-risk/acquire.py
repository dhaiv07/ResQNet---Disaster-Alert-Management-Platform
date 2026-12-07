"""Download original research CSVs, preserve provenance and inspect schemas.
Run in Colab or another internet-enabled Python environment.
No negative labels are inferred from missing events.
"""
import hashlib, json, urllib.request
from pathlib import Path
import pandas as pd

SOURCES = {
 "India_Flood_Inventory_v3.csv": (11275211,"fea75a9ff9eba8fb328eaddfacd21d67"),
 "floodevents_indofloods.csv": (14584655,"729f3f857e4d4dce33fbe8b67c492172"),
 "metadata_indofloods.csv": (14584655,"8228295ef7133fb46c92dd7ff0066c14"),
}
def main():
    root = Path("risk-data/raw")
    root.mkdir(parents=True,exist_ok=True)
    manifest = {}
    for name,(record,expected) in SOURCES.items():
        url = f"https://zenodo.org/records/{record}/files/{name}?download=1"
        with urllib.request.urlopen(url,timeout=120) as response:
            data = response.read()
        if hashlib.md5(data).hexdigest() != expected:
            raise ValueError(f"Source checksum mismatch: {name}")
        (root/name).write_bytes(data)
        df = pd.read_csv(root/name,low_memory=False)
        manifest[name] = {"url":url,"sha256":hashlib.sha256(data).hexdigest(),"rows":len(df),"columns":list(df.columns),"missing":df.isna().sum().to_dict()}
        print(name,df.shape,list(df.columns))
    (root/"manifest.json").write_text(json.dumps(manifest,indent=2))
if __name__ == "__main__":
    main()
