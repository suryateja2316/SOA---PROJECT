const STORAGE_KEY_MAPS_API = "buildasset_google_maps_key";
const STORAGE_KEY_GEOCODE_CACHE = "buildasset_geocode_cache_v1";

export const DEFAULT_MAP_CENTER = { lat: 17.385, lng: 78.4867 };

const KNOWN_HUBS = [
  { keywords: ["mumbai", "navi mumbai", "thane", "bhiwandi"], lat: 19.076, lng: 72.8777 },
  { keywords: ["pune", "chakan", "pimpri", "hinjewadi"], lat: 18.5204, lng: 73.8567 },
  { keywords: ["delhi", "new delhi", "noida", "gurgaon", "gurugram"], lat: 28.6139, lng: 77.209 },
  { keywords: ["bengaluru", "bangalore", "whitefield", "electronic city"], lat: 12.9716, lng: 77.5946 },
  { keywords: ["hyderabad", "secunderabad", "gachibowli", "hitech"], lat: 17.385, lng: 78.4867 },
  { keywords: ["chennai", "sriperumbudur", "ennore"], lat: 13.0827, lng: 80.2707 },
  { keywords: ["vijayawada", "guntur", "amaravati", "klu", "vaddeswaram"], lat: 16.5062, lng: 80.648 },
  { keywords: ["visakhapatnam", "vizag"], lat: 17.6868, lng: 83.2185 },
  { keywords: ["ahmedabad", "sanand", "gandhinagar"], lat: 23.0225, lng: 72.5714 },
  { keywords: ["surat", "hazira"], lat: 21.1702, lng: 72.8311 },
  { keywords: ["kolkata", "howrah", "haldia"], lat: 22.5726, lng: 88.3639 },
  { keywords: ["nagpur", "mihan"], lat: 21.1458, lng: 79.0882 },
  { keywords: ["jaipur", "sitapura"], lat: 26.9124, lng: 75.7873 },
  { keywords: ["kochi", "cochin", "ernakulam"], lat: 9.9312, lng: 76.2673 },
  { keywords: ["lucknow", "kanpur"], lat: 26.8467, lng: 80.9462 },
  { keywords: ["indore", "pithampur"], lat: 22.7196, lng: 75.8577 },
  { keywords: ["bhubaneswar", "cuttack"], lat: 20.2961, lng: 85.8245 },
  { keywords: ["chandigarh", "mohali"], lat: 30.7333, lng: 76.7794 }
];

export const GOOGLE_MAPS_DARK_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#1c2026" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#1c2026" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8c96a6" }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#d4dbe6" }] },
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#768090" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#1f2824" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#688274" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2b313b" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#191d24" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#9da7b7" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#434a54" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#22262d" }] },
  { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#eab366" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#232933" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#141920" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#5c6c82" }] }
];

