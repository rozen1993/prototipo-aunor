# Visor FEN 2026-27 · Red Vial N.° 4

Prototipo web del visor de sectores (Vite + Leaflet + reproductor de YouTube).

## Desarrollo

```bash
cd app
npm ci
npm run dev
```

## Despliegue (Vercel)

`vercel.json` ya define la instalación, la compilación y la carpeta de salida (`app/dist`).
Variable opcional: `VITE_ESRI_KEY` (clave de ArcGIS Location Platform), configurada en Vercel, nunca en el código.
