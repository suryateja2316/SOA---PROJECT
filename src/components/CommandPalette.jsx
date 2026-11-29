import { useEffect, useMemo, useState } from "react";
import {
  CalendarRange,
  LayoutGrid,
  MapPin,
  Plus,
  Search,
  Truck,
  Users,
  Wrench
} from "lucide-react";
import { SERVICES, formatStatusLabel, getRecordId } from "../services";

const NAV_ITEMS = [
  { key: "dashboard", label: "Overview", icon: LayoutGrid },
  { key: "tracking", label: "Live Tracking", icon: MapPin },
  { key: "contractors", label: "Contractors", icon: Users },
  { key: "equipment", label: "Equipment", icon: Wrench },
  { key: "rentals", label: "Rentals", icon: CalendarRange },
  { key: "dispatches", label: "Dispatches", icon: Truck }
];

export function CommandPalette({
  open,
  data,
  onClose,
  onNavigate,
  onQuickCreate,
  onInspectRecord
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const trimmed = query.trim().toLowerCase();

  const matchedNav = useMemo(() => {
    if (!trimmed) return NAV_ITEMS;
    return NAV_ITEMS.filter(item => item.label.toLowerCase().includes(trimmed));
  }, [trimmed]);

  const matchedRecords = useMemo(() => {
    if (!trimmed) return [];
    const results = [];

    Object.entries(SERVICES).forEach(([serviceKey, service]) => {
      const list = data?.[serviceKey] || [];
      list.forEach(record => {
        const id = getRecordId(record);
        const text = `${id ?? ""} ${Object.values(record).join(" ")}`.toLowerCase();
        if (text.includes(trimmed)) {
          const primaryTitle =
            record.name ||
            (record.sourceLocation && record.destinationLocation
              ? `${record.sourceLocation} to ${record.destinationLocation}`
              : `${service.singular} #${id ?? "—"}`);

          results.push({
            serviceKey,
            serviceTitle: service.singular,
            id,
            title: primaryTitle,
            meta: record.status ? formatStatusLabel(record.status) : service.title,
            record
          });
        }
      });
    });

    return results.slice(0, 8);
  }, [data, trimmed]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
      onMouseDown={event => {
        if (event.target === event.currentTarget) {
          setQuery("");
          onClose();
        }
      }}
    >
      <div className="cmd-dialog">
        <div className="cmd-input-row">
          <Search size={16} strokeWidth={1.5} aria-hidden="true" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Jump to a register, action or record ID"
            aria-label="Command search"
          />
          <span className="kbd-hint">Esc</span>
        </div>

        <div className="cmd-list">
          {matchedRecords.length > 0 && (
            <div>
              <div className="cmd-group-label">Matching records</div>
              {matchedRecords.map((item, index) => (
                <button
                  type="button"
                  key={`${item.serviceKey}-${item.id ?? index}`}
                  className="cmd-item"
                  onClick={() => {
                    setQuery("");
                    onClose();
                    onInspectRecord(item.serviceKey, item.record);
                  }}
                >
                  <span className="cmd-item-left">
                    <span>{item.title}</span>
                  </span>
                  <span className="cmd-item-meta">
                    {item.serviceTitle} #{item.id ?? "—"}, {item.meta}
                  </span>
                </button>
              ))}
            </div>
          )}

          {matchedNav.length > 0 && (
            <div>
              <div className="cmd-group-label">Navigation</div>
              {matchedNav.map(item => {
                const Icon = item.icon;
                return (
                  <button
                    type="button"
                    key={item.key}
                    className="cmd-item"
                    onClick={() => {
                      setQuery("");
                      onClose();
                      onNavigate(item.key);
                    }}
                  >
                    <span className="cmd-item-left">
                      <Icon size={16} strokeWidth={1.5} />
                      <span>Go to {item.label}</span>
                    </span>
                    <span className="cmd-item-meta">View</span>
                  </button>
                );
              })}
            </div>
          )}

          <div>
            <div className="cmd-group-label">Quick create</div>
            {Object.entries(SERVICES).map(([key, service]) => (
              <button
                type="button"
                key={`create-${key}`}
                className="cmd-item"
                onClick={() => {
                  setQuery("");
                  onClose();
                  onQuickCreate(key);
                }}
              >
                <span className="cmd-item-left">
                  <Plus size={16} strokeWidth={1.5} />
                  <span>New {service.singular.toLowerCase()}</span>
                </span>
                <span className="cmd-item-meta">Create</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
