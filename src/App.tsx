import { useCallback, useEffect, useState } from 'react';
import type { AuthUser } from './types';
import { fetchCurrentUser, logoutSession } from './lib/api';
import { signOutFirebase } from './lib/firebase';
import { LoginView } from './components/LoginView';
import { TopBar } from './components/TopBar';
import { CaretakerDashboard } from './components/CaretakerDashboard';
import { ResidentDetailView } from './components/ResidentDetailView';
import { PatientPortalView } from './components/PatientPortalView';
import { Toast, type ToastMessage } from './components/Toast';

function parseResidentIdFromPath(pathname: string): number | null {
  const match = /^\/resident\/(\d+)\/?$/.exec(pathname);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  const navigate = useCallback((nextPath: string, replace = false) => {
    if (window.location.pathname !== nextPath) {
      if (replace) {
        window.history.replaceState({}, '', nextPath);
      } else {
        window.history.pushState({}, '', nextPath);
      }
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    fetchCurrentUser()
      .then((current) => {
        if (!active) return;
        setUser(current);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
      })
      .finally(() => {
        if (active) setBooting(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAuthenticated = useCallback(
    (authUser: AuthUser) => {
      setUser(authUser);
      navigate('/', true);
    },
    [navigate],
  );

  const handleLogout = useCallback(async () => {
    await logoutSession();
    await signOutFirebase();
    setUser(null);
    navigate('/', true);
    notify('success', 'You have been signed out.');
  }, [navigate, notify]);

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center">
        <div className="text-center">
          <div className="h-10 w-10 rounded-full border-2 border-[#CCFBF1] border-t-[#0F766E] animate-spin mx-auto" />
          <p className="mt-3 text-sm font-medium text-[#526664]">Opening CareNest...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginView onAuthenticated={handleAuthenticated} onNotify={notify} />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const residentId = user.role === 'caretaker' ? parseResidentIdFromPath(pathname) : null;
  const activePath: 'dashboard' | 'resident' | 'patient' =
    user.role === 'patient' ? 'patient' : residentId ? 'resident' : 'dashboard';

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex flex-col">
      <TopBar
        user={user}
        activePath={activePath}
        onNavigateHome={() => navigate('/')}
        onLogout={handleLogout}
      />

      <div className="flex-1">
        {user.role === 'patient' ? (
          <PatientPortalView />
        ) : residentId ? (
          <ResidentDetailView
            residentId={residentId}
            onBack={() => navigate('/')}
            onNotify={notify}
          />
        ) : (
          <CaretakerDashboard
            user={user}
            onSelectResident={(id) => navigate(`/resident/${id}`)}
            onNotify={notify}
          />
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
