# EcoRoutes v2 — Emissions-first Bengaluru mobility twin

This release adds a climate-first EcoRoutes dashboard as a self-contained project archive.

- React + TypeScript frontend, Express + JSON backend
- Satellite / normal interactive map, A/B route pins and OSRM road geometry
- OpenStreetMap EV charging points in the selected route corridor
- EV / petrol / BMTC-style bus / metro / two-wheeler / walk emissions comparison
- Green EV theme, warmer high-emission theme and animated exhaust haze
- Working navigation modules, fare estimates, time and cost comparison
- CSV export and transparent illustrative emission factors

The complete project is supplied in `EcoRoutes-v2.zip.b64` in this folder. Decode it with:

```sh
base64 -d EcoRoutes-v2.zip.b64 > EcoRoutes-v2.zip
unzip EcoRoutes-v2.zip
```

See the archive README for setup, data assumptions and limitations.