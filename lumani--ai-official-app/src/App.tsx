import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { VoiceProvider } from "./context/VoiceContext";
import Login from "./components/Login";
import Dashboard from "./components/Dashboard";
import Admin from "./components/Admin";
import Subscription from "./components/Subscription";

function ProtectedRoute({ children, adminOnly = false }: { children: React.ReactNode, adminOnly?: boolean }) {
  const { user, loading } = useAuth();

  // Auto-refresh/redirect check every 30 seconds
  React.useEffect(() => {
    if (!user || user.isAdmin || user.isSubscribed || !user.subscriptionExpiry) return;
    
    const interval = setInterval(() => {
      const expired = new Date(user.subscriptionExpiry!).getTime() < Date.now();
      if (expired && window.location.pathname !== "/subscription") {
        window.location.href = "/subscription";
      }
    }, 30000); // Check every 30 seconds
    
    return () => clearInterval(interval);
  }, [user]);
  
  if (loading) return (
    <div className="min-h-screen bg-lumani-bg flex items-center justify-center">
      <div className="w-12 h-12 border-4 border-neon-blue border-t-transparent rounded-full animate-spin"></div>
    </div>
  );
  
  if (!user) return <Navigate to="/login" />;
  if (adminOnly && !user.isAdmin) return <Navigate to="/" />;

  // Redirect to subscription if trial expired and not subscribed
  const isTrialExpired = user.subscriptionExpiry && new Date(user.subscriptionExpiry).getTime() < Date.now();
  
  if (!user.isSubscribed && isTrialExpired && !user.isAdmin && window.location.pathname !== "/subscription") {
    return <Navigate to="/subscription" />;
  }
  
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <VoiceProvider>
        <div className="min-h-screen bg-lumani-bg text-slate-100 font-sans selection:bg-neon-blue/30">
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/" element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              } />
              <Route path="/subscription" element={
                <ProtectedRoute>
                  <Subscription />
                </ProtectedRoute>
              } />
              <Route path="/admin" element={
                <ProtectedRoute adminOnly>
                  <Admin />
                </ProtectedRoute>
              } />
            </Routes>
          </BrowserRouter>
        </div>
      </VoiceProvider>
    </AuthProvider>
  );
}
