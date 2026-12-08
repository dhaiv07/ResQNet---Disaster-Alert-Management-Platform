# Supervised hazard intelligence (research pipeline, not a forecast)
Two independent classifiers target independently documented onset within the next 24 hours at a defined site or catchment. No trained models or scores are shipped. The existing Isolation Forest stays unchanged.

## Data
Run `python ml/hazard-risk/acquire.py` to obtain regional NASA COOLR reports and checksum-verified IFI-Impacts and INDOFLOODS files. The bounding box includes areas outside J&K; clip to appropriate study boundaries and audit dates, precision, rainfall triggers and duplicate events. NDMA/news may corroborate positive records, not prove absence. Source catalogs are not a continuous negative-label observation network. Obtain independent monitored non-event intervals or explicitly redesign the study as presence-background classification with no probability claims. Never label unreported days as zero automatically.

Download SRTM GL1 DEM from NASA Earthdata or OpenTopography, record release and checksum, reproject to an appropriate metric CRS (e.g. UTM 43N for this region), preserve vertical metre units, then run `python ml/hazard-risk/terrain.py sites.csv dem.tif terrain.csv`. The script uses local 3x3 slope, not district-average terrain. Audit location uncertainty.

Weather features must describe antecedent periods only. Obtain Open-Meteo archive precipitation and soil moisture using consistent site coordinates, UTC cutoffs, complete rolling windows, units and publication availability. For flood add distance to river and antecedent gauge discharge, never event peak discharge. Manual feature assembly and source-specific label audits remain required.

## Audited training CSV
Columns: site_id,region,cutoff,feature_available_at,label,label_source,event_group,negative_evidence,rain_24h_mm,rain_72h_mm,rain_7d_mm,rain_14d_mm,soil_moisture,elevation_m,slope_deg. Flood additionally river_distance_km,river_discharge_m3s.
label=1 means verified onset in (cutoff, cutoff+24h]; label=0 means independently observed non-event during that interval. event_group must link related records across sites/days; use unique groups for unrelated observations. Region is a spatial holdout grouping. Record timestamps in UTC. Provenance fields need human verification; script only checks presence.

Install requirements, then run:
```
python ml/hazard-risk/train.py audited_landslide.csv --hazard landslide --held-out-region REGION
python ml/hazard-risk/train.py audited_flood.csv --hazard flood --held-out-region REGION
```
The code compares rainfall logistic regression, XGBoost, LightGBM; selects boosted model on validation AP; applies validation-only sigmoid calibration; reports temporal and independent spatial test metrics, confusion matrices and raw-margin TreeSHAP. Fifteen-day embargo reduces rolling-window leakage. The minimum class-count gate is not evidence of sufficient statistical power. Sample calibration is not population probability calibration. SHAP is association, not causation. No inference service, forecast dashboard, or live alert integration until data audit, independent evaluation, reliability and human review are completed.
