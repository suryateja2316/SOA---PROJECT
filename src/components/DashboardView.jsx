import { ArrowRight, CalendarRange, Clock, MapPin, Plus, Truck } from "lucide-react";
import fleetBackdrop from "../assets/dashboard-fleet.jpg";
import {
  formatCurrency,
  formatStatusLabel,
  getRecordId,
  getRentalDuration,
  getStatusTone,
  normaliseStatus,
  resolveRecordLabel
} from "../services";

export function DashboardView({
  data,
  analytics,
  equipmentRentalRanking,
  recentActivity,
  lastUpdated,
  onNavigate,
  onQuickCreate,
  onInspectRecord
}) {
  const totalEquipment = analytics.totalEquipment;
  const rentedPct = totalEquipment
    ? (analytics.rentedEquipment / totalEquipment) * 100
    : 0;
  const availablePct = totalEquipment
    ? (analytics.availableEquipment / totalEquipment) * 100
    : 0;
  const maintenancePct = totalEquipment
    ? (analytics.maintenanceEquipment / totalEquipment) * 100
    : 0;

  const topEquipment = equipmentRentalRanking.slice(0, 5);
  const maxRentalCount = Math.max(
    1,
    ...topEquipment.map(item => item.rentalCount)
  );

  const equipmentByType = Object.entries(
    data.equipment.reduce((acc, item) => {
      const typeLabel = String(item.type || "Uncategorised").trim();
      acc[typeLabel] = (acc[typeLabel] || 0) + 1;
      return acc;
    }, {})
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const scheduleWatch = data.rentals
    .filter(item => ["ACTIVE", "PENDING"].includes(normaliseStatus(item.status)))
    .slice()
    .sort((a, b) => {
      const dateA = a.endDate ? new Date(a.endDate).getTime() : Number.MAX_SAFE_INTEGER;
      const dateB = b.endDate ? new Date(b.endDate).getTime() : Number.MAX_SAFE_INTEGER;
      return dateA - dateB;
    })
    .slice(0, 4);

  return (
    <div>
      <section className="fleet-masthead" aria-label="Fleet yard overview">
        <img
          src={fleetBackdrop}
          alt=""
          aria-hidden="true"
          className="fleet-backdrop-img"
        />
        <div className="fleet-backdrop-scrim" aria-hidden="true" />

        <div className="fleet-masthead-content">
          <h1>Fleet operations and dispatch control</h1>
          <p>
            {totalEquipment > 0
              ? `${analytics.availableEquipment} units ready for assignment, ${analytics.activeRentals} active rentals and ${analytics.pendingDispatches} dispatches in motion.`
              : "Monitor machinery availability, contractor rentals and site transfers from one operations register."}
          </p>

          <div className="fleet-masthead-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onQuickCreate("equipment")}
            >
              <Plus size={16} strokeWidth={1.5} />
              <span>Add equipment</span>
            </button>

            <button
              type="button"
              className="btn btn-hero-ghost"
              onClick={() => onQuickCreate("rentals")}
            >
              <CalendarRange size={16} strokeWidth={1.5} />
              <span>New rental</span>
            </button>

            <button
              type="button"
              className="btn btn-hero-ghost"
              onClick={() => onQuickCreate("dispatches")}
            >
              <Truck size={16} strokeWidth={1.5} />
              <span>Schedule dispatch</span>
            </button>

            <button
              type="button"
              className="btn btn-hero-ghost"
              onClick={() => onNavigate("tracking")}
            >
              <MapPin size={16} strokeWidth={1.5} />
              <span>Live vehicle map</span>
            </button>
          </div>
        </div>
      </section>

      <section className="stats-strip" aria-label="Key metrics">
        <div className="stat-cell">
          <button
            type="button"
            className="stat-label-btn"
            onClick={() => onNavigate("equipment")}
          >
            Total equipment
          </button>
          <strong className="stat-value">{analytics.totalEquipment}</strong>
          <span className="stat-meta">
            {analytics.availableEquipment} available, {analytics.maintenanceEquipment} in maintenance
          </span>
        </div>

        <div className="stat-cell">
          <button
            type="button"
            className="stat-label-btn"
            onClick={() => onNavigate("rentals")}
          >
            Active rentals
          </button>
          <strong className="stat-value accent">{analytics.activeRentals}</strong>
          <span className="stat-meta">
            {analytics.totalRentals} total bookings, {analytics.completedRentals} completed
          </span>
        </div>

        <div className="stat-cell">
          <button
            type="button"
            className="stat-label-btn"
            onClick={() => onNavigate("dispatches")}
          >
            Pending dispatches
          </button>
          <strong className="stat-value cool">{analytics.pendingDispatches}</strong>
          <span className="stat-meta">
            {analytics.deliveredDispatches} of {analytics.totalDispatches} delivered
          </span>
        </div>

        <div className="stat-cell">
          <button
            type="button"
            className="stat-label-btn"
            onClick={() => onNavigate("contractors")}
          >
            Estimated rental value
          </button>
          <strong className="stat-value">
            {formatCurrency(analytics.estimatedRentalValue)}
          </strong>
          <span className="stat-meta">
            {analytics.totalContractors} registered contractors
          </span>
        </div>
      </section>

      <section className="dashboard-split">
        <div className="dashboard-stack">
          <div className="panel panel-body">
            <div className="panel-header">
              <div>
                <h2>Fleet allocation</h2>
                <p>Live distribution of registered machinery across yards and active rentals</p>
              </div>

              <button
                type="button"
                className="link-action"
                onClick={() => onNavigate("equipment")}
              >
                <span>Open fleet register</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </button>
            </div>

            <div className="allocation-summary">
              <div className="allocation-rate">
                <strong>{analytics.equipmentUtilization}%</strong>
                <span>utilization</span>
              </div>
              <span className="allocation-total">
                {analytics.rentedEquipment} / {analytics.totalEquipment} rented
              </span>
            </div>

            <div
              className="allocation-bar"
              role="img"
              aria-label={`Fleet allocation: ${analytics.rentedEquipment} rented, ${analytics.availableEquipment} available, ${analytics.maintenanceEquipment} maintenance`}
            >
              {rentedPct > 0 && (
                <div
                  className="allocation-segment rented"
                  style={{ width: `${rentedPct}%` }}
                  title={`Rented: ${analytics.rentedEquipment}`}
                />
              )}
              {availablePct > 0 && (
                <div
                  className="allocation-segment available"
                  style={{ width: `${availablePct}%` }}
                  title={`Available: ${analytics.availableEquipment}`}
                />
              )}
              {maintenancePct > 0 && (
                <div
                  className="allocation-segment maintenance"
                  style={{ width: `${maintenancePct}%` }}
                  title={`Maintenance: ${analytics.maintenanceEquipment}`}
                />
              )}
            </div>

            <div className="allocation-legend">
              <div className="legend-item">
                <span className="swatch rented" />
                <span>Rented</span>
                <strong>{analytics.rentedEquipment}</strong>
              </div>
              <div className="legend-item">
                <span className="swatch available" />
                <span>Available</span>
                <strong>{analytics.availableEquipment}</strong>
              </div>
              <div className="legend-item">
                <span className="swatch maintenance" />
                <span>Maintenance</span>
                <strong>{analytics.maintenanceEquipment}</strong>
              </div>
            </div>

            <div className="panel-divider" />

            <div className="sub-heading">
              <h3>Most rented machinery</h3>
              <span>Select a unit to inspect history</span>
            </div>

            {topEquipment.length === 0 ? (
              <div className="empty-state">
                <h3>No equipment registered</h3>
                <p>Add machinery records to monitor fleet utilization and booking volume</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onQuickCreate("equipment")}
                >
                  <Plus size={16} strokeWidth={1.5} />
                  <span>Add equipment</span>
                </button>
              </div>
            ) : (
              <div className="ranking-list">
                {topEquipment.map((item, index) => {
                  const barWidth = (item.rentalCount / maxRentalCount) * 100;
                  const id = getRecordId(item);

                  return (
                    <button
                      type="button"
                      className="ranking-row"
                      key={id ?? `${item.name}-${index}`}
                      onClick={() => onInspectRecord("equipment", item)}
                    >
                      <div className="ranking-info">
                        <span className="ranking-name">{item.name || "Unnamed unit"}</span>
                        <span className="ranking-meta">
                          {[item.type, item.location].filter(Boolean).join(", ") || "No location"}
                        </span>
                      </div>

                      <div className="ranking-track" aria-hidden="true">
                        <div
                          className="ranking-fill"
                          style={{
                            width: `${Math.max(barWidth, item.rentalCount > 0 ? 8 : 0)}%`
                          }}
                        />
                      </div>

                      <div className="ranking-numbers">
                        {item.rentalCount} {item.rentalCount === 1 ? "booking" : "bookings"},{" "}
                        {formatCurrency(item.rentalPrice)}/d
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {equipmentByType.length > 0 && (
              <>
                <div className="panel-divider" />
                <div className="sub-heading">
                  <h3>Fleet by category</h3>
                  <span>{equipmentByType.length} equipment types</span>
                </div>
                <div className="type-breakdown-grid">
                  {equipmentByType.map(([typeName, count]) => (
                    <div className="type-chip-row" key={typeName}>
                      <span className="type-chip-name">{typeName}</span>
                      <span className="type-chip-val">{count}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="dashboard-stack">
          <div className="panel panel-body">
            <div className="panel-header">
              <div>
                <h2>Dispatch and activity</h2>
                <p>Completion rate {analytics.dispatchDeliveryRate}%</p>
              </div>

              <button
                type="button"
                className="link-action"
                onClick={() => onNavigate("tracking")}
              >
                <span>Track on map</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </button>
            </div>

            <div className="dispatch-strip">
              <div className="dispatch-cell">
                <strong>{analytics.deliveredDispatches}</strong>
                <span>Delivered</span>
              </div>
              <div className="dispatch-cell">
                <strong>{analytics.pendingDispatches}</strong>
                <span>In transit</span>
              </div>
              <div className="dispatch-cell">
                <strong>{analytics.totalContractors}</strong>
                <span>Contractors</span>
              </div>
            </div>

            <div className="sub-heading">
              <h3>Recent entries</h3>
              <button
                type="button"
                className="link-action"
                onClick={() => onNavigate("rentals")}
              >
                <span>Rentals</span>
                <ArrowRight size={14} strokeWidth={1.5} />
              </button>
            </div>

            {recentActivity.length === 0 ? (
              <div className="empty-state">
                <h3>No activity recorded</h3>
                <p>Rental and dispatch updates appear here once records are created</p>
              </div>
            ) : (
              <div className="activity-list">
                {recentActivity.map(item => (
                  <button
                    type="button"
                    className="activity-row"
                    key={item.id}
                    onClick={() => onInspectRecord(item.serviceKey, item.raw)}
                  >
                    <div className="activity-icon" aria-hidden="true">
                      {item.category === "Rental" ? (
                        <CalendarRange size={16} strokeWidth={1.5} />
                      ) : (
                        <Truck size={16} strokeWidth={1.5} />
                      )}
                    </div>

                    <div className="activity-body">
                      <div className="activity-title">
                        <span>{item.category}</span>
                        <span className="activity-id">#{item.recordId ?? "—"}</span>
                      </div>
                      <div className="activity-sub">{item.detail}</div>
                    </div>

                    <span className={`status-pill ${getStatusTone(item.status)}`}>
                      {formatStatusLabel(item.status)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="panel panel-body">
            <div className="panel-header">
              <div>
                <h2>Schedule watch</h2>
                <p>Active and pending bookings ordered by end date</p>
              </div>
            </div>

            {scheduleWatch.length === 0 ? (
              <div className="empty-state">
                <h3>No active schedule items</h3>
                <p>Active or pending rentals with return dates will appear here</p>
              </div>
            ) : (
              <div className="activity-list">
                {scheduleWatch.map((rental, index) => {
                  const id = getRecordId(rental);
                  const equipName =
                    resolveRecordLabel("equipment", rental.equipmentId, data) ||
                    `Equipment #${rental.equipmentId ?? "—"}`;
                  const contractorName =
                    resolveRecordLabel("contractors", rental.contractorId, data) ||
                    `Contractor #${rental.contractorId ?? "—"}`;

                  return (
                    <button
                      type="button"
                      className="activity-row"
                      key={id ?? index}
                      onClick={() => onInspectRecord("rentals", rental)}
                    >
                      <div className="activity-icon" aria-hidden="true">
                        <Clock size={16} strokeWidth={1.5} />
                      </div>
                      <div className="activity-body">
                        <div className="activity-title">
                          <span>{equipName}</span>
                          <span className="activity-id">#{id ?? "—"}</span>
                        </div>
                        <div className="activity-sub">
                          {contractorName}, {getRentalDuration(rental)}d
                          {rental.endDate ? `, due ${rental.endDate}` : ""}
                        </div>
                      </div>
                      <span className={`status-pill ${getStatusTone(rental.status)}`}>
                        {formatStatusLabel(rental.status)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <footer className="page-footer">
        <span>
          {lastUpdated
            ? `Last synced ${lastUpdated.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit"
              })}`
            : "Not synced yet"}
        </span>
        <span>BuildAsset Operations Console</span>
      </footer>
    </div>
  );
}
