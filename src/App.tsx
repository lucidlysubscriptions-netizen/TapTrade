import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { ReactElement } from "react";
import { Connect } from "@/screens/Connect";
import { Strategies } from "@/screens/Strategies";
import { StrategyDetail } from "@/screens/StrategyDetail";
import { Positions } from "@/screens/Positions";
import { Profile } from "@/screens/Profile";
import { Layout } from "@/components/Layout";
import { ToastProvider } from "@/components/Toast";
import { useStore } from "@/store/useStore";

function RequireConnected({ children }: { children: ReactElement }) {
  const connected = useStore((s) => s.demoConnected);
  const loc = useLocation();
  if (!connected) return <Navigate to="/connect" replace state={{ from: loc }} />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <Routes>
          <Route path="/connect" element={<Connect />} />

          {/* Full-screen routes (no Layout/BottomNav) */}
          <Route
            path="/strategy/:id"
            element={
              <RequireConnected>
                <StrategyDetail />
              </RequireConnected>
            }
          />

          {/* Standard layout routes */}
          <Route
            path="/*"
            element={
              <RequireConnected>
                <Layout>
                  <Routes>
                    <Route index element={<Navigate to="/strategies" replace />} />
                    <Route path="strategies" element={<Strategies />} />
                    <Route path="positions" element={<Positions />} />
                    <Route path="profile" element={<Profile />} />
                    <Route path="*" element={<Navigate to="/strategies" replace />} />
                  </Routes>
                </Layout>
              </RequireConnected>
            }
          />
        </Routes>
      </ToastProvider>
    </BrowserRouter>
  );
}