export const GOOGLE_MAPS_LIGHT_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#f6f4ef" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#4b4a46" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#faf9f6" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#e6ece3" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
  { featureType: "road.arterial", elementType: "labels.text.fill", stylers: [{ color: "#66645e" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#ebe3d5" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#d9ccb4" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#dce6ef" }] }
];

const memoryGeocodeCache = loadGeocodeCache();
let activeLoaderPromise = null;
let loadedApiKey = "";

function loadGeocodeCache() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GEOCODE_CACHE);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveGeocodeCache() {
  try {
    localStorage.setItem(
      STORAGE_KEY_GEOCODE_CACHE,
      JSON.stringify(memoryGeocodeCache)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredGoogleMapsKey() {
  try {
    return localStorage.getItem(STORAGE_KEY_MAPS_API) || "";
  } catch {
    return "";
  }
}

export function setStoredGoogleMapsKey(apiKey) {
  const clean = String(apiKey || "").trim();
  try {
    if (clean) {
      localStorage.setItem(STORAGE_KEY_MAPS_API, clean);
    } else {
      localStorage.removeItem(STORAGE_KEY_MAPS_API);
    }
  } catch {
    // Ignore storage errors
  }
  return clean;
}

export function getGoogleMapsApiKey() {
  const envKey = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
  if (envKey) return envKey;
  return getStoredGoogleMapsKey();
}

/**
 * Dynamically loads the Google Maps JavaScript API script once for the given key.
 * Rejects cleanly on network failures or Google Maps authentication errors.
 */
export function loadGoogleMaps(apiKey) {
  const cleanKey = String(apiKey || "").trim();
  if (!cleanKey) {
    return Promise.reject(new Error("Google Maps API key is not configured."));
  }

  if (window.google?.maps && loadedApiKey === cleanKey) {
    return Promise.resolve(window.google.maps);
  }

  if (activeLoaderPromise && loadedApiKey === cleanKey) {
    return activeLoaderPromise;
  }

  // Remove stale script if user switched keys at runtime
  const existingScript = document.getElementById("google-maps-js-sdk");
  if (existingScript && loadedApiKey !== cleanKey) {
    existingScript.remove();
    delete window.google;
  }

  loadedApiKey = cleanKey;

  activeLoaderPromise = new Promise((resolve, reject) => {
    const callbackName = "__buildAssetGoogleMapsReady";
    let settled = false;

    const cleanup = () => {
      delete window[callbackName];
    };

    window.gm_authFailure = () => {
      if (settled) return;
      settled = true;
      activeLoaderPromise = null;
      cleanup();
      reject(
        new Error(
          "Google Maps authentication failed. Verify your API key, billing, and Maps JavaScript API permissions."
        )
      );
    };

    window[callbackName] = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (window.google?.maps) {
        resolve(window.google.maps);
      } else {
        activeLoaderPromise = null;
        reject(new Error("Google Maps loaded without window.google.maps."));
      }
    };

    const script = document.createElement("script");
    script.id = "google-maps-js-sdk";
    script.async = true;
    script.defer = true;
    const params = new URLSearchParams({
      key: cleanKey,
      libraries: "places,geometry",
      callback: callbackName,
      v: "weekly"
    });
    script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
    script.onerror = () => {
      if (settled) return;
      settled = true;
      activeLoaderPromise = null;
      cleanup();
      reject(new Error("Failed to load Google Maps script. Check your network connection."));
    };

    document.head.appendChild(script);
  });

  return activeLoaderPromise;
}

/**
 * Extracts explicit lat/lng coordinates from common backend record field names.
 */
export function extractCoordinates(record, kind = "current") {
  if (!record || typeof record !== "object") return null;

  const pairsByKind = {
    current: [
      ["currentLat", "currentLng"],
      ["currentLatitude", "currentLongitude"],
      ["latitude", "longitude"],
      ["lat", "lng"]
    ],
    source: [
      ["sourceLat", "sourceLng"],
      ["originLat", "originLng"],
      ["sourceLatitude", "sourceLongitude"]
    ],
    destination: [
      ["destinationLat", "destinationLng"],
      ["destLat", "destLng"],
      ["destinationLatitude", "destinationLongitude"]
    ]
  };

  const pairs = pairsByKind[kind] || pairsByKind.current;
  for (const [latKey, lngKey] of pairs) {
    const lat = Number(record[latKey]);
    const lng = Number(record[lngKey]);
    if (
      record[latKey] !== undefined &&
      record[latKey] !== null &&
      record[latKey] !== "" &&
      record[lngKey] !== undefined &&
      record[lngKey] !== null &&
      record[lngKey] !== "" &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180
    ) {
      return { lat, lng };
    }
  }

  return null;
}

function hashString(value) {
  let hash = 2166136261;
  const text = String(value || "");
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/**
 * Parses `"lat, lng"` strings or resolves known hub/site names deterministically.
 */
export function resolveFallbackCoordinate(locationText, seedOffset = 0) {
  const clean = String(locationText || "").trim();
  const coordMatch = clean.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lng = Number(coordMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng, isApproximate: false };
    }
  }

  const lower = clean.toLowerCase();
  const matchedHub = KNOWN_HUBS.find(hub =>
    hub.keywords.some(keyword => lower.includes(keyword))
  );

  const hash = hashString(`${lower || "yard"}-${seedOffset}`);
  const jitterLat = ((hash % 100) - 50) * 0.0018;
  const jitterLng = (((hash >> 7) % 100) - 50) * 0.0018;

  if (matchedHub) {
    return {
      lat: Number((matchedHub.lat + jitterLat).toFixed(6)),
      lng: Number((matchedHub.lng + jitterLng).toFixed(6)),
      isApproximate: true
    };
  }

  const hub = KNOWN_HUBS[hash % KNOWN_HUBS.length] || {
    lat: DEFAULT_MAP_CENTER.lat,
    lng: DEFAULT_MAP_CENTER.lng
  };

  return {
    lat: Number((hub.lat + jitterLat * 2).toFixed(6)),
    lng: Number((hub.lng + jitterLng * 2).toFixed(6)),
    isApproximate: true
  };
}

/**
 * Geocodes a location string via Google Maps Geocoder with caching and fallback.
 */
export async function geocodeAddress(geocoder, locationText, seedOffset = 0) {
  const clean = String(locationText || "").trim();
  if (!clean) {
    return resolveFallbackCoordinate("yard", seedOffset);
  }

  const coordMatch = clean.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    return {
      lat: Number(coordMatch[1]),
      lng: Number(coordMatch[2]),
      isApproximate: false
    };
  }

  const cacheKey = clean.toLowerCase();
  if (memoryGeocodeCache[cacheKey]) {
    return memoryGeocodeCache[cacheKey];
  }

  if (!geocoder) {
    return resolveFallbackCoordinate(clean, seedOffset);
  }

  try {
    const result = await new Promise((resolve, reject) => {
      geocoder.geocode({ address: clean }, (results, status) => {
        if (status === "OK" && results?.[0]?.geometry?.location) {
          const loc = results[0].geometry.location;
          resolve({
            lat: Number(loc.lat().toFixed(6)),
            lng: Number(loc.lng().toFixed(6)),
            formattedAddress: results[0].formatted_address,
            isApproximate: false
          });
        } else {
          reject(new Error(`Geocode failed: ${status}`));
        }
      });
    });

    memoryGeocodeCache[cacheKey] = result;
    saveGeocodeCache();
    return result;
  } catch {
    return resolveFallbackCoordinate(clean, seedOffset);
  }
}

/**
 * Fetches a driving route polyline between origin and destination using Google DirectionsService,
 * falling back to a smooth geodesic line when Directions API is unavailable.
 */
export async function fetchDrivingRoute(directionsService, origin, destination) {
  if (!origin || !destination) return null;

  if (directionsService && window.google?.maps?.TravelMode) {
    try {
      const response = await new Promise((resolve, reject) => {
        directionsService.route(
          {
            origin,
            destination,
            travelMode: window.google.maps.TravelMode.DRIVING
          },
          (result, status) => {
            if (status === "OK" && result?.routes?.[0]) {
              resolve(result);
            } else {
              reject(new Error(`Directions status: ${status}`));
            }
          }
        );
      });

      const route = response.routes[0];
      const leg = route.legs?.[0];
      const path = (route.overview_path || []).map(point => ({
        lat: point.lat(),
        lng: point.lng()
      }));

      if (path.length >= 2) {
        return {
          path,
          distanceMeters: leg?.distance?.value ?? Math.round(haversineDistanceKm(origin, destination) * 1000),
          distanceText: leg?.distance?.text || `${haversineDistanceKm(origin, destination).toFixed(1)} km`,
          durationSeconds: leg?.duration?.value ?? null,
          durationText: leg?.duration?.text || null,
          isRoadRoute: true
        };
      }
    } catch {
      // Fall back to direct geodesic route below
    }
  }

  const steps = 24;
  const fallbackPath = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    fallbackPath.push({
      lat: origin.lat + (destination.lat - origin.lat) * t,
      lng: origin.lng + (destination.lng - origin.lng) * t
    });
  }

  const distanceKm = haversineDistanceKm(origin, destination);
  const estimatedHours = distanceKm / 48;
  const durationSeconds = Math.max(60, Math.round(estimatedHours * 3600));

  return {
    path: fallbackPath,
    distanceMeters: Math.round(distanceKm * 1000),
    distanceText: `${distanceKm.toFixed(1)} km`,
    durationSeconds,
    durationText: formatDuration(durationSeconds),
    isRoadRoute: false
  };
}

