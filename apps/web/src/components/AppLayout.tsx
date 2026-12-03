import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "../context/AuthContext";
import { useAreas } from "../context/areasContext";
import { useNotifications } from "../context/notificationsContext";
import { CurrentPageContext, type PageId } from "./pages";
import { buildNav, pillarAttrs, type NavItem } from "./nav";
import { AreaIcon, IconBell, IconBolt, IconLogout, IconMoon, IconMore, IconPlus, IconSettings, IconSun } from "./icons";

const THEME_KEY = "apex.theme";
type Theme = "light" | "dark";

function systemTheme(): Theme {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readTheme(): Theme | null {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : null;
  } catch {
    return null;
  }
}

/** Follows the system theme until the user picks one; the choice is remembered. */
function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => readTheme() ?? systemTheme());

  useEffect(() => {
    if (readTheme()) document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  return { theme, toggle };
}

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <IconBolt />
      </span>
      Apex
    </div>
  );
}

export function AppLayout({ page, onNavigate, children }: { page: PageId; onNavigate: (page: PageId) => void; children: ReactNode }) {
  const { user, logout } = useAuth();
  const { areas } = useAreas();
  const { theme, toggle } = useTheme();
  const unread = useNotifications().data?.inbox.length ?? 0;
  const bellLabel = unread ? `Notifications, ${unread} new` : "Notifications";
  const count = unread > 9 ? "9+" : String(unread);
  const [moreOpen, setMoreOpen] = useState(false);
  const initial = (user?.firstName ?? "?").charAt(0).toUpperCase();
  const ThemeIcon = theme === "dark" ? IconSun : IconMoon;
  const themeLabel = theme === "dark" ? "Light mode" : "Dark mode";

  const nav = buildNav(areas);
  const [dashboardItem, ...rest] = nav;
  const insightsItem = rest[rest.length - 1]!;
  const areaItems = rest.slice(0, -1);
  const current = nav.find((n) => n.page === page);
  const go = (next: PageId) => {
    setMoreOpen(false);
    onNavigate(next);
  };

  const navButton = (item: NavItem) => (
    <button
      key={item.page}
      type="button"
      className="nav-item"
      {...pillarAttrs(item.page, item.color)}
      onClick={() => go(item.page)}
      aria-current={item.page === page ? "page" : undefined}
    >
      <span className="nav-icon">
        <AreaIcon icon={item.icon} />
      </span>
      <span className="nav-text">{item.label}</span>
    </button>
  );

  // Phone tab bar: Dashboard, the first three areas, and "More" for everything else.
  const tabItems = [dashboardItem!, ...areaItems.slice(0, 3)];
  const inMore = !tabItems.some((t) => t.page === page);

  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Main" className="nav">
          {navButton(dashboardItem!)}
          <div className="nav-label nav-label-row">
            <span>Areas</span>
            <button type="button" className="nav-add" onClick={() => go("new-area")} aria-label="Add an area" title="Add an area">
              <IconPlus />
            </button>
          </div>
          {areaItems.map(navButton)}
          <div className="nav-label">Review</div>
          {navButton(insightsItem)}
        </nav>

        <div className="sidebar-foot">
          <button type="button" className="nav-item" onClick={() => go("notifications")} aria-current={page === "notifications" ? "page" : undefined} aria-label={bellLabel}>
            <span className="nav-icon nav-icon-neutral">
              <IconBell />
            </span>
            Notifications
            {unread > 0 && <span className="count-badge">{count}</span>}
          </button>
          <button type="button" className="nav-item" onClick={() => go("areas")} aria-current={page === "areas" ? "page" : undefined}>
            <span className="nav-icon nav-icon-neutral">
              <IconSettings />
            </span>
            Manage areas
          </button>
          <button type="button" className="nav-item" onClick={toggle}>
            <span className="nav-icon nav-icon-neutral">
              <ThemeIcon />
            </span>
            {themeLabel}
          </button>
          <div className="user-chip">
            <span className="avatar">{initial}</span>
            <div className="who">
              <div className="who-name">{user?.firstName}</div>
              <div className="who-email">{user?.email}</div>
            </div>
            <button type="button" className="icon-btn" onClick={logout} aria-label="Log out" title="Log out">
              <IconLogout />
            </button>
          </div>
        </div>
      </aside>

      <div style={{ minWidth: 0 }}>
        <header className="topbar">
          <Brand />
          <div style={{ display: "flex", gap: 4 }}>
            <button type="button" className="icon-btn topbar-btn bell-btn" onClick={() => go("notifications")} aria-label={bellLabel}>
              <IconBell />
              {unread > 0 && <span className="count-badge">{count}</span>}
            </button>
            <button type="button" className="icon-btn topbar-btn" onClick={toggle} aria-label={themeLabel}>
              <ThemeIcon />
            </button>
            <button type="button" className="icon-btn topbar-btn" onClick={logout} aria-label="Log out">
              <IconLogout />
            </button>
          </div>
        </header>

        <CurrentPageContext.Provider value={page}>
          <main key={page} className="main" {...pillarAttrs(page, current?.color)}>
            {children}
          </main>
        </CurrentPageContext.Provider>
      </div>

      <nav aria-label="Main" className="tabbar">
        {tabItems.map((item) => (
          <button
            key={item.page}
            type="button"
            className="tab"
            {...pillarAttrs(item.page, item.color)}
            onClick={() => go(item.page)}
            aria-current={item.page === page ? "page" : undefined}
          >
            <AreaIcon icon={item.icon} />
            <span>{item.short}</span>
          </button>
        ))}
        <button type="button" className="tab" data-pillar="dashboard" onClick={() => setMoreOpen(true)} aria-current={inMore ? "page" : undefined} aria-haspopup="dialog">
          <IconMore />
          <span>More</span>
        </button>
      </nav>

      {moreOpen && (
        <div className="sheet-backdrop" onClick={() => setMoreOpen(false)}>
          <div className="sheet" role="dialog" aria-label="All pages" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="sheet-grid">
              {[...areaItems.slice(3), insightsItem].map((item) => (
                <button key={item.page} type="button" className="sheet-item" {...pillarAttrs(item.page, item.color)} onClick={() => go(item.page)} aria-current={item.page === page ? "page" : undefined}>
                  <span className="nav-icon">
                    <AreaIcon icon={item.icon} />
                  </span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
            <div className="sheet-actions">
              <button type="button" className="btn btn-secondary" onClick={() => go("areas")}>
                <IconSettings /> Manage areas
              </button>
              <button type="button" className="btn btn-primary" onClick={() => go("new-area")}>
                <IconPlus /> Add an area
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
