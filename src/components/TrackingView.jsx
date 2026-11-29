import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  Gauge,
  LocateFixed,
  MapPin,
  Maximize2,
  Navigation,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Route,
  Search,
  Truck,
  Wrench,
  X
} from "lucide-react";
import {
  formatStatusLabel,
  getRecordId,
  getStatusTone,
  normaliseStatus,
  resolveRecordLabel
} from "../services";
import {
  extractCoordinates,
  fetchDrivingRoute,
  formatDuration,
  geocodeAddress,
  haversineDistanceKm,
  interpolateAlongPath,
  resolveFallbackCoordinate,
} from "../utils/googleMaps";
import { VehicleTrackingMap } from "./VehicleTrackingMap";

const DEMO_VEHICLES = [
  {
    id: "demo-1",
    sourceType: "demo",
    label: "CAT 320D Excavator (Demo)",
    sublabel: "Demo Dispatch · Hyderabad Yard → Vijayawada Site",
    status: "IN_TRANSIT",
    originLabel: "Hyderabad, Telangana",
    destinationLabel: "Vijayawada, Andhra Pradesh",
    dispatchDate: "Live demo",
    contractorLabel: "Deccan Infra Works",
    vehicleType: "Excavator"
  },
  {
    id: "demo-2",
    sourceType: "demo",
    label: "Volvo FMX Tipper Truck (Demo)",
    sublabel: "Demo Dispatch · Pune Chakan Yard → Mumbai Metro Site",
    status: "IN_TRANSIT",
    originLabel: "Pune, Maharashtra",
    destinationLabel: "Mumbai, Maharashtra",
    dispatchDate: "Live demo",
    contractorLabel: "Sahyadri Builders",
    vehicleType: "Dump Truck"
  }
];

function getInitialProgress(status) {
  const norm = normaliseStatus(status);
  if (norm === "DELIVERED") return 1;
  if (norm === "IN_TRANSIT") return 0.36;
  return 0;
}