export function haversineDistanceKm(a, b) {
  if (!a || !b) return 0;
  const toRad = deg => (deg * Math.PI) / 180;
  const earthKm = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * earthKm * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computeBearing(from, to) {
  if (!from || !to) return 0;
  const toRad = deg => (deg * Math.PI) / 180;
  const toDeg = rad => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function interpolateAlongPath(path, progress01) {
  if (!Array.isArray(path) || path.length === 0) {
    return { position: DEFAULT_MAP_CENTER, heading: 0 };
  }
  if (path.length === 1) {
    return { position: path[0], heading: 0 };
  }

  const clamped = Math.max(0, Math.min(1, progress01));
  const segmentLengths = [];
  let totalLength = 0;

  for (let i = 0; i < path.length - 1; i += 1) {
    const len = haversineDistanceKm(path[i], path[i + 1]);
    segmentLengths.push(len);
    totalLength += len;
  }

  if (totalLength === 0) {
    return { position: path[0], heading: 0 };
  }

  const targetDist = totalLength * clamped;
  let accumulated = 0;

  for (let i = 0; i < segmentLengths.length; i += 1) {
    const segLen = segmentLengths[i];
    if (accumulated + segLen >= targetDist || i === segmentLengths.length - 1) {
      const localT = segLen > 0 ? Math.min(1, Math.max(0, (targetDist - accumulated) / segLen)) : 0;
      const start = path[i];
      const end = path[i + 1];
      return {
        position: {
          lat: start.lat + (end.lat - start.lat) * localT,
          lng: start.lng + (end.lng - start.lng) * localT
        },
        heading: Math.round(computeBearing(start, end))
      };
    }
    accumulated += segLen;
  }

  const last = path[path.length - 1];
  const prev = path[path.length - 2];
  return {
    position: last,
    heading: Math.round(computeBearing(prev, last))
  };
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (total < 60) return `${total}s`;
  const mins = Math.round(total / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

/**
 * Generates a rotated SVG marker data URL for Google Maps vehicle pins.
 */
export function createVehicleIconDataUrl(tone = "warning", heading = 0, isSelected = false) {
  const palette = {
    positive: { fill: "#36b37e", stroke: "#0e291d" },
    warning: { fill: "#eab354", stroke: "#2b1d05" },
    negative: { fill: "#e05a4f", stroke: "#2b0c09" },
    neutral: { fill: "#5b9cf6", stroke: "#0d2240" }
  };
  const colors = palette[tone] || palette.neutral;
  const size = isSelected ? 44 : 36;
  const ring = isSelected
    ? `<circle cx="24" cy="24" r="21" fill="none" stroke="${colors.fill}" stroke-width="2" stroke-opacity="0.65"/>`
    : "";

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">
      ${ring}
      <g transform="rotate(${Math.round(heading)} 24 24)">
        <circle cx="24" cy="24" r="15" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="2.5"/>
        <path d="M24 11 L32 29 L24 25 L16 29 Z" fill="${colors.stroke}"/>
      </g>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
