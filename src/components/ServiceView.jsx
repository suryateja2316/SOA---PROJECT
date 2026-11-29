import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  X
} from "lucide-react";
import {
  exportServiceCsv,
  formatCurrency,
  formatStatusLabel,
  getRecordId,
  getStatusTone,
  normaliseStatus,
  resolveRecordLabel
} from "../services";

const PAGE_SIZE = 10;

export function ServiceView({
  service,
  allData,
  records,
  filteredRecords,
  searchTerm,
  statusFilter,
  onSearchChange,
  onStatusFilterChange,
  onAdd,
  onEdit,
  onDelete,
  onInspect,
  onTrack,
  onExported,
  serviceIcon
}) {
  const [sortField, setSortField] = useState("id");
  const [sortDirection, setSortDirection] = useState("desc");
  const [compactRows, setCompactRows] = useState(false);
  const [page, setPage] = useState(1);

  const statusField = service.fields.find(field => field.name === "status");

  const statusCounts = statusField
    ? statusField.options.reduce((acc, option) => {
        acc[option] = records.filter(
          item => normaliseStatus(item.status) === option
        ).length;
        return acc;
      }, {})
    : null;

  const sortedRecords = useMemo(() => {
    const copy = [...filteredRecords];
    copy.sort((a, b) => {
      const valA = sortField === "id" ? getRecordId(a) : a[sortField];
      const valB = sortField === "id" ? getRecordId(b) : b[sortField];

      const numA = Number(valA);
      const numB = Number(valB);
      let cmp;

      if (
        valA !== "" &&
        valB !== "" &&
        valA !== null &&
        valB !== null &&
        !Number.isNaN(numA) &&
        !Number.isNaN(numB)
      ) {
        cmp = numA - numB;
      } else {
        cmp = String(valA ?? "").localeCompare(String(valB ?? ""), undefined, {
          numeric: true,
          sensitivity: "base"
        });
      }

      return sortDirection === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [filteredRecords, sortField, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedRecords.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pagedRecords = sortedRecords.slice(pageStart, pageStart + PAGE_SIZE);

  function toggleSort(fieldName) {
    if (sortField === fieldName) {
      setSortDirection(prev => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(fieldName);
      setSortDirection("asc");
    }
    setPage(1);
  }

  function renderSortIcon(fieldName) {
    if (sortField !== fieldName) {
      return <ArrowUpDown size={13} strokeWidth={1.5} aria-hidden="true" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp size={13} strokeWidth={1.5} aria-hidden="true" />
    ) : (
      <ArrowDown size={13} strokeWidth={1.5} aria-hidden="true" />
    );
  }

  function handleExport() {
    exportServiceCsv(service, sortedRecords);
    if (onExported) {
      onExported(`Exported ${sortedRecords.length} ${service.title.toLowerCase()} records to CSV`);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{service.title}</h1>
          <p>{service.description}</p>
        </div>

        <button type="button" className="btn btn-primary" onClick={onAdd}>
          <Plus size={16} strokeWidth={1.5} />
          <span>Add {service.singular.toLowerCase()}</span>
        </button>
      </div>

      <section className="panel table-panel">
        <div className="table-toolbar">
          <div className="toolbar-left">
            <div className="search-field">
              <Search size={16} strokeWidth={1.5} aria-hidden="true" />
              <input
                type="search"
                aria-label={`Search ${service.title.toLowerCase()}`}
                placeholder="Search"
                value={searchTerm}
                onChange={event => {
                  onSearchChange(event.target.value);
                  setPage(1);
                }}
              />
              {searchTerm && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => {
                    onSearchChange("");
                    setPage(1);
                  }}
                  aria-label="Clear search"
                >
                  <X size={14} strokeWidth={1.5} />
                </button>
              )}
            </div>

            {statusField && (
              <div className="filter-group" role="group" aria-label="Filter by status">
                <button
                  type="button"
                  className={`filter-chip ${statusFilter === "ALL" ? "active" : ""}`}
                  onClick={() => {
                    onStatusFilterChange("ALL");
                    setPage(1);
                  }}
                >
                  <span>All</span>
                  <span className="filter-count">{records.length}</span>
                </button>

                {statusField.options.map(option => (
                  <button
                    key={option}
                    type="button"
                    className={`filter-chip ${statusFilter === option ? "active" : ""}`}
                    onClick={() => {
                      onStatusFilterChange(option);
                      setPage(1);
                    }}
                  >
                    <span>{formatStatusLabel(option)}</span>
                    <span className="filter-count">{statusCounts[option] || 0}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="toolbar-right">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setCompactRows(prev => !prev)}
            >
              {compactRows ? "Standard rows" : "Compact rows"}
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleExport}
              disabled={sortedRecords.length === 0}
            >
              <Download size={15} strokeWidth={1.5} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {records.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon" aria-hidden="true">
              {serviceIcon}
            </div>
            <h3>No {service.title.toLowerCase()} yet</h3>
            <p>Create the first {service.singular.toLowerCase()} record to populate this register</p>
            <button type="button" className="btn btn-primary" onClick={onAdd}>
              <Plus size={16} strokeWidth={1.5} />
              <span>Add {service.singular.toLowerCase()}</span>
            </button>
          </div>
        ) : sortedRecords.length === 0 ? (
          <div className="empty-state">
            <h3>No matching records</h3>
            <p>Adjust your search query or clear the active status filter</p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                onSearchChange("");
                onStatusFilterChange("ALL");
                setPage(1);
              }}
            >
              Reset filters
            </button>
          </div>
        ) : (
          <>
            <div className="table-scroll">
              <table className={`data-table ${compactRows ? "compact" : ""}`}>
                <thead>
                  <tr>
                    <th>
                      <button
                        type="button"
                        className="sort-header-btn"
                        onClick={() => toggleSort("id")}
                      >
                        <span>ID</span>
                        {renderSortIcon("id")}
                      </button>
                    </th>
                    {service.fields.map(field => (
                      <th
                        key={field.name}
                        className={field.align === "right" ? "col-num" : undefined}
                      >
                        <button
                          type="button"
                          className="sort-header-btn"
                          onClick={() => toggleSort(field.name)}
                        >
                          <span>{field.label}</span>
                          {renderSortIcon(field.name)}
                        </button>
                      </th>
                    ))}
                    <th className="col-actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRecords.map((record, index) => {
                    const id = getRecordId(record);

                    return (
                      <tr
                        key={id ?? index}
                        className="clickable-row"
                        onClick={() => onInspect(service.key, record)}
                      >
                        <td className="id-cell">#{id ?? "—"}</td>

                        {service.fields.map(field => {
                          const value = record[field.name];

                          if (field.name === "status") {
                            return (
                              <td key={field.name}>
                                <span className={`status-pill ${getStatusTone(value)}`}>
                                  {formatStatusLabel(value)}
                                </span>
                              </td>
                            );
                          }

                          if (field.isCurrency) {
                            return (
                              <td key={field.name} className="col-num">
                                {formatCurrency(value)}
                              </td>
                            );
                          }

                          if (field.relation) {
                            const resolved = resolveRecordLabel(field.relation, value, allData);
                            return (
                              <td key={field.name} className="col-num">
                                <span>#{value ?? "—"}</span>
                                {resolved && <span className="rel-sub">{resolved}</span>}
                              </td>
                            );
                          }

                          const displayValue =
                            value === null || value === undefined || value === ""
                              ? "—"
                              : String(value);

                          return (
                            <td
                              key={field.name}
                              className={field.align === "right" ? "col-num" : undefined}
                            >
                              {displayValue}
                            </td>
                          );
                        })}

                        <td
                          className="col-actions"
                          onClick={event => event.stopPropagation()}
                        >
                          <div className="row-actions">
                            {(service.key === "dispatches" || service.key === "equipment") && onTrack && (
                              <button
                                type="button"
                                className="action-btn"
                                onClick={() => onTrack(record)}
                                aria-label={`Track ${service.singular.toLowerCase()} ${id ?? ""} on Google Maps`}
                              >
                                <MapPin size={14} strokeWidth={1.5} />
                                <span>Track</span>
                              </button>
                            )}

                            <button
                              type="button"
                              className="action-btn"
                              onClick={() => onEdit(record)}
                              aria-label={`Edit ${service.singular.toLowerCase()} ${id ?? ""}`}
                            >
                              <Pencil size={14} strokeWidth={1.5} />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              className="action-btn danger"
                              onClick={() => onDelete(record)}
                              aria-label={`Delete ${service.singular.toLowerCase()} ${id ?? ""}`}
                            >
                              <Trash2 size={14} strokeWidth={1.5} />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="table-footer-bar">
              <span className="mono">
                Showing {pageStart + 1} to {Math.min(pageStart + PAGE_SIZE, sortedRecords.length)} of{" "}
                {sortedRecords.length}
              </span>

              {totalPages > 1 && (
                <div className="pagination-controls">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={safePage <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <span className="mono">
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
