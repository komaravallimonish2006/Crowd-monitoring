import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { LiveStreamProvider } from "./context/LiveStreamContext";
import { AlertLogPage } from "./pages/AlertLogPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { LiveMonitorPage } from "./pages/LiveMonitorPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ZoneStudioPage } from "./pages/ZoneStudioPage";

export default function App() {
  return (
    <BrowserRouter>
      <LiveStreamProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/monitor" element={<LiveMonitorPage />} />
            <Route path="/zones" element={<ZoneStudioPage />} />
            <Route path="/alerts" element={<AlertLogPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </LiveStreamProvider>
    </BrowserRouter>
  );
}
