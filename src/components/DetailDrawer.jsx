import { useEffect } from "react";
import { CalendarRange, MapPin, Pencil, Trash2, Truck, X } from "lucide-react";
import {
  SERVICES,
  formatCurrency,
  formatStatusLabel,
  getRecordId,
  getRentalDuration,
  getStatusTone,
  resolveRecordLabel
} from "../services";

export function DetailDrawer({
  inspection,
  allData,
  onClose,
  onEdit,
  onDelete,
  onTrack,
  onPrefillCreate
}) {
  useEffect(() => {
    if (!inspection) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [inspection, onClose]);

  if (!inspection) return null;

  const { serviceKey, record } = inspection;
  const service = SERVICES[serviceKey];
  if (!service || !record) return null;

  const id = getRecordId(record);

  const relatedRentals =
    serviceKey === "equipment"
      ? allData.rentals.filter(item => String(item.equipmentId) === String(id))
      : serviceKey === "contractors"
        ? allData.rentals.filter(item => String(item.contractorId) === String(id))
        : [];

  const relatedDispatches =
    serviceKey === "equipment"
      ? allData.dispatches.filter(item => String(item.equipmentId) === String(id))
      : serviceKey === "rentals"
        ? allData.dispatches.filter(item => String(item.rentalId) === String(id))
        : [];

  const linkedEquipment =
    record.equipmentId !== undefined
      ? allData.equipment.find(item => String(getRecordId(item)) === String(record.equipmentId))
      : null;

  const rentalEstimate =
    serviceKey === "rentals" && linkedEquipment
      ? (Number(linkedEquipment.rentalPrice) || 0) * getRentalDuration(record)
      : null;

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="detail-drawer">
        <div className="modal-header">
          <div>
            <h2 id="drawer-title">
              {service.singular} <span className="mono">#{id ?? "—"}</span>
            </h2>
            <p>{service.description}</p>
          </div>

          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close inspection drawer"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="drawer-kv-grid">
          {service.fields
            .filter(field => field.name !== "password")
            .map(field => {
              const rawValue = record[field.name];
              let rendered = rawValue === null || rawValue === undefined || rawValue === ""
                ? "—"
                : String(rawValue);

              if (field.isCurrency) {
                rendered = formatCurrency(rawValue);
              } else if (field.name === "status") {
                rendered = formatStatusLabel(rawValue);
              } else if (field.relation) {
                const label = resolveRecordLabel(field.relation, rawValue, allData);
                rendered = label ? `${label} (#${rawValue})` : `#${rawValue ?? "—"}`;
              }

              return (
                <div className="drawer-kv-cell" key={field.name}>
                  <span>{field.label}</span>
                  <strong>
                    {field.name === "status" ? (
                      <span className={`status-pill ${getStatusTone(rawValue)}`}>
                        {rendered}
                      </span>
                    ) : (
                      rendered
                    )}
                  </strong>
                </div>
              );
            })}

          {rentalEstimate !== null && (
            <div className="drawer-kv-cell">
              <span>Estimated contract value</span>
              <strong className="mono">{formatCurrency(rentalEstimate)}</strong>
            </div>
          )}
        </div>

        {(serviceKey === "equipment" || serviceKey === "contractors") && (
          <div className="drawer-section">
            <h3>Linked rentals ({relatedRentals.length})</h3>
            {relatedRentals.length === 0 ? (
              <p className="activity-sub">No rentals linked to this record</p>
            ) : (
              <div className="activity-list">
                {relatedRentals.slice(0, 5).map(rental => {
                  const rentalId = getRecordId(rental);
                  return (
                    <div className="activity-row" key={rentalId}>
                      <div className="activity-body">
                        <div className="activity-title">
                          <span>Rental</span>
                          <span className="activity-id">#{rentalId}</span>
                        </div>
                        <div className="activity-sub">
                          {getRentalDuration(rental)}d
                          {rental.startDate ? `, from ${rental.startDate}` : ""}
                        </div>
                      </div>
                      <span className={`status-pill ${getStatusTone(rental.status)}`}>
                        {formatStatusLabel(rental.status)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {(serviceKey === "equipment" || serviceKey === "rentals") && (
          <div className="drawer-section">
            <h3>Linked dispatches ({relatedDispatches.length})</h3>
            {relatedDispatches.length === 0 ? (
              <p className="activity-sub">No dispatch transfers recorded</p>
            ) : (
              <div className="activity-list">
                {relatedDispatches.slice(0, 5).map(dispatch => {
                  const dispatchId = getRecordId(dispatch);
                  return (
                    <div className="activity-row" key={dispatchId}>
                      <div className="activity-body">
                        <div className="activity-title">
                          <span>Dispatch</span>
                          <span className="activity-id">#{dispatchId}</span>
                        </div>
                        <div className="activity-sub">
                          {dispatch.sourceLocation && dispatch.destinationLocation
                            ? `${dispatch.sourceLocation} to ${dispatch.destinationLocation}`
                            : dispatch.destinationLocation || "Site transfer"}
                        </div>
                      </div>
                      <span className={`status-pill ${getStatusTone(dispatch.status)}`}>
                        {formatStatusLabel(dispatch.status)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="drawer-actions">
          {serviceKey === "equipment" && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onClose();
                onPrefillCreate("rentals", { equipmentId: String(id ?? "") });
              }}
            >
              <CalendarRange size={15} strokeWidth={1.5} />
              <span>Book rental</span>
            </button>
          )}

          {serviceKey === "rentals" && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onClose();
                onPrefillCreate("dispatches", {
                  rentalId: String(id ?? ""),
                  equipmentId: String(record.equipmentId ?? "")
                });
              }}
            >
              <Truck size={15} strokeWidth={1.5} />
              <span>Schedule dispatch</span>
            </button>
          )}

          {(serviceKey === "dispatches" ||
            serviceKey === "equipment" ||
            (serviceKey === "rentals" && record.equipmentId)) &&
            onTrack && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  onClose();
                  onTrack(serviceKey, record);
                }}
              >
                <MapPin size={15} strokeWidth={1.5} />
                <span>Track on map</span>
              </button>
            )}

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              onClose();
              onEdit(serviceKey, record);
            }}
          >
            <Pencil size={15} strokeWidth={1.5} />
            <span>Edit</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              onClose();
              onDelete(serviceKey, record);
            }}
          >
            <Trash2 size={15} strokeWidth={1.5} />
            <span>Delete</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
