import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getStatusTone } from "../services";
import { DEFAULT_MAP_CENTER } from "../utils/googleMaps";

const TILE_LAYERS = {
  roadmap: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri"
  },
  hybrid: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri"
  },
  terrain: {
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: 'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a>'
  }
};

function makeVehicleIcon(vehicle, selected) {
  const color = getStatusTone(vehicle.status) === "good" ? "#36b37e" : "#eab354";
  const heading = Number(vehicle.heading) || 0;
  return L.divIcon({
    className: "vehicle-map-marker-wrap",
    html: `<div class="vehicle-map-marker ${selected ? "selected" : ""}" style="--marker-color:${color};--marker-heading:${heading}deg"><span>➤</span></div>`,
    iconSize: [selected ? 42 : 34, selected ? 42 : 34],
    iconAnchor: [selected ? 21 : 17, selected ? 21 : 17]
  });
}

function MapViewport({ vehicles, selectedVehicleId, userGpsLocation, followSelected, fitBoundsSignal }) {
  const map = useMap();
  useEffect(() => {
    const selected = vehicles.find(vehicle => vehicle.id === selectedVehicleId);
    if (followSelected && selected?.position) {
      map.panTo([selected.position.lat, selected.position.lng]);
      if (map.getZoom() < 10) map.setZoom(11);
    }
  }, [map, vehicles, selectedVehicleId, followSelected]);

  useEffect(() => {
    if (!fitBoundsSignal) return;
    const points = vehicles.flatMap(vehicle => [vehicle.position, vehicle.origin, vehicle.destination])
      .filter(Boolean).map(point => [point.lat, point.lng]);
    if (userGpsLocation) points.push([userGpsLocation.lat, userGpsLocation.lng]);
    if (points.length) map.fitBounds(points, { padding: [48, 48], maxZoom: 12 });
  }, [map, fitBoundsSignal, vehicles, userGpsLocation]);

  useEffect(() => {
    if (fitBoundsSignal) return;
    const points = vehicles.map(vehicle => vehicle.position).filter(Boolean)
      .map(point => [point.lat, point.lng]);
    if (points.length > 1) map.fitBounds(points, { padding: [48, 48], maxZoom: 12 });
  // Fit initial markers only once when vehicles first arrive.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, vehicles.length]);
  return null;
}

export function VehicleTrackingMap({
  vehicles,
  selectedVehicleId,
  userGpsLocation,
  followSelected,
  mapType,
  fitBoundsSignal,
  onSelectVehicle
}) {
  const layer = TILE_LAYERS[mapType] || TILE_LAYERS.roadmap;
  const selected = vehicles.find(vehicle => vehicle.id === selectedVehicleId);
  const center = selected?.position || vehicles[0]?.position || DEFAULT_MAP_CENTER;
  const overlays = useMemo(() => {
    if (!selected) return [];
    const path = selected.routePath?.length >= 2
      ? selected.routePath
      : selected.origin && selected.destination ? [selected.origin, selected.destination] : [];
    return path.map(point => [point.lat, point.lng]);
  }, [selected]);

  return (
    <div className="tracking-map-wrap">
      <MapContainer center={[center.lat, center.lng]} zoom={6} className="tracking-map-canvas" scrollWheelZoom>
        <TileLayer
          key={mapType}
          url={layer.url}
          attribution={layer.attribution}
          maxZoom={19}
        />
        {mapType === "hybrid" && (
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            opacity={0.65}
            maxZoom={19}
          />
        )}
        <MapViewport
          vehicles={vehicles}
          selectedVehicleId={selectedVehicleId}
          userGpsLocation={userGpsLocation}
          followSelected={followSelected}
          fitBoundsSignal={fitBoundsSignal}
        />
        {overlays.length > 1 && <Polyline positions={overlays} pathOptions={{ color: "#5b9cf6", weight: 5, opacity: 0.85 }} />}
        {selected?.origin && <Marker position={[selected.origin.lat, selected.origin.lng]} icon={L.divIcon({ className: "route-point origin", html: "A", iconSize: [24, 24], iconAnchor: [12, 12] })} />}
        {selected?.destination && <Marker position={[selected.destination.lat, selected.destination.lng]} icon={L.divIcon({ className: "route-point destination", html: "B", iconSize: [24, 24], iconAnchor: [12, 12] })} />}
        {vehicles.filter(vehicle => vehicle.position).map(vehicle => (
          <Marker
            key={vehicle.id}
            position={[vehicle.position.lat, vehicle.position.lng]}
            icon={makeVehicleIcon(vehicle, vehicle.id === selectedVehicleId)}
            eventHandlers={{ click: () => onSelectVehicle?.(vehicle.id) }}
            title={vehicle.label}
          />
        ))}
        {userGpsLocation && <Marker position={[userGpsLocation.lat, userGpsLocation.lng]} icon={L.divIcon({ className: "gps-map-marker", html: "<span></span>", iconSize: [20, 20], iconAnchor: [10, 10] })} title="Your device GPS location" />}
      </MapContainer>
      <div className="map-provider-credit">Map data and imagery by the selected tile provider</div>
    </div>
  );
}