export function TrackingView({
  data,
  theme,
  initialTarget,
  loading,
  onClearTarget,
  onInspectRecord,
  onUpdateRecord,
  onQuickCreate,
  onRefresh
}) {
  const [mapsServices, setMapsServices] = useState(null);
  const [resolvedRoutes, setResolvedRoutes] = useState({});
  const [progressOverrides, setProgressOverrides] = useState({});
  const [manualPositions, setManualPositions] = useState({});

  const [filterTab, setFilterTab] = useState("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [demoEnabled, setDemoEnabled] = useState(false);

  const [mapType, setMapType] = useState("roadmap");
  const [followSelected, setFollowSelected] = useState(true);
  const [fitBoundsSignal, setFitBoundsSignal] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [simSpeed, setSimSpeed] = useState(1);

  const [gpsActive, setGpsActive] = useState(false);
  const [gpsLocation, setGpsLocation] = useState(null);
  const [gpsError, setGpsError] = useState("");
  const gpsWatchIdRef = useRef(null);

  const [autoSync, setAutoSync] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState("");

  // Build base trackable vehicles from Dispatches + Equipment
  const baseVehicles = useMemo(() => {
    const dispatches = data?.dispatches || [];
    const equipment = data?.equipment || [];
    const rentals = data?.rentals || [];

    const activeEquipmentIds = new Set();

    const dispatchVehicles = dispatches.map((dispatch, index) => {
      const id = getRecordId(dispatch);
      const equip = equipment.find(
        item => String(getRecordId(item)) === String(dispatch.equipmentId)
      );
      const rental = rentals.find(
        item => String(getRecordId(item)) === String(dispatch.rentalId)
      );
      const contractorLabel = rental?.contractorId
        ? resolveRecordLabel("contractors", rental.contractorId, data)
        : null;

      if (dispatch.equipmentId !== undefined && dispatch.equipmentId !== null) {
        activeEquipmentIds.add(String(dispatch.equipmentId));
      }

      const originLabel =
        dispatch.sourceLocation || equip?.location || "Origin yard";
      const destinationLabel = dispatch.destinationLocation || "Destination site";

      return {
        id: `dispatch-${id ?? index}`,
        recordId: id,
        sourceType: "dispatch",
        record: dispatch,
        linkedEquipment: equip || null,
        linkedRental: rental || null,
        contractorLabel,
        label: equip?.name || `Dispatch #${id ?? index + 1}`,
        vehicleType: equip?.type || "Dispatch vehicle",
        sublabel: `${originLabel} → ${destinationLabel}`,
        status: dispatch.status || "PENDING",
        originLabel,
        destinationLabel,
        dispatchDate: dispatch.dispatchDate || "",
        explicitOrigin: extractCoordinates(dispatch, "source"),
        explicitDestination: extractCoordinates(dispatch, "destination"),
        explicitCurrent:
          extractCoordinates(dispatch, "current") ||
          extractCoordinates(equip, "current")
      };
    });

    const equipmentVehicles = equipment
      .filter(item => !activeEquipmentIds.has(String(getRecordId(item))))
      .map((item, index) => {
        const id = getRecordId(item);
        return {
          id: `equipment-${id ?? index}`,
          recordId: id,
          sourceType: "equipment",
          record: item,
          linkedEquipment: item,
          linkedRental: null,
          contractorLabel: null,
          label: item.name || `Equipment #${id ?? index + 1}`,
          vehicleType: item.type || "Machinery",
          sublabel: item.location || "Yard location unspecified",
          status: item.status || "AVAILABLE",
          originLabel: item.location || "Main yard",
          destinationLabel: "",
          dispatchDate: "",
          explicitOrigin: extractCoordinates(item, "current"),
          explicitDestination: null,
          explicitCurrent: extractCoordinates(item, "current")
        };
      });

    const combined = [...dispatchVehicles, ...equipmentVehicles];
    if (combined.length === 0 && demoEnabled) {
      return DEMO_VEHICLES;
    }
    return combined;
  }, [data, demoEnabled]);

  // Resolve geocoded points & driving routes whenever baseVehicles or mapsServices change
  useEffect(() => {
    if (baseVehicles.length === 0) return undefined;

    let cancelled = false;
    const geocoder = mapsServices?.geocoder || null;
    const directionsService = mapsServices?.directionsService || null;

    async function resolveAll() {
      const nextEntries = await Promise.all(
        baseVehicles.map(async (vehicle, index) => {
          const origin =
            vehicle.explicitOrigin ||
            (await geocodeAddress(geocoder, vehicle.originLabel, index + 1));

          const destination = vehicle.destinationLabel
            ? vehicle.explicitDestination ||
              (await geocodeAddress(geocoder, vehicle.destinationLabel, index + 101))
            : null;

          let routeData = null;
          if (origin && destination) {
            routeData = await fetchDrivingRoute(
              directionsService,
              origin,
              destination
            );
          }

          return [
            vehicle.id,
            {
              origin,
              destination,
              routePath: routeData?.path || null,
              distanceMeters: routeData?.distanceMeters ?? null,
              distanceText: routeData?.distanceText || null,
              durationSeconds: routeData?.durationSeconds ?? null,
              durationText: routeData?.durationText || null,
              isRoadRoute: Boolean(routeData?.isRoadRoute)
            }
          ];
        })
      );

      if (cancelled) return;
      setResolvedRoutes(prev => {
        const updated = { ...prev };
        nextEntries.forEach(([id, value]) => {
          updated[id] = value;
        });
        return updated;
      });
    }

    resolveAll();

    return () => {
      cancelled = true;
    };
  }, [baseVehicles, mapsServices]);

  // Merge resolved route coordinates, playback progress, and manual/GPS overrides
  const vehicles = useMemo(() => {
    return baseVehicles.map((item, index) => {
      const resolved = resolvedRoutes[item.id] || {};
      const origin =
        resolved.origin ||
        item.explicitOrigin ||
        resolveFallbackCoordinate(item.originLabel, index + 1);
      const destination = item.destinationLabel
        ? resolved.destination ||
          item.explicitDestination ||
          resolveFallbackCoordinate(item.destinationLabel, index + 101)
        : null;

      const routePath =
        resolved.routePath ||
        (origin && destination ? [origin, destination] : null);

      const progress =
        progressOverrides[item.id] !== undefined
          ? progressOverrides[item.id]
          : getInitialProgress(item.status);

      const manualPos = manualPositions[item.id] || null;

      let position = origin;
      let heading = 0;

      if (manualPos) {
        position = manualPos;
        heading = manualPos.heading ?? 0;
      } else if (item.explicitCurrent) {
        position = item.explicitCurrent;
      } else if (routePath && routePath.length >= 2) {
        const interpolated = interpolateAlongPath(routePath, progress);
        position = interpolated.position;
        heading = interpolated.heading;
      }

      const normStatus = normaliseStatus(item.status);
      const isMoving =
        normStatus === "IN_TRANSIT" ||
        (isPlaying && item.id === (selectedId || baseVehicles[0]?.id));
      const speedKmh = manualPos?.speedKmh ?? (isMoving && progress < 1 ? 52 : 0);

      const totalKm =
        resolved.distanceMeters != null
          ? resolved.distanceMeters / 1000
          : origin && destination
            ? haversineDistanceKm(origin, destination)
            : 0;
      const remainingKm = Math.max(0, totalKm * (1 - progress));
      const etaSeconds =
        resolved.durationSeconds != null
          ? Math.round(resolved.durationSeconds * (1 - progress))
          : remainingKm > 0
            ? Math.round((remainingKm / 48) * 3600)
            : 0;

      return {
        ...item,
        origin,
        destination,
        routePath,
        progress,
        position,
        heading,
        speedKmh,
        totalKm,
        remainingKm,
        distanceText: resolved.distanceText || (totalKm > 0 ? `${totalKm.toFixed(1)} km` : "—"),
        etaText:
          normStatus === "DELIVERED" || progress >= 1
            ? "Arrived"
            : etaSeconds > 0
              ? formatDuration(etaSeconds)
              : "—",
        isRoadRoute: Boolean(resolved.isRoadRoute),
        hasManualPin: Boolean(manualPos)
      };
    });
  }, [
    baseVehicles,
    resolvedRoutes,
    progressOverrides,
    manualPositions,
    isPlaying,
    selectedId
  ]);

  // Resolve target passed from Dispatches / Equipment / DetailDrawer
  const targetVehicleId = useMemo(() => {
    if (!initialTarget) return null;
    const prefix = initialTarget.serviceKey === "equipment" ? "equipment-" : "dispatch-";
    const directId = `${prefix}${initialTarget.id}`;
    if (vehicles.some(v => v.id === directId)) return directId;

    // If an equipment unit has an active dispatch, select that dispatch
    if (initialTarget.serviceKey === "equipment") {
      const linked = vehicles.find(
        v => String(v.linkedEquipment ? getRecordId(v.linkedEquipment) : "") === String(initialTarget.id)
      );
      if (linked) return linked.id;
    }
    return null;
  }, [initialTarget, vehicles]);

  const effectiveSelectedId = useMemo(() => {
    if (targetVehicleId) return targetVehicleId;
    if (selectedId && vehicles.some(v => v.id === selectedId)) return selectedId;
    const firstInTransit = vehicles.find(
      v => normaliseStatus(v.status) === "IN_TRANSIT"
    );
    return firstInTransit?.id || vehicles[0]?.id || null;
  }, [targetVehicleId, selectedId, vehicles]);

  const selectedVehicle = useMemo(
    () => vehicles.find(v => v.id === effectiveSelectedId) || null,
    [vehicles, effectiveSelectedId]
  );

  // Filter sidebar vehicle list
  const filteredVehicles = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return vehicles.filter(item => {
      const norm = normaliseStatus(item.status);
      if (filterTab === "TRANSIT" && !["IN_TRANSIT", "PENDING"].includes(norm)) {
        return false;
      }
      if (filterTab === "EQUIPMENT" && item.sourceType !== "equipment") {
        return false;
      }
      if (!query) return true;
      const haystack = [
        item.label,
        item.sublabel,
        item.vehicleType,
        item.originLabel,
        item.destinationLabel,
        item.status,
        item.recordId
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [vehicles, filterTab, searchTerm]);

  // Playback loop along selected vehicle route
  useEffect(() => {
    if (!isPlaying || !effectiveSelectedId) return undefined;
    const target = vehicles.find(v => v.id === effectiveSelectedId);
    if (!target?.routePath || target.routePath.length < 2) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      setProgressOverrides(prev => {
        const current =
          prev[effectiveSelectedId] !== undefined
            ? prev[effectiveSelectedId]
            : getInitialProgress(target.status);
        const step = 0.008 * simSpeed;
        const next = current + step;
        if (next >= 1) {
          setIsPlaying(false);
          return { ...prev, [effectiveSelectedId]: 1 };
        }
        return { ...prev, [effectiveSelectedId]: next };
      });
    }, 250);

    return () => window.clearInterval(timer);
  }, [isPlaying, effectiveSelectedId, simSpeed, vehicles]);

  // Auto-sync backend polling
  useEffect(() => {
    if (!autoSync || !onRefresh) return undefined;
    const timer = window.setInterval(() => {
      onRefresh();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [autoSync, onRefresh]);

  // Clean up geolocation watcher on unmount
  useEffect(() => {
    return () => {
      if (gpsWatchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      }
    };
  }, []);

  const handleSelectVehicle = useCallback(
    vehicleId => {
      setSelectedId(vehicleId);
      setIsPlaying(false);
      onClearTarget?.();
    },
    [onClearTarget]
  );

  function toggleGpsTracking() {
    if (gpsActive) {
      if (gpsWatchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
      setGpsActive(false);
      return;
    }

    if (!navigator.geolocation) {
      setGpsError("Geolocation is not supported by this browser.");
      return;
    }

    setGpsError("");
    setGpsActive(true);
    gpsWatchIdRef.current = navigator.geolocation.watchPosition(
      pos => {
        setGpsLocation({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
          heading: Number.isFinite(pos.coords.heading) ? Math.round(pos.coords.heading) : 0,
          speedKmh:
            Number.isFinite(pos.coords.speed) && pos.coords.speed !== null
              ? Math.round(pos.coords.speed * 3.6)
              : 0
        });
      },
      err => {
        setGpsError(err?.message || "Unable to read device GPS coordinates.");
        setGpsActive(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
  }

  function handlePinGpsToSelected() {
    if (!selectedVehicle || !gpsLocation) return;
    setManualPositions(prev => ({
      ...prev,
      [selectedVehicle.id]: {
        lat: gpsLocation.lat,
        lng: gpsLocation.lng,
        heading: gpsLocation.heading || 0,
        speedKmh: gpsLocation.speedKmh || 0
      }
    }));
    setStatusFeedback(
      `Pinned ${selectedVehicle.label} to live GPS (${gpsLocation.lat.toFixed(4)}, ${gpsLocation.lng.toFixed(4)})`
    );
  }

  async function handleSyncLocationToBackend() {
    if (!selectedVehicle || !onUpdateRecord) return;
    const targetEquipment = selectedVehicle.linkedEquipment;
    if (!targetEquipment) return;

    const coords = gpsLocation || selectedVehicle.position;
    if (!coords) return;

    setBusyAction(true);
    setStatusFeedback("");
    try {
      const coordString = `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
      await onUpdateRecord("equipment", targetEquipment, {
        location: coordString
      });
      setStatusFeedback(`Updated equipment location to ${coordString}`);
    } catch (error) {
      setStatusFeedback(error?.message || "Failed to sync location");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDispatchStatusUpdate(nextStatus) {
    if (!selectedVehicle || selectedVehicle.sourceType !== "dispatch" || !onUpdateRecord) {
      return;
    }
    setBusyAction(true);
    setStatusFeedback("");
    try {
      await onUpdateRecord("dispatches", selectedVehicle.record, {
        status: nextStatus
      });
      if (nextStatus === "DELIVERED") {
        setProgressOverrides(prev => ({ ...prev, [selectedVehicle.id]: 1 }));
        setIsPlaying(false);
      } else if (nextStatus === "IN_TRANSIT") {
        setProgressOverrides(prev => ({
          ...prev,
          [selectedVehicle.id]: Math.max(0.1, prev[selectedVehicle.id] ?? 0.25)
        }));
      }
      setStatusFeedback(
        `Dispatch #${selectedVehicle.recordId} marked ${formatStatusLabel(nextStatus)}`
      );
    } catch (error) {
      setStatusFeedback(error?.message || "Failed to update dispatch status");
    } finally {
      setBusyAction(false);
    }
  }

  function handleResetRoute() {
    if (!selectedVehicle) return;
    setIsPlaying(false);
    setManualPositions(prev => {
      const next = { ...prev };
      delete next[selectedVehicle.id];
      return next;
    });
    setProgressOverrides(prev => ({
      ...prev,
      [selectedVehicle.id]: getInitialProgress(selectedVehicle.status)
    }));
  }

  const inTransitCount = vehicles.filter(
    v => normaliseStatus(v.status) === "IN_TRANSIT"
  ).length;
  const pendingCount = vehicles.filter(
    v => normaliseStatus(v.status) === "PENDING"
  ).length;

  const googleMapsExternalUrl = selectedVehicle
    ? selectedVehicle.originLabel && selectedVehicle.destinationLabel
      ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
          selectedVehicle.originLabel
        )}&destination=${encodeURIComponent(selectedVehicle.destinationLabel)}&travelmode=driving`
      : selectedVehicle.position
        ? `https://www.google.com/maps?q=${selectedVehicle.position.lat},${selectedVehicle.position.lng}`
        : null
    : null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Live vehicle tracking</h1>
          <p>
            Track active dispatches, machinery yard locations, routes, and live GPS telemetry on an interactive map
          </p>
        </div>

        <div className="tracking-header-actions">
          <button
            type="button"
            className={`btn ${gpsActive ? "btn-primary" : "btn-secondary"}`}
            onClick={toggleGpsTracking}
          >
            <LocateFixed size={15} strokeWidth={1.5} />
            <span>{gpsActive ? "GPS active" : "Share my GPS"}</span>
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onQuickCreate("dispatches")}
          >
            <Plus size={15} strokeWidth={1.5} />
            <span>Schedule dispatch</span>
          </button>
        </div>
      </div>

      {gpsError && (
        <div className="alert-banner" role="alert">
          <div className="alert-banner-left">
            <span>{gpsError}</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setGpsError("")}
            aria-label="Dismiss GPS error"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
      )}

      {statusFeedback && (
        <div className="alert-banner info" role="status">
          <div className="alert-banner-left">
            <CheckCircle2 size={15} strokeWidth={1.5} />
            <span>{statusFeedback}</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setStatusFeedback("")}
            aria-label="Dismiss status message"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
      )}

      <section className="stats-strip" aria-label="Tracking summary">
        <div className="stat-cell">
          <span className="stat-label-btn">Tracked fleet units</span>
          <strong className="stat-value">{vehicles.length}</strong>
          <span className="stat-meta">
            {data.dispatches.length} dispatches, {data.equipment.length} equipment
          </span>
        </div>

        <div className="stat-cell">
          <span className="stat-label-btn">In transit</span>
          <strong className="stat-value accent">{inTransitCount}</strong>
          <span className="stat-meta">{pendingCount} pending dispatch</span>
        </div>

        <div className="stat-cell">
          <span className="stat-label-btn">Device GPS feed</span>
          <strong className="stat-value cool">
            {gpsLocation ? `${gpsLocation.speedKmh} km/h` : gpsActive ? "Locking" : "Off"}
          </strong>
          <span className="stat-meta">
            {gpsLocation
              ? `${gpsLocation.lat.toFixed(4)}, ${gpsLocation.lng.toFixed(4)} (±${gpsLocation.accuracy}m)`
              : "Enable Share my GPS for live location"}
          </span>
        </div>

        <div className="stat-cell">
          <span className="stat-label-btn">Selected ETA</span>
          <strong className="stat-value">{selectedVehicle?.etaText || "—"}</strong>
          <span className="stat-meta">
            {selectedVehicle?.distanceText !== "—"
              ? `${selectedVehicle.distanceText} total route`
              : "Select a vehicle with route"}
          </span>
        </div>
      </section>

      <section className="tracking-layout">
        <div className="panel tracking-map-panel">
          <div className="tracking-toolbar">
            <div className="toolbar-left">
              <div className="filter-group" role="group" aria-label="Map layer type">
                {["roadmap", "satellite", "hybrid", "terrain"].map(type => (
                  <button
                    key={type}
                    type="button"
                    className={`filter-chip ${mapType === type ? "active" : ""}`}
                    onClick={() => setMapType(type)}
                  >
                    <span>{type.charAt(0).toUpperCase() + type.slice(1)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="toolbar-right">
              <button
                type="button"
                className={`filter-chip ${followSelected ? "active" : ""}`}
                onClick={() => setFollowSelected(prev => !prev)}
              >
                <Navigation size={13} strokeWidth={1.5} />
                <span>Follow</span>
              </button>

              <button
                type="button"
                className={`filter-chip ${autoSync ? "active" : ""}`}
                onClick={() => setAutoSync(prev => !prev)}
              >
                <Radio size={13} strokeWidth={1.5} />
                <span>{autoSync ? "Live 15s" : "Auto-sync"}</span>
              </button>

              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setFitBoundsSignal(prev => prev + 1)}
              >
                <Maximize2 size={14} strokeWidth={1.5} />
                <span>Fit all</span>
              </button>
            </div>
          </div>

          <VehicleTrackingMap
            vehicles={vehicles}
            selectedVehicleId={effectiveSelectedId}
            userGpsLocation={gpsLocation}
            followSelected={followSelected}
            mapType={mapType}
            fitBoundsSignal={fitBoundsSignal}
            onSelectVehicle={handleSelectVehicle}
          />

          {selectedVehicle && selectedVehicle.routePath && selectedVehicle.routePath.length >= 2 && (
            <div className="tracking-controls-bar">
              <div className="playback-buttons">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    if (selectedVehicle.progress >= 1) {
                      setProgressOverrides(prev => ({
                        ...prev,
                        [selectedVehicle.id]: 0
                      }));
                    }
                    setIsPlaying(prev => !prev);
                  }}
                >
                  {isPlaying ? (
                    <Pause size={15} strokeWidth={1.5} />
                  ) : (
                    <Play size={15} strokeWidth={1.5} />
                  )}
                  <span>{isPlaying ? "Pause route" : "Simulate transit"}</span>
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleResetRoute}
                  title="Reset route position"
                >
                  <RotateCcw size={14} strokeWidth={1.5} />
                  <span>Reset</span>
                </button>

                <div className="filter-group" role="group" aria-label="Simulation speed">
                  {[1, 2, 5].map(mult => (
                    <button
                      key={mult}
                      type="button"
                      className={`filter-chip ${simSpeed === mult ? "active" : ""}`}
                      onClick={() => setSimSpeed(mult)}
                    >
                      {mult}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="route-scrubber">
                <span className="mono">
                  {Math.round(selectedVehicle.progress * 100)}%
                </span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(selectedVehicle.progress * 100)}
                  aria-label="Route progress"
                  onChange={event => {
                    const pct = Number(event.target.value) / 100;
                    setManualPositions(prev => {
                      const next = { ...prev };
                      delete next[selectedVehicle.id];
                      return next;
                    });
                    setProgressOverrides(prev => ({
                      ...prev,
                      [selectedVehicle.id]: pct
                    }));
                  }}
                />
                <span className="mono">{selectedVehicle.remainingKm.toFixed(1)} km left</span>
              </div>
            </div>
          )}
        </div>

        <aside className="tracking-sidebar">
          <div className="panel panel-body">
            <div className="panel-header">
              <div>
                <h2>Fleet & dispatches</h2>
                <p>Select any unit to inspect route and live position</p>
              </div>
              {vehicles.length === 0 && (
                <button
                  type="button"
                  className="link-action"
                  onClick={() => setDemoEnabled(true)}
                >
                  Load demo routes
                </button>
              )}
            </div>

            <div className="tracking-search-row">
              <div className="search-field" style={{ width: "100%" }}>
                <Search size={15} strokeWidth={1.5} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Filter vehicle, route or ID"
                  value={searchTerm}
                  onChange={event => setSearchTerm(event.target.value)}
                  aria-label="Filter tracked vehicles"
                />
                {searchTerm && (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => setSearchTerm("")}
                    aria-label="Clear filter"
                  >
                    <X size={14} strokeWidth={1.5} />
                  </button>
                )}
              </div>
            </div>

            <div className="filter-group" style={{ marginBottom: "var(--space-sm)" }}>
              {[
                { key: "ALL", label: "All", count: vehicles.length },
                {
                  key: "TRANSIT",
                  label: "Active transit",
                  count: vehicles.filter(v =>
                    ["IN_TRANSIT", "PENDING"].includes(normaliseStatus(v.status))
                  ).length
                },
                {
                  key: "EQUIPMENT",
                  label: "Yard fleet",
                  count: vehicles.filter(v => v.sourceType === "equipment").length
                }
              ].map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  className={`filter-chip ${filterTab === tab.key ? "active" : ""}`}
                  onClick={() => setFilterTab(tab.key)}
                >
                  <span>{tab.label}</span>
                  <span className="filter-count">{tab.count}</span>
                </button>
              ))}
            </div>

            {filteredVehicles.length === 0 ? (
              <div className="empty-state" style={{ padding: "var(--space-lg) var(--space-sm)" }}>
                <div className="empty-icon" aria-hidden="true">
                  <Truck size={18} strokeWidth={1.5} />
                </div>
                <h3>No vehicles to track</h3>
                <p>
                  Add equipment or schedule a dispatch, or preview map tracking with sample routes.
                </p>
                {!demoEnabled && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setDemoEnabled(true)}
                  >
                    Load demo vehicles
                  </button>
                )}
              </div>
            ) : (
              <div className="tracking-vehicle-list">
                {filteredVehicles.map(vehicle => {
                  const isActive = vehicle.id === effectiveSelectedId;
                  return (
                    <button
                      type="button"
                      key={vehicle.id}
                      className={`tracking-vehicle-item ${isActive ? "active" : ""}`}
                      onClick={() => handleSelectVehicle(vehicle.id)}
                    >
                      <div className="tracking-vehicle-icon" aria-hidden="true">
                        {vehicle.sourceType === "equipment" ? (
                          <Wrench size={15} strokeWidth={1.5} />
                        ) : (
                          <Truck size={15} strokeWidth={1.5} />
                        )}
                      </div>
                      <div className="tracking-vehicle-body">
                        <div className="tracking-vehicle-top">
                          <span className="tracking-vehicle-name">{vehicle.label}</span>
                          <span className={`status-pill ${getStatusTone(vehicle.status)}`}>
                            {formatStatusLabel(vehicle.status)}
                          </span>
                        </div>
                        <div className="tracking-vehicle-sub">{vehicle.sublabel}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {selectedVehicle && (
            <div className="panel panel-body">
              <div className="panel-header">
                <div>
                  <h2>{selectedVehicle.label}</h2>
                  <p>{selectedVehicle.vehicleType}</p>
                </div>
                <span className={`status-pill ${getStatusTone(selectedVehicle.status)}`}>
                  {formatStatusLabel(selectedVehicle.status)}
                </span>
              </div>

              <div className="telemetry-grid">
                <div className="drawer-kv-cell">
                  <span>Coordinates</span>
                  <strong className="mono">
                    {selectedVehicle.position
                      ? `${selectedVehicle.position.lat.toFixed(4)}, ${selectedVehicle.position.lng.toFixed(4)}`
                      : "—"}
                  </strong>
                </div>

                <div className="drawer-kv-cell">
                  <span>
                    <Gauge size={12} style={{ display: "inline", marginRight: 4 }} />
                    Speed / Heading
                  </span>
                  <strong className="mono">
                    {selectedVehicle.speedKmh} km/h · {selectedVehicle.heading}°
                  </strong>
                </div>

                <div className="drawer-kv-cell">
                  <span>
                    <Route size={12} style={{ display: "inline", marginRight: 4 }} />
                    Distance
                  </span>
                  <strong className="mono">{selectedVehicle.distanceText}</strong>
                </div>

                <div className="drawer-kv-cell">
                  <span>
                    <Compass size={12} style={{ display: "inline", marginRight: 4 }} />
                    ETA
                  </span>
                  <strong className="mono">{selectedVehicle.etaText}</strong>
                </div>
              </div>

              {(selectedVehicle.originLabel || selectedVehicle.destinationLabel) && (
                <div className="route-endpoints">
                  <div className="route-endpoint-row">
                    <MapPin size={14} strokeWidth={1.5} />
                    <span>Origin: {selectedVehicle.originLabel}</span>
                  </div>
                  {selectedVehicle.destinationLabel && (
                    <div className="route-endpoint-row">
                      <Navigation size={14} strokeWidth={1.5} />
                      <span>Destination: {selectedVehicle.destinationLabel}</span>
                    </div>
                  )}
                  {selectedVehicle.contractorLabel && (
                    <div className="route-endpoint-row">
                      <Truck size={14} strokeWidth={1.5} />
                      <span>Contractor: {selectedVehicle.contractorLabel}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="tracking-card-actions">
                {gpsLocation && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handlePinGpsToSelected}
                  >
                    <LocateFixed size={14} strokeWidth={1.5} />
                    <span>Snap to my GPS</span>
                  </button>
                )}

                {selectedVehicle.linkedEquipment && selectedVehicle.sourceType !== "demo" && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busyAction || loading}
                    onClick={handleSyncLocationToBackend}
                  >
                    <MapPin size={14} strokeWidth={1.5} />
                    <span>Save GPS to unit</span>
                  </button>
                )}

                {selectedVehicle.sourceType === "dispatch" &&
                  normaliseStatus(selectedVehicle.status) === "PENDING" && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busyAction}
                      onClick={() => handleDispatchStatusUpdate("IN_TRANSIT")}
                    >
                      <Truck size={14} strokeWidth={1.5} />
                      <span>Start transit</span>
                    </button>
                  )}

                {selectedVehicle.sourceType === "dispatch" &&
                  ["PENDING", "IN_TRANSIT"].includes(normaliseStatus(selectedVehicle.status)) && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busyAction}
                      onClick={() => handleDispatchStatusUpdate("DELIVERED")}
                    >
                      <CheckCircle2 size={14} strokeWidth={1.5} />
                      <span>Mark delivered</span>
                    </button>
                  )}

                {selectedVehicle.sourceType !== "demo" && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() =>
                      onInspectRecord(
                        selectedVehicle.sourceType === "dispatch"
                          ? "dispatches"
                          : "equipment",
                        selectedVehicle.record
                      )
                    }
                  >
                    <span>Inspect record</span>
                  </button>
                )}

                {googleMapsExternalUrl && (
                  <a
                    href={googleMapsExternalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-ghost"
                  >
                    <ExternalLink size={14} strokeWidth={1.5} />
                    <span>Open in Google Maps</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </aside>
      </section>
    </div>
  );
}
