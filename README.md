# BuildAsset Fleet and Dispatch

BuildAsset is a React frontend for fleet, equipment, rental, contractor, and dispatch operations. It connects to the SOA API gateway and includes live vehicle tracking with map layers that do not need a Google Maps API key.

## Requirements

- Node.js 20.19+ or 22.12+
- The SOA API gateway, when using live backend data

## Run locally

```sh
npm install
cp .env.example .env
npm run dev
```

Set `VITE_API_BASE_URL` in `.env` if the API gateway is not available at `http://localhost:8080`.

## Map layers

The tracking page uses Leaflet with OpenStreetMap road tiles, Esri satellite imagery, and OpenTopoMap terrain tiles. Map layers need an internet connection and display their provider attribution. Google Maps links can still be opened externally; loading Google Maps inside the app is not required.

## Production build

```sh
npm run build
npm run preview
```
