import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Truck,
  Users,
  Wrench,
  X
} from "lucide-react";
import brandLogo from "./assets/buildasset-logo.jpg";
import {
  API,
  INITIAL_DATA,
  SERVICES,
  extractList,
  getErrorMessage,
  getRecordId,
  getRentalDuration,
  normaliseStatus,
  resolveRecordLabel
} from "./services";
import { LoginView } from "./components/LoginView";
import { DashboardView } from "./components/DashboardView";
import { ServiceView } from "./components/ServiceView";
import { TrackingView } from "./components/TrackingView";
import { RecordModal } from "./components/RecordModal";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { DetailDrawer } from "./components/DetailDrawer";
import { CommandPalette } from "./components/CommandPalette";

const SERVICE_ICONS = {
  contractors: Users,
  equipment: Wrench,
  rentals: CalendarRange,
  dispatches: Truck
};

function App() {
  const [token, setToken] = useState(
    () => localStorage.getItem("buildasset_token") || ""
  );
  const [theme, setTheme] = useState(
    () => localStorage.getItem("buildasset_theme") || "graphite"
  );

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  const [data, setData] = useState(INITIAL_DATA);
  const [activePage, setActivePage] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pageError, setPageError] = useState("");
  const [noticeMessage, setNoticeMessage] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalServiceKey, setModalServiceKey] = useState("equipment");
  const [editingRecord, setEditingRecord] = useState(null);
  const [formValues, setFormValues] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [inspecting, setInspecting] = useState(null);

  const [deletingTarget, setDeletingTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [trackingTarget, setTrackingTarget] = useState(null);

  useEffect(() => {
    if (theme === "paper") {
      document.documentElement.dataset.theme = "paper";
    } else {
      delete document.documentElement.dataset.theme;
    }
    localStorage.setItem("buildasset_theme", theme);
  }, [theme]);

  useEffect(() => {
    if (!token) return undefined;

    function handleShortcut(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(prev => !prev);
      }
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [token]);

  const toggleTheme = useCallback(() => {
    setTheme(prev => (prev === "graphite" ? "paper" : "graphite"));
  }, []);

  const handleLogout = useCallback(() => {
    localStorage.removeItem("buildasset_token");
    setToken("");
    setData(INITIAL_DATA);
    setActivePage("dashboard");
    setSearchTerm("");
    setStatusFilter("ALL");
    setSidebarOpen(false);
    setCommandOpen(false);
    setInspecting(null);
    setPageError("");
    setNoticeMessage("");
  }, []);

  const loadAll = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    setPageError("");

    try {
      const headers = { Authorization: `Bearer ${token}` };
      const results = await Promise.all(
        Object.entries(SERVICES).map(async ([key, service]) => {
          const response = await axios.get(`${API}${service.endpoint}`, {
            headers
          });
          return [key, extractList(response)];
        })
      );

      const updatedData = { ...INITIAL_DATA };
      results.forEach(([key, records]) => {
        updatedData[key] = records;
      });

      setData(updatedData);
      setLastUpdated(new Date());
    } catch (error) {
      setPageError(getErrorMessage(error));

      if (error?.response?.status === 401) {
        handleLogout();
      }
    } finally {
      setLoading(false);
    }
  }, [token, handleLogout]);

  useEffect(() => {
    if (!token) return undefined;

    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        loadAll();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [token, loadAll]);

  async function handleLogin(event) {
    event.preventDefault();
    setLoginError("");
    setLoginLoading(true);

    try {
      const response = await axios.post(`${API}/contractor-service/auth/signin`, {
        email: loginEmail,
        password: loginPassword
      });

      const receivedToken =
        response.data?.token ||
        response.data?.accessToken ||
        response.data?.jwt ||
        response.data?.access_token;

      if (!receivedToken) {
        throw new Error("The login response did not contain a JWT token");
      }

      localStorage.setItem("buildasset_token", receivedToken);
      setToken(receivedToken);
      setLoginPassword("");
    } catch (error) {
      setLoginError(getErrorMessage(error));
    } finally {
      setLoginLoading(false);
    }
  }

  const analytics = useMemo(() => {
    const equipment = data.equipment;
    const rentals = data.rentals;
    const dispatches = data.dispatches;

    const availableEquipment = equipment.filter(
      item => normaliseStatus(item.status) === "AVAILABLE"
    );
    const rentedEquipment = equipment.filter(
      item => normaliseStatus(item.status) === "RENTED"
    );
    const maintenanceEquipment = equipment.filter(
      item => normaliseStatus(item.status) === "MAINTENANCE"
    );
    const activeRentals = rentals.filter(
      item => normaliseStatus(item.status) === "ACTIVE"
    );
    const completedRentals = rentals.filter(
      item => normaliseStatus(item.status) === "COMPLETED"
    );
    const deliveredDispatches = dispatches.filter(
      item => normaliseStatus(item.status) === "DELIVERED"
    );
    const pendingDispatches = dispatches.filter(item =>
      ["PENDING", "IN_TRANSIT"].includes(normaliseStatus(item.status))
    );

    const estimatedRentalValue = rentals.reduce((total, rental) => {
      const equipmentItem = equipment.find(
        item => String(getRecordId(item)) === String(rental.equipmentId)
      );
      const price = Number(equipmentItem?.rentalPrice) || 0;
      return total + price * getRentalDuration(rental);
    }, 0);

    return {
      totalEquipment: equipment.length,
      totalContractors: data.contractors.length,
      totalRentals: rentals.length,
      totalDispatches: dispatches.length,
      availableEquipment: availableEquipment.length,
      rentedEquipment: rentedEquipment.length,
      maintenanceEquipment: maintenanceEquipment.length,
      activeRentals: activeRentals.length,
      completedRentals: completedRentals.length,
      deliveredDispatches: deliveredDispatches.length,
      pendingDispatches: pendingDispatches.length,
      estimatedRentalValue,
      equipmentUtilization: equipment.length
        ? Math.round((rentedEquipment.length / equipment.length) * 100)
        : 0,
      dispatchDeliveryRate: dispatches.length
        ? Math.round((deliveredDispatches.length / dispatches.length) * 100)
        : 0
    };
  }, [data]);

  const equipmentRentalRanking = useMemo(() => {
    return data.equipment
      .map(item => ({
        ...item,
        rentalCount: data.rentals.filter(
          rental => String(rental.equipmentId) === String(getRecordId(item))
        ).length
      }))
      .sort((a, b) => b.rentalCount - a.rentalCount);
  }, [data]);

  const currentService = SERVICES[activePage];
  const modalService = SERVICES[modalServiceKey];

  const filteredRecords = useMemo(() => {
    if (!currentService) return [];

    const records = data[activePage] || [];
    const search = searchTerm.trim().toLowerCase();

    return records.filter(record => {
      if (
        statusFilter !== "ALL" &&
        normaliseStatus(record.status) !== statusFilter
      ) {
        return false;
      }

      if (!search) return true;

      const resolvedContractor = record.contractorId
        ? resolveRecordLabel("contractors", record.contractorId, data) || ""
        : "";
      const resolvedEquipment = record.equipmentId
        ? resolveRecordLabel("equipment", record.equipmentId, data) || ""
        : "";

      const searchable = [
        ...Object.values(record),
        resolvedContractor,
        resolvedEquipment
      ]
        .join(" ")
        .toLowerCase();

      return searchable.includes(search);
    });
  }, [data, activePage, searchTerm, statusFilter, currentService]);

  const recentActivity = useMemo(() => {
    return [
      ...data.rentals.map(item => {
        const equipLabel = resolveRecordLabel("equipment", item.equipmentId, data);
        return {
          id: `rental-${getRecordId(item)}`,
          recordId: getRecordId(item),
          serviceKey: "rentals",
          category: "Rental",
          status: item.status,
          detail: equipLabel
            ? `${equipLabel}, ${getRentalDuration(item)}d`
            : item.equipmentId
              ? `Equipment #${item.equipmentId}, ${getRentalDuration(item)}d`
              : "Rental booking",
          raw: item
        };
      }),
      ...data.dispatches.map(item => ({
        id: `dispatch-${getRecordId(item)}`,
        recordId: getRecordId(item),
        serviceKey: "dispatches",
        category: "Dispatch",
        status: item.status,
        detail:
          item.sourceLocation && item.destinationLocation
            ? `${item.sourceLocation} to ${item.destinationLocation}`
            : item.destinationLocation || "Site transfer",
        raw: item
      }))
    ].slice(0, 6);
  }, [data]);

  function openAddModal(targetServiceKey = activePage, prefillValues = {}) {
    const service = SERVICES[targetServiceKey];
    if (!service) return;

    const initialValues = {};
    service.fields.forEach(field => {
      if (prefillValues[field.name] !== undefined) {
        initialValues[field.name] = prefillValues[field.name];
      } else {
        initialValues[field.name] =
          field.type === "select" ? field.options[0] : "";
      }
    });

    setModalServiceKey(targetServiceKey);
    setEditingRecord(null);
    setFormValues(initialValues);
    setFormError("");
    setModalOpen(true);
  }

  function openEditModal(record, targetServiceKey = activePage) {
    const service = SERVICES[targetServiceKey];
    if (!service) return;

    const values = {};
    service.fields.forEach(field => {
      values[field.name] = record?.[field.name] ?? "";
    });

    setModalServiceKey(targetServiceKey);
    setEditingRecord(record);
    setFormValues(values);
    setFormError("");
    setModalOpen(true);
  }

  function handleFieldChange(fieldName, value) {
    setFormValues(previous => ({
      ...previous,
      [fieldName]: value
    }));
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!modalService) return;

    setSaving(true);
    setFormError("");

    try {
      const headers = { Authorization: `Bearer ${token}` };
      const payload = {};

      modalService.fields.forEach(field => {
        const value = formValues[field.name];
        if (value !== "" && value !== null && value !== undefined) {
          payload[field.name] =
            field.type === "number" ? Number(value) : value;
        }
      });

      const recordId = editingRecord ? getRecordId(editingRecord) : null;

      if (editingRecord) {
        await axios.put(`${API}${modalService.endpoint}/${recordId}`, payload, {
          headers
        });
      } else {
        await axios.post(`${API}${modalService.endpoint}`, payload, {
          headers
        });
      }

      setModalOpen(false);
      setEditingRecord(null);
      await loadAll();
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  function requestDelete(record, serviceKey = activePage) {
    setDeleteError("");
    setDeletingTarget({ serviceKey, record });
  }

  async function confirmDelete() {
    if (!deletingTarget) return;
    const service = SERVICES[deletingTarget.serviceKey];
    if (!service) return;

    const recordId = getRecordId(deletingTarget.record);
    if (recordId === undefined || recordId === null) {
      setDeleteError("Record ID is missing");
      return;
    }

    setDeleteBusy(true);
    setDeleteError("");

    try {
      const headers = { Authorization: `Bearer ${token}` };
      await axios.delete(`${API}${service.endpoint}/${recordId}`, {
        headers
      });
      setDeletingTarget(null);
      await loadAll();
    } catch (error) {
      setDeleteError(getErrorMessage(error));
    } finally {
      setDeleteBusy(false);
    }
  }

  function handleNavigate(page) {
    setActivePage(page);
    setSearchTerm("");
    setStatusFilter("ALL");
    setNoticeMessage("");
    setSidebarOpen(false);
    if (page !== "tracking") {
      setTrackingTarget(null);
    }
  }

  function handleTrackRecord(serviceKey, record) {
    if (!record) {
      handleNavigate("tracking");
      return;
    }

    const recordId = getRecordId(record);
    if (serviceKey === "rentals" && record.equipmentId) {
      setTrackingTarget({ serviceKey: "equipment", id: record.equipmentId });
    } else if (recordId !== undefined && recordId !== null) {
      setTrackingTarget({ serviceKey, id: recordId });
    }

    setActivePage("tracking");
    setSidebarOpen(false);
    setNoticeMessage("");
  }

  async function handleQuickUpdateRecord(serviceKey, record, patch) {
    const service = SERVICES[serviceKey];
    if (!service || !record) return;
    const recordId = getRecordId(record);
    if (recordId === undefined || recordId === null) {
      throw new Error("Record ID is missing");
    }

    const headers = { Authorization: `Bearer ${token}` };
    const payload = {};
    service.fields.forEach(field => {
      if (field.name === "password") return;
      const value =
        patch[field.name] !== undefined ? patch[field.name] : record[field.name];
      if (value !== "" && value !== null && value !== undefined) {
        payload[field.name] = field.type === "number" ? Number(value) : value;
      }
    });

    await axios.put(`${API}${service.endpoint}/${recordId}`, payload, {
      headers
    });
    await loadAll();
  }

  if (!token) {
    return (
      <LoginView
        email={loginEmail}
        password={loginPassword}
        loading={loginLoading}
        error={loginError}
        theme={theme}
        onToggleTheme={toggleTheme}
        onEmailChange={setLoginEmail}
        onPasswordChange={setLoginPassword}
        onSubmit={handleLogin}
      />
    );
  }

  const pageTitle =
    activePage === "tracking"
      ? "Live Tracking"
      : currentService?.title || "Overview";
  const ActiveServiceIcon = currentService ? SERVICE_ICONS[currentService.key] : null;
  const deletingService = deletingTarget ? SERVICES[deletingTarget.serviceKey] : null;

  return (
    <div className="app-shell">
      <div
        className={`sidebar-scrim ${sidebarOpen ? "open" : ""}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`} aria-label="Primary navigation">
        <div className="sidebar-header">
          <div className="brand">
            <div className="brand-logo-wrap">
              <img
                src={brandLogo}
                alt="BuildAsset logo"
                width="36"
                height="36"
                className="brand-logo-img"
              />
            </div>
            <div className="brand-text">
              <span className="brand-name">BuildAsset</span>
              <span className="brand-sub">Fleet and dispatch</span>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Workspace</div>
          <div className="nav-group">
            <button
              type="button"
              className={`nav-item ${activePage === "dashboard" ? "active" : ""}`}
              onClick={() => handleNavigate("dashboard")}
            >
              <span className="nav-icon" aria-hidden="true">
                <LayoutGrid size={16} strokeWidth={1.5} />
              </span>
              <span className="nav-label">Overview</span>
            </button>

            <button
              type="button"
              className={`nav-item ${activePage === "tracking" ? "active" : ""}`}
              onClick={() => handleNavigate("tracking")}
            >
              <span className="nav-icon" aria-hidden="true">
                <MapPin size={16} strokeWidth={1.5} />
              </span>
              <span className="nav-label">Live Tracking</span>
              <span className="nav-count">{analytics.pendingDispatches}</span>
            </button>
          </div>

          <div className="nav-section-label">Registers</div>
          <div className="nav-group">
            {Object.entries(SERVICES).map(([key, service]) => {
              const Icon = SERVICE_ICONS[key];
              return (
                <button
                  key={key}
                  type="button"
                  className={`nav-item ${activePage === key ? "active" : ""}`}
                  onClick={() => handleNavigate(key)}
                >
                  <span className="nav-icon" aria-hidden="true">
                    <Icon size={16} strokeWidth={1.5} />
                  </span>
                  <span className="nav-label">{service.title}</span>
                  <span className="nav-count">{data[key].length}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="user-avatar" aria-hidden="true">
              BA
            </div>
            <div className="user-meta">
              <strong>Administrator</strong>
              <span>Operations console</span>
            </div>
          </div>

          <button type="button" className="signout-button" onClick={handleLogout}>
            <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-toggle"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} strokeWidth={1.5} />
            </button>

            <nav className="breadcrumb" aria-label="Breadcrumb">
              <span>BuildAsset</span>
              <span className="breadcrumb-sep">/</span>
              <span className="breadcrumb-current">{pageTitle}</span>
            </nav>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="cmd-trigger"
              onClick={() => setCommandOpen(true)}
              aria-label="Open quick command search"
            >
              <Search size={15} strokeWidth={1.5} aria-hidden="true" />
              <span className="cmd-trigger-text">Quick jump</span>
              <span className="kbd-hint">Ctrl K</span>
            </button>

            <div className="gateway-status">
              <span
                className={`live-dot ${
                  loading ? "syncing" : pageError ? "error" : ""
                }`}
                aria-hidden="true"
              />
              <span className="gateway-label">
                {loading ? "Syncing" : pageError ? "Gateway issue" : "Gateway connected"}
              </span>
            </div>

            <button
              type="button"
              className="icon-toggle"
              onClick={toggleTheme}
              aria-label={theme === "graphite" ? "Switch to light theme" : "Switch to dark theme"}
            >
              {theme === "graphite" ? (
                <Sun size={16} strokeWidth={1.5} />
              ) : (
                <Moon size={16} strokeWidth={1.5} />
              )}
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={loadAll}
              disabled={loading}
            >
              <RefreshCw
                size={15}
                strokeWidth={1.5}
                className={loading ? "spin" : undefined}
                aria-hidden="true"
              />
              <span>{loading ? "Syncing" : "Refresh"}</span>
            </button>
          </div>
        </header>

        <main className="page-shell">
          {pageError && (
            <div className="alert-banner" role="alert">
              <div className="alert-banner-left">
                <AlertCircle size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>{pageError}</span>
              </div>
              <div className="alert-banner-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={loadAll}
                >
                  Retry
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setPageError("")}
                  aria-label="Dismiss error"
                >
                  <X size={14} strokeWidth={1.5} />
                </button>
              </div>
            </div>
          )}

          {noticeMessage && (
            <div className="alert-banner info" role="status">
              <div className="alert-banner-left">
                <CheckCircle2 size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>{noticeMessage}</span>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setNoticeMessage("")}
                aria-label="Dismiss notice"
              >
                <X size={14} strokeWidth={1.5} />
              </button>
            </div>
          )}

          {activePage === "dashboard" && (
            <DashboardView
              data={data}
              analytics={analytics}
              equipmentRentalRanking={equipmentRentalRanking}
              recentActivity={recentActivity}
              lastUpdated={lastUpdated}
              onNavigate={handleNavigate}
              onQuickCreate={key => openAddModal(key)}
              onInspectRecord={(serviceKey, record) =>
                setInspecting({ serviceKey, record })
              }
            />
          )}

          {activePage === "tracking" && (
            <TrackingView
              data={data}
              theme={theme}
              initialTarget={trackingTarget}
              loading={loading}
              onClearTarget={() => setTrackingTarget(null)}
              onInspectRecord={(serviceKey, record) =>
                setInspecting({ serviceKey, record })
              }
              onUpdateRecord={handleQuickUpdateRecord}
              onQuickCreate={(key, prefill) => openAddModal(key, prefill)}
              onRefresh={loadAll}
            />
          )}

          {currentService && (
            <ServiceView
              service={currentService}
              allData={data}
              records={data[activePage]}
              filteredRecords={filteredRecords}
              searchTerm={searchTerm}
              statusFilter={statusFilter}
              onSearchChange={setSearchTerm}
              onStatusFilterChange={setStatusFilter}
              onAdd={() => openAddModal(activePage)}
              onEdit={record => openEditModal(record, activePage)}
              onDelete={record => requestDelete(record, activePage)}
              onInspect={(serviceKey, record) =>
                setInspecting({ serviceKey, record })
              }
              onTrack={record => handleTrackRecord(activePage, record)}
              onExported={message => setNoticeMessage(message)}
              serviceIcon={
                ActiveServiceIcon ? (
                  <ActiveServiceIcon size={18} strokeWidth={1.5} />
                ) : null
              }
            />
          )}
        </main>
      </div>

      <DetailDrawer
        inspection={inspecting}
        allData={data}
        onClose={() => setInspecting(null)}
        onEdit={(serviceKey, record) => openEditModal(record, serviceKey)}
        onDelete={(serviceKey, record) => requestDelete(record, serviceKey)}
        onTrack={handleTrackRecord}
        onPrefillCreate={(serviceKey, prefill) => openAddModal(serviceKey, prefill)}
      />

      <CommandPalette
        open={commandOpen}
        data={data}
        onClose={() => setCommandOpen(false)}
        onNavigate={handleNavigate}
        onQuickCreate={key => openAddModal(key)}
        onInspectRecord={(serviceKey, record) =>
          setInspecting({ serviceKey, record })
        }
      />

      <RecordModal
        open={modalOpen}
        service={modalService}
        allData={data}
        editingRecord={editingRecord}
        formValues={formValues}
        saving={saving}
        formError={formError}
        onFieldChange={handleFieldChange}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
      />

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title={
          deletingService
            ? `Delete ${deletingService.singular.toLowerCase()}`
            : "Delete record"
        }
        message={
          deletingTarget && deletingService
            ? `Remove ${deletingService.singular.toLowerCase()} #${getRecordId(deletingTarget.record) ?? "—"} from this register? This action cannot be undone.`
            : "Remove this record? This action cannot be undone."
        }
        busy={deleteBusy}
        error={deleteError}
        onCancel={() => {
          if (!deleteBusy) setDeletingTarget(null);
        }}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

export default App;
