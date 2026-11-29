import { ArrowRight, Check, Moon, Sun } from "lucide-react";
import brandLogo from "../assets/buildasset-logo.jpg";

export function LoginView({
  email,
  password,
  loading,
  error,
  theme,
  onToggleTheme,
  onEmailChange,
  onPasswordChange,
  onSubmit
}) {
  return (
    <div className="login-shell">
      <header className="login-topbar">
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
          className="icon-toggle"
          onClick={onToggleTheme}
          aria-label={theme === "graphite" ? "Switch to light theme" : "Switch to dark theme"}
        >
          {theme === "graphite" ? (
            <Sun size={16} strokeWidth={1.5} />
          ) : (
            <Moon size={16} strokeWidth={1.5} />
          )}
        </button>
      </header>

      <main className="login-layout">
        <section className="login-copy">
          <h1>Equipment, rentals and site dispatches in one register</h1>
          <p>
            Coordinate contractor allocations, machinery availability and site deliveries across active construction projects.
          </p>

          <ul className="login-points">
            <li>
              <Check size={16} strokeWidth={1.5} />
              <span>Track live equipment status across yards and job sites</span>
            </li>
            <li>
              <Check size={16} strokeWidth={1.5} />
              <span>Manage contractor bookings, durations and rental values</span>
            </li>
            <li>
              <Check size={16} strokeWidth={1.5} />
              <span>Follow live vehicle routes and dispatches on Google Maps</span>
            </li>
          </ul>
        </section>

        <section className="login-card" aria-label="Sign in">
          <div className="login-card-header">
            <h2>Sign in to BuildAsset</h2>
            <p>Enter your contractor workspace credentials</p>
          </div>

          <form className="login-form" onSubmit={onSubmit}>
            <div className="form-field">
              <label htmlFor="login-email">Email address</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={event => onEmailChange(event.target.value)}
                placeholder="coordinator@company.com"
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={event => onPasswordChange(event.target.value)}
                placeholder="Password"
                required
              />
            </div>

            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary btn-lg login-submit"
              disabled={loading}
            >
              <span>{loading ? "Signing in" : "Sign in"}</span>
              {!loading && <ArrowRight size={16} strokeWidth={1.5} />}
            </button>
          </form>
        </section>
      </main>

      <footer className="login-footer">
        <span>BuildAsset Operations</span>
        <span className="mono">Gateway localhost:8080</span>
      </footer>
    </div>
  );
}
