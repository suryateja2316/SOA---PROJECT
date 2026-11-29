export const API =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";

export const SERVICES = {
  contractors: {
    key: "contractors",
    title: "Contractors",
    singular: "Contractor",
    endpoint: "/contractor-service/contractors",
    description: "Contractor accounts and contact directory",
    fields: [
      { name: "name", label: "Full name", type: "text" },
      { name: "email", label: "Email address", type: "email" },
      { name: "password", label: "Password", type: "password", optionalOnEdit: true }
    ]
  },
  equipment: {
    key: "equipment",
    title: "Equipment",
    singular: "Equipment",
    endpoint: "/equipment-service/equipment",
    description: "Machinery inventory, daily rental rates and site locations",
    fields: [
      { name: "name", label: "Equipment name", type: "text" },
      { name: "type", label: "Type", type: "text" },
      { name: "location", label: "Location", type: "text" },
      { name: "rentalPrice", label: "Daily rate", type: "number", isCurrency: true, align: "right" },
      {
        name: "status",
        label: "Status",
        type: "select",
        options: ["AVAILABLE", "RENTED", "MAINTENANCE"]
      }
    ]
  },
  rentals: {
    key: "rentals",
    title: "Rentals",
    singular: "Rental",
    endpoint: "/rental-service/rentals",
    description: "Equipment bookings, durations and active contracts",
    fields: [
      { name: "contractorId", label: "Contractor", type: "number", align: "right", relation: "contractors" },
      { name: "equipmentId", label: "Equipment", type: "number", align: "right", relation: "equipment" },
      { name: "startDate", label: "Start date", type: "date" },
      { name: "endDate", label: "End date", type: "date" },
      { name: "duration", label: "Duration (days)", type: "number", align: "right" },
      {
        name: "status",
        label: "Status",
        type: "select",
        options: ["PENDING", "ACTIVE", "COMPLETED", "CANCELLED"]
      }
    ]
  },
  dispatches: {
    key: "dispatches",
    title: "Dispatches",
    singular: "Dispatch",
    endpoint: "/dispatch-service/dispatches",
    description: "Site transfers, transit routing and delivery status",
    fields: [
      { name: "rentalId", label: "Rental", type: "number", align: "right", relation: "rentals" },
      { name: "equipmentId", label: "Equipment", type: "number", align: "right", relation: "equipment" },
      { name: "sourceLocation", label: "Origin", type: "text" },
      { name: "destinationLocation", label: "Destination", type: "text" },
      { name: "dispatchDate", label: "Dispatch date", type: "date" },
      {
        name: "status",
        label: "Status",
        type: "select",
        options: ["PENDING", "IN_TRANSIT", "DELIVERED", "CANCELLED"]
      }
    ]
  }
};

export const INITIAL_DATA = {
  contractors: [],
  equipment: [],
  rentals: [],
  dispatches: []
};

export function extractList(response) {
  const body = response?.data;

  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.content)) return body.content;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.items)) return body.items;

  return [];
}

export function getErrorMessage(error) {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    "Request failed"
  );
}

export function getRecordId(record) {
  return record?.id ?? record?._id ?? record?.rentalId ?? record?.dispatchId;
}

export function normaliseStatus(value) {
  return String(value || "").trim().toUpperCase().replaceAll(" ", "_");
}

export function formatStatusLabel(value) {
  const clean = String(value || "").trim();
  if (!clean) return "Unspecified";

  const words = clean.toLowerCase().replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function getStatusTone(value) {
  const status = normaliseStatus(value);

  if (["AVAILABLE", "DELIVERED", "COMPLETED", "ACTIVE"].includes(status)) {
    return "positive";
  }

  if (["PENDING", "IN_TRANSIT", "RENTED"].includes(status)) {
    return "warning";
  }

  if (["MAINTENANCE", "CANCELLED", "FAILED"].includes(status)) {
    return "negative";
  }

  return "neutral";
}

export function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(value) || 0);
}

export function calculateDaysBetween(startDate, endDate) {
  if (!startDate || !endDate) return null;
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const diff = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 1;
}

export function getRentalDuration(rental) {
  const duration = Number(rental?.duration);
  if (duration > 0) return duration;
  return calculateDaysBetween(rental?.startDate, rental?.endDate) || 1;
}

export function resolveRecordLabel(relationKey, idValue, data) {
  if (idValue === null || idValue === undefined || idValue === "") return null;
  const list = data?.[relationKey] || [];
  const match = list.find(item => String(getRecordId(item)) === String(idValue));
  if (!match) return null;

  if (relationKey === "contractors") return match.name || match.email || `#${idValue}`;
  if (relationKey === "equipment") return match.name || `#${idValue}`;
  if (relationKey === "rentals") return `Rental #${idValue}`;
  return `#${idValue}`;
}

export function exportServiceCsv(service, records) {
  const headers = ["ID", ...service.fields.map(field => field.label)];
  const escapeCell = value => {
    const str = String(value ?? "").replaceAll('"', '""');
    return `"${str}"`;
  };

  const rows = records.map(record => [
    getRecordId(record) ?? "",
    ...service.fields.map(field =>
      field.name === "password" ? "" : (record[field.name] ?? "")
    )
  ]);

  const csvContent = [headers, ...rows]
    .map(row => row.map(escapeCell).join(","))
    .join("\r\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `buildasset-${service.key}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
