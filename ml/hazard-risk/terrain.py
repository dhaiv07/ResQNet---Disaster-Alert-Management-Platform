"""Extract elevation and local slope from a documented metric-projected SRTM GeoTIFF.
Input CSV requires latitude and longitude (WGS84). DEM must use metre coordinates
and metre vertical units, with north-up square or rectangular pixels.
"""
import argparse
import numpy as np
import pandas as pd
import rasterio
from rasterio.warp import transform
from rasterio.windows import Window
def main():
    p=argparse.ArgumentParser();p.add_argument("sites");p.add_argument("dem");p.add_argument("output");a=p.parse_args()
    d=pd.read_csv(a.sites)
    with rasterio.open(a.dem) as src:
        if not src.crs or not src.crs.is_projected or src.crs.linear_units.lower() not in ("metre","meter") or src.transform.b or src.transform.d:raise ValueError("Use north-up metric projected DEM")
        xs,ys=transform("EPSG:4326",src.crs,d.longitude.tolist(),d.latitude.tolist())
        elev=[];slope=[]
        for x,y in zip(xs,ys):
            row,col=src.index(x,y)
            if not (1<=row<src.height-1 and 1<=col<src.width-1):raise ValueError("Site outside DEM interior")
            z=src.read(1,window=Window(col-1,row-1,3,3),masked=True).astype(float)
            if np.ma.getmaskarray(z).any() or not np.isfinite(z.data).all():raise ValueError("Missing DEM neighbourhood")
            dy,dx=np.gradient(z.data,abs(src.transform.e),abs(src.transform.a))
            elev.append(float(z[1,1]));slope.append(float(np.degrees(np.arctan(np.hypot(dx[1,1],dy[1,1])))))
        d["elevation_m"]=elev;d["slope_deg"]=slope
    d.to_csv(a.output,index=False)
if __name__=="__main__":main()
