import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { SessionProvider, useSession } from "./lib/session";
import { AdvisePage } from "./pages/AdvisePage";
import { AuthPage } from "./pages/AuthPage";
import { MyQueriesPage } from "./pages/MyQueriesPage";
import { NewQueryPage } from "./pages/NewQueryPage";
import { ProfilePage } from "./pages/ProfilePage";
import { QueryDetailPage } from "./pages/QueryDetailPage";
import "./styles.css";

function App() {
  const { me, loading } = useSession();
  if (loading) return <div className="spinner full" />;
  if (!me) return <AuthPage />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<NewQueryPage />} />
        <Route path="my" element={<MyQueriesPage />} />
        <Route path="my/:id" element={<QueryDetailPage />} />
        <Route path="advise" element={<AdvisePage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <App />
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
