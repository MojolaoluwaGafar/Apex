import { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { DashboardPage } from "./pages/DashboardPage";
import { RunningPage } from "./pages/RunningPage";
import { FootballPage } from "./pages/FootballPage";
import { RecoveryPage } from "./pages/RecoveryPage";
import { CodingPage } from "./pages/CodingPage";
import { HabitsPage } from "./pages/HabitsPage";
import { InsightsPage } from "./pages/InsightsPage";
import { FinancePage } from "./pages/FinancePage";
import { HealthPage } from "./pages/HealthPage";
import { JobsPage } from "./pages/JobsPage";
import { AppLayout } from "./components/AppLayout";
import { isPageId, type PageId } from "./components/pages";
import { AreasProvider } from "./context/AreasProvider";
import { AreaPage } from "./pages/AreaPage";
import { ManageAreasPage } from "./pages/ManageAreasPage";
import { NewAreaPage } from "./pages/NewAreaPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { AchievementsPage } from "./pages/AchievementsPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { NotificationsProvider } from "./context/NotificationsProvider";
import { onReminderTapped } from "./features/notifications/device";
import { IconBolt } from "./components/icons";

const PAGE_STORAGE_KEY = "apex.page";

// Simple view switching (no router). The current page is remembered so a
// refresh returns to it.
function readStoredPage(): PageId {
  try {
    const stored = localStorage.getItem(PAGE_STORAGE_KEY);
    return stored && isPageId(stored) ? stored : "dashboard";
  } catch {
    return "dashboard";
  }
}

function AppShell() {
  const { user, isLoading, reconnecting } = useAuth();
  const [authView, setAuthView] = useState<"login" | "register">("login");
  const [page, setPage] = useState<PageId>(readStoredPage);

  const navigate = (next: PageId) => {
    setPage(next);
    window.scrollTo({ top: 0 });
    try {
      localStorage.setItem(PAGE_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  // Tapping a phone reminder opens the page that deals with it.
  useEffect(() => onReminderTapped((p) => isPageId(p) && navigate(p)), []);

  if (isLoading) {
    return (
      <div className="splash" role="status" aria-label="Loading">
        <span className="brand-mark">
          <IconBolt />
        </span>
        {reconnecting && <p className="splash-note">Waking up the server… this can take a minute.</p>}
      </div>
    );
  }

  if (!user) {
    return authView === "login" ? (
      <LoginPage onSwitchToRegister={() => setAuthView("register")} />
    ) : (
      <RegisterPage onSwitchToLogin={() => setAuthView("login")} />
    );
  }

  // Onboarding (D21) shows until it's finished or skipped, and again on request
  // from Manage areas. It's full screen, outside the app shell.
  const firstRun = !user.onboardedAt;
  if (firstRun || page === "onboarding") {
    return (
      <AreasProvider>
        <OnboardingPage redo={!firstRun} onDone={() => navigate(firstRun ? "dashboard" : "areas")} />
      </AreasProvider>
    );
  }

  return (
    <AreasProvider>
      <NotificationsProvider page={page}>
        <AppLayout page={page} onNavigate={navigate}>
          {page === "dashboard" && <DashboardPage onNavigate={navigate} />}
          {page === "running" && <RunningPage />}
          {page === "football" && <FootballPage />}
          {page === "recovery" && <RecoveryPage />}
          {page === "coding" && <CodingPage onNavigate={navigate} />}
          {page === "habits" && <HabitsPage />}
          {page === "finance" && <FinancePage />}
          {page === "health" && <HealthPage />}
          {page === "jobs" && <JobsPage />}
          {page === "insights" && <InsightsPage />}
          {page === "achievements" && <AchievementsPage />}
          {page === "notifications" && <NotificationsPage onNavigate={navigate} />}
          {page === "areas" && <ManageAreasPage onNavigate={navigate} />}
          {page === "new-area" && <NewAreaPage onNavigate={navigate} />}
          {page.startsWith("area:") && <AreaPage key={page} areaId={page.slice(5)} onNavigate={navigate} />}
        </AppLayout>
      </NotificationsProvider>
    </AreasProvider>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}

export default App;
