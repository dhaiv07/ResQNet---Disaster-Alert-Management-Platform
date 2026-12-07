# ResQNet Environmental Anomaly Intelligence

Research and classroom demonstration, not an operational disaster forecast or warning.

## Methodology

- Open-Meteo historical daily precipitation and mean temperature at representative headquarters of 20 J&K districts, 2018-01-01 through 2026-11-30.
- Four features: one-, three-, seven-day accumulated precipitation (mm), and daily mean temperature (°C). Precipitation may include snow. Rolling windows precede chronological splitting.
- One scikit-learn IsolationForest per location: 100 trees, contamination 0.05, random seed 42. Training through 2024-12-31; 2025 and 2026 holdouts begin January 8 to avoid overlapping rolling windows.
- The positive isolation score is the negative of scikit-learn score_samples; larger values are more unusual. The anomaly cutoff is the negative of the learned offset. A score above the cutoff is anomalous.
- No verified disaster outcome labels are used. Holdout anomaly fractions are not accuracy, probabilities, or evidence of disaster forecasting performance. Seasonal variation and location representativeness are limitations.

## Reproduction

Run from repository root with Python 3.11, numpy 2.2.6, pandas 2.2.3, scikit-learn 1.6.1 and Node 22:
```sh
python ml/anomaly/train.py
node --experimental-strip-types ml/anomaly/check-parity.mjs
```
The training workflow exports the forest and 460 reference cases. Run 4 (47777053457) passed 460 comparisons with maximum score difference 7.405187574249794e-14. This establishes cross-runtime agreement, not disaster accuracy.

## Application

Open /anomaly, load the model, select a district and assess the latest completed IST day or enter a manual exercise. Regional monitoring assesses all 20 locations in bounded batches; optional refresh runs every 15 minutes while the page is visible. Results are browser-session state, not a persistent monitoring service. Grey = not assessed; teal = within pattern (not safety); red = unusual; amber = stale (older day or over two hours); purple = unavailable. Manual exercises never populate regional results. Ranking uses raw scores across separate models, not comparable disaster probabilities.

Gemini explains browser-reported inputs and scores, not causal feature attribution. Sign-in and shared Copilot rate limits apply. Existing Supabase and Gemini environment configuration is required. Preview OAuth redirects must allow the exact preview origin plus /console.

## Release smoke checks

- Latest Vercel preview builds successfully.
- Model loads; ordinary manual scenario and extreme hypothetical precipitation scenario return a score.
- Recent assessment date is yesterday in IST; assess all districts and confirm five counters sum to 20, failures shown as unavailable.
- Click markers and compare inputs and scores with selected district; enable refresh and confirm behavior after an interval; confirm manual exercise does not change map.
- Sign in on same origin, generate Gemini explanation; verify no-session requests rejected and shared limit enforced.
- After approved merge, repeat production smoke checks and retain previous deployment for rollback.

Evidence so far: successful preview build d2a57e7; earlier preview user-tested recent weather, authentication, Gemini and map; latest preview user screenshot shows several successful batch assessments. Full counter, refresh interval, extreme UI scenario, negative auth/rate tests and production smoke checks are not yet confirmed.
