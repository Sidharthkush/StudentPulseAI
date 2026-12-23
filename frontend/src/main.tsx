import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import "@fontsource-variable/inter";
import "./styles/global.css";
import { LoadingSpinner } from "./components/ui/Controls";
import Home from "./pages/Home";
import Auth from "./pages/Auth";
import { AuthProvider } from "./contexts/AuthProvider";
import { ThemeProvider } from "./contexts/ThemeProvider";
const Account = lazy(() => import("./pages/Account"));
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <Suspense
            fallback={
              <main className="grid min-h-screen place-items-center">
                <LoadingSpinner />
              </main>
            }
          >
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Auth mode="login" />} />
              <Route path="/register" element={<Auth mode="register" />} />
              <Route path="/forgot-password" element={<Auth mode="reset" />} />
              <Route path="/onboarding" element={<Account />} />
              <Route path="/dashboard" element={<Account />} />
              <Route path="/academics" element={<Account />} />
              <Route path="/career" element={<Account />} />
              <Route path="/assessment" element={<Account />} />
              <Route path="/reports" element={<Account />} />
              <Route path="/roadmap" element={<Account />} />
              <Route path="/practice" element={<Account />} />
              <Route path="/mistakes" element={<Account />} />
              <Route path="/progress" element={<Account />} />
              <Route path="/profile/edit" element={<Account />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
);
