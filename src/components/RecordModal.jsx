import { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  calculateDaysBetween,
  formatCurrency,
  formatStatusLabel,
  getRecordId
} from "../services";

export function RecordModal({
  open,
  service,
  allData,
  editingRecord,
  formValues,
  saving,
  formError,
  onFieldChange,
  onClose,
  onSubmit
}) {
  const [manualRelations, setManualRelations] = useState({});

  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape" && !saving) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, saving, onClose]);

  if (!open || !service) return null;

  function handleSmartFieldChange(fieldName, value) {
    onFieldChange(fieldName, value);

    if (service.key === "rentals" && (fieldName === "startDate" || fieldName === "endDate")) {
      const nextStart = fieldName === "startDate" ? value : formValues.startDate;
      const nextEnd = fieldName === "endDate" ? value : formValues.endDate;
      const days = calculateDaysBetween(nextStart, nextEnd);
      if (days) {
        onFieldChange("duration", String(days));
      }
    }

    if (service.key === "dispatches" && fieldName === "rentalId") {
      const rental = (allData?.rentals || []).find(
        item => String(getRecordId(item)) === String(value)
      );
      if (rental?.equipmentId && !formValues.equipmentId) {
        onFieldChange("equipmentId", String(rental.equipmentId));
      }
    }
  }

  const selectedEquipment =
    service.key === "rentals"
      ? (allData?.equipment || []).find(
          item => String(getRecordId(item)) === String(formValues.equipmentId)
        )
      : null;

  const estimatedTotal =
    selectedEquipment && Number(formValues.duration) > 0
      ? (Number(selectedEquipment.rentalPrice) || 0) * Number(formValues.duration)
      : null;

  function renderRelationOptionLabel(relationKey, item) {
    const id = getRecordId(item);
    if (relationKey === "contractors") {
      return `#${id} ${item.name || item.email || "Contractor"}`;
    }
    if (relationKey === "equipment") {
      return `#${id} ${item.name || "Unit"} (${formatStatusLabel(item.status)}, ${formatCurrency(item.rentalPrice)}/d)`;
    }
    if (relationKey === "rentals") {
      return `Rental #${id} (Equipment #${item.equipmentId ?? "—"}, ${formatStatusLabel(item.status)})`;
    }
    return `#${id}`;
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <div className="modal-dialog">
        <div className="modal-header">
          <div>
            <h2 id="record-modal-title">
              {editingRecord
                ? `Edit ${service.singular.toLowerCase()}`
                : `Add ${service.singular.toLowerCase()}`}
            </h2>
            <p>{service.description}</p>
          </div>

          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={onSubmit}>
          <div className="form-grid">
            {service.fields.map(field => {
              const isPasswordEdit = editingRecord && field.optionalOnEdit;
              const relationItems = field.relation ? allData?.[field.relation] || [] : [];
              const useSelectRelation =
                Boolean(field.relation) &&
                relationItems.length > 0 &&
                !manualRelations[field.name];

              return (
                <div className="form-field" key={field.name}>
                  <div className="form-field-head">
                    <label htmlFor={`field-${field.name}`}>
                      {field.label}
                      {isPasswordEdit ? " (optional)" : ""}
                    </label>

                    {field.relation && relationItems.length > 0 && (
                      <button
                        type="button"
                        className="inline-mode-toggle"
                        onClick={() =>
                          setManualRelations(prev => ({
                            ...prev,
                            [field.name]: !prev[field.name]
                          }))
                        }
                      >
                        {useSelectRelation ? "Enter ID" : "Choose from list"}
                      </button>
                    )}
                  </div>

                  {field.type === "select" ? (
                    <select
                      id={`field-${field.name}`}
                      value={formValues[field.name] ?? ""}
                      onChange={event => handleSmartFieldChange(field.name, event.target.value)}
                      required
                    >
                      {field.options.map(option => (
                        <option value={option} key={option}>
                          {formatStatusLabel(option)}
                        </option>
                      ))}
                    </select>
                  ) : useSelectRelation ? (
                    <select
                      id={`field-${field.name}`}
                      value={formValues[field.name] ?? ""}
                      onChange={event => handleSmartFieldChange(field.name, event.target.value)}
                      required
                    >
                      <option value="">Select {field.label.toLowerCase()}</option>
                      {relationItems.map(item => {
                        const relId = getRecordId(item);
                        return (
                          <option value={relId} key={relId}>
                            {renderRelationOptionLabel(field.relation, item)}
                          </option>
                        );
                      })}
                    </select>
                  ) : (
                    <input
                      id={`field-${field.name}`}
                      type={field.type || "text"}
                      value={formValues[field.name] ?? ""}
                      onChange={event => handleSmartFieldChange(field.name, event.target.value)}
                      placeholder={isPasswordEdit ? "Leave blank to keep current" : field.label}
                      required={field.name !== "password"}
                      min={field.type === "number" ? "0" : undefined}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {estimatedTotal !== null && (
            <div className="rental-preview-strip">
              <span>
                Estimated contract value ({formValues.duration} days at{" "}
                {formatCurrency(selectedEquipment.rentalPrice)}/day)
              </span>
              <strong>{formatCurrency(estimatedTotal)}</strong>
            </div>
          )}

          {formError && (
            <div className="form-error" role="alert">
              {formError}
            </div>
          )}

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving}
            >
              {saving
                ? "Saving"
                : editingRecord
                  ? "Save changes"
                  : "Create record"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
