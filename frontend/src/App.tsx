import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/layout/Layout';
import { Login } from './pages/auth/Login';
import { Register } from './pages/auth/Register';
import { ForgotPassword } from './pages/auth/ForgotPassword';
import { ResetPassword } from './pages/auth/ResetPassword';
import { ActivateAccount } from './pages/auth/ActivateAccount';
import { VerifyEmail } from './pages/auth/VerifyEmail';
import { CompanyDashboard } from './pages/dashboard/CompanyDashboard';
import { SuperAdminDashboard } from './pages/superadmin/SuperAdminDashboard';
import { ClientsPage } from './pages/clients/ClientsPage';
import { SuppliersPage } from './pages/suppliers/SuppliersPage';
import { CatalogPage } from './pages/catalog/CatalogPage';
import { TasksPage } from './pages/tasks/TasksPage';
import { CalendarPage } from './pages/calendar/CalendarPage';
import { QuotesPage } from './pages/quotes/QuotesPage';
import { InvoicesPage } from './pages/invoices/InvoicesPage';
import { SubscriptionPage } from './pages/subscription/SubscriptionPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { ShieldOff, AlertTriangle } from 'lucide-react';

// ============================================================
// ACCESS BLOCKED SCREEN
// ============================================================
const AccessBlockedScreen: React.FC<{ reason: string }> = ({ reason }) => {
  const { logout, subscription } = useAuth();

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
      padding: '2rem',
    }}>
      <div style={{
        background: 'rgba(255,255,255,0.05)',
        backdropFilter: 'blur(20px)',
        borderRadius: '1.5rem',
        border: '1px solid rgba(255,255,255,0.1)',
        padding: '3rem',
        maxWidth: '500px',
        width: '100%',
        textAlign: 'center',
      }}>
        <div style={{
          width: '80px',
          height: '80px',
          borderRadius: '50%',
          background: 'rgba(239,68,68,0.15)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 1.5rem',
        }}>
          <ShieldOff size={40} color="#ef4444" />
        </div>
        <h1 style={{ color: '#fff', fontSize: '1.5rem', marginBottom: '1rem' }}>
          Accesso Bloccato
        </h1>
        <p style={{ color: 'rgba(255,255,255,0.7)', marginBottom: '2rem', lineHeight: '1.6' }}>
          {reason}
        </p>
        {subscription && (
          <div style={{
            background: 'rgba(255,255,255,0.05)',
            borderRadius: '0.75rem',
            padding: '1rem',
            marginBottom: '2rem',
          }}>
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.8rem', marginBottom: '0.5rem' }}>
              Stato abbonamento
            </div>
            <div style={{
              color: '#ef4444',
              fontWeight: 600,
              fontSize: '1.1rem',
            }}>
              {subscription.status === 'EXPIRED' ? 'Scaduto' :
               subscription.status === 'SUSPENDED' ? 'Sospeso' :
               subscription.status === 'CANCELLED' ? 'Cancellato' :
               subscription.status}
            </div>
          </div>
        )}
        <button
          onClick={logout}
          style={{
            background: 'rgba(255,255,255,0.1)',
            border: '1px solid rgba(255,255,255,0.2)',
            color: '#fff',
            padding: '0.75rem 2rem',
            borderRadius: '0.75rem',
            cursor: 'pointer',
            fontSize: '0.95rem',
            transition: 'all 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.2)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
          }}
        >
          Esci
        </button>
      </div>
    </div>
  );
};

// ============================================================
// ACCESS DENIED SCREEN (ROLE RESTRICTION)
// ============================================================
const AccessDeniedScreen: React.FC<{ message: string; onBack: () => void }> = ({ message, onBack }) => (
  <div style={{ maxWidth: '520px', margin: '60px auto', textAlign: 'center', padding: '36px' }} className="card">
    <div style={{
      width: '64px',
      height: '64px',
      borderRadius: '50%',
      background: 'rgba(239,68,68,0.15)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      margin: '0 auto 1.25rem',
    }}>
      <AlertTriangle size={32} color="#ef4444" />
    </div>
    <h2 style={{ fontSize: '1.4rem', color: '#ffffff', marginBottom: '8px' }}>Accesso Negato</h2>
    <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '24px', lineHeight: '1.5' }}>
      {message}
    </p>
    <button className="btn btn-primary" onClick={onBack}>
      Torna alla Dashboard
    </button>
  </div>
);

// ============================================================
// LOADING SCREEN
// ============================================================
const LoadingScreen: React.FC = () => (
  <div style={{
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
  }}>
    <div style={{ textAlign: 'center' }}>
      <div style={{
        width: '48px',
        height: '48px',
        border: '3px solid rgba(255,255,255,0.1)',
        borderTopColor: '#6366f1',
        borderRadius: '50%',
        animation: 'spin 0.8s linear infinite',
        margin: '0 auto 1rem',
      }} />
      <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.9rem' }}>
        Caricamento OMNIVIA...
      </p>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  </div>
);

// ============================================================
// CONNECTION ERROR
// ============================================================
const ConnectionError: React.FC<{ onRetry: () => void }> = ({ onRetry }) => (
  <div style={{
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
    padding: '2rem',
  }}>
    <div style={{
      background: 'rgba(255,255,255,0.05)',
      backdropFilter: 'blur(20px)',
      borderRadius: '1.5rem',
      border: '1px solid rgba(255,255,255,0.1)',
      padding: '3rem',
      maxWidth: '500px',
      width: '100%',
      textAlign: 'center',
    }}>
      <div style={{
        width: '80px',
        height: '80px',
        borderRadius: '50%',
        background: 'rgba(245,158,11,0.15)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        margin: '0 auto 1.5rem',
      }}>
        <AlertTriangle size={40} color="#f59e0b" />
      </div>
      <h1 style={{ color: '#fff', fontSize: '1.5rem', marginBottom: '1rem' }}>
        Connessione non disponibile
      </h1>
      <p style={{ color: 'rgba(255,255,255,0.7)', marginBottom: '2rem', lineHeight: '1.6' }}>
        Impossibile connettersi al server OMNIVIA. Verifica che il backend sia attivo e riprova.
      </p>
      <button
        onClick={onRetry}
        style={{
          background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
          border: 'none',
          color: '#fff',
          padding: '0.75rem 2rem',
          borderRadius: '0.75rem',
          cursor: 'pointer',
          fontSize: '0.95rem',
        }}
      >
        Riprova
      </button>
    </div>
  </div>
);

const getInitialActivationToken = (): string | null => {
  const params = new URLSearchParams(window.location.search);
  return params.get('activationToken') || (window.location.pathname === '/activate' ? params.get('token') : null);
};

const getInitialVerifyEmailToken = (): string | null => {
  const params = new URLSearchParams(window.location.search);
  return params.get('verifyEmailToken') || (window.location.pathname === '/verify-email' ? params.get('token') : null);
};

const getInitialResetToken = (): string | null => {
  const params = new URLSearchParams(window.location.search);
  return params.get('resetToken') || (window.location.pathname === '/reset-password' ? params.get('token') : null);
};

// ============================================================
// MAIN APP CONTENT
// ============================================================
const AppContent: React.FC = () => {
  const { isAuthenticated, isLoading, user, isSuperAdmin, isAccessBlocked, accessBlockedReason, connectionError, retryConnection } = useAuth();
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'verify'>('login');
  const [activationToken, setActivationToken] = useState<string | null>(() => getInitialActivationToken());
  const [verifyEmailToken, setVerifyEmailToken] = useState<string | null>(() => getInitialVerifyEmailToken());
  const [resetToken, setResetToken] = useState<string | null>(() => getInitialResetToken());
  const [currentTab, setCurrentTab] = useState<string>('dashboard');

  const handleActivationComplete = () => {
    setActivationToken(null);
    setAuthMode('login');
    if (window.location.search || window.location.pathname === '/activate') {
      window.history.replaceState({}, document.title, '/');
    }
  };

  const handleVerifyComplete = () => {
    setVerifyEmailToken(null);
    setAuthMode('login');
    if (window.location.search || window.location.pathname === '/verify-email') {
      window.history.replaceState({}, document.title, '/');
    }
  };

  const handleResetComplete = () => {
    setResetToken(null);
    setAuthMode('login');
    if (window.location.search || window.location.pathname === '/reset-password') {
      window.history.replaceState({}, document.title, '/');
    }
  };

  const userRole = isSuperAdmin ? 'SUPER_ADMIN_OMNIVIA' : (user?.companyRole || user?.role || 'EMPLOYEE');
  const isAdmin = userRole === 'ADMIN';
  const isManager = userRole === 'MANAGER';
  const isStaff = userRole === 'EMPLOYEE' || (userRole as string) === 'STAFF';

  // Sincronizza il tab con il ruolo: Super Admin va sempre al pannello dedicato
  React.useEffect(() => {
    if (isSuperAdmin) {
      setCurrentTab('superadmin');
    } else if (currentTab === 'superadmin') {
      setCurrentTab('dashboard');
    }
  }, [isSuperAdmin]);

  // If an activation token is present in URL, show activation page
  if (activationToken) {
    return <ActivateAccount token={activationToken} onComplete={handleActivationComplete} />;
  }

  // If an email verification token is present in URL, show verification page
  if (verifyEmailToken) {
    return <VerifyEmail token={verifyEmailToken} onComplete={handleVerifyComplete} />;
  }

  // If a password reset token is present in URL, show password reset page
  if (resetToken) {
    return <ResetPassword token={resetToken} onComplete={handleResetComplete} />;
  }

  // Show loading while checking auth
  if (isLoading) {
    return <LoadingScreen />;
  }

  // Show connection/rate-limit error screen instead of wiping session
  if (connectionError && !isAuthenticated) {
    return <ConnectionError onRetry={retryConnection} />;
  }

  // If not authenticated, show Auth Pages
  if (!isAuthenticated) {
    if (authMode === 'register') {
      return <Register onSwitchToLogin={() => setAuthMode('login')} />;
    }
    if (authMode === 'forgot') {
      return <ForgotPassword onSwitchToLogin={() => setAuthMode('login')} />;
    }
    if (authMode === 'verify') {
      return <VerifyEmail onComplete={() => setAuthMode('login')} />;
    }
    return (
      <Login
        onSwitchToRegister={() => setAuthMode('register')}
        onSwitchToForgot={() => setAuthMode('forgot')}
        onSwitchToVerify={() => setAuthMode('verify')}
      />
    );
  }

  // If access blocked (expired/suspended/cancelled), show blocked screen
  // Allow access to subscription page so users can see their status
  if (isAccessBlocked && accessBlockedReason && currentTab !== 'subscription') {
    return <AccessBlockedScreen reason={accessBlockedReason} />;
  }

  // Quick action shortcut dispatcher
  const handleQuickAction = (action: 'quote' | 'invoice' | 'task' | 'client') => {
    if (isStaff && (action === 'quote' || action === 'invoice')) {
      return;
    }
    switch (action) {
      case 'quote': setCurrentTab('quotes'); break;
      case 'invoice': setCurrentTab('invoices'); break;
      case 'task': setCurrentTab('tasks'); break;
      case 'client': setCurrentTab('clients'); break;
    }
  };

  const handleSelectTab = (tab: string) => {
    // Blocco sicurezza frontend: Super Admin rimane su superadmin
    if (isSuperAdmin && tab !== 'superadmin') {
      return;
    }
    // Utenti aziendali non possono aprire la console Super Admin
    if (!isSuperAdmin && tab === 'superadmin') {
      return;
    }
    // Staff non può aprire sezioni contabili o amministrative
    if (isStaff && ['quotes', 'invoices', 'suppliers', 'catalog', 'subscription', 'settings'].includes(tab)) {
      return;
    }
    // Manager non può aprire impostazioni riservate o abbonamento
    if (isManager && ['subscription', 'settings'].includes(tab)) {
      return;
    }
    setCurrentTab(tab);
  };

  const renderContent = () => {
    // 1. Super Admin OMNIVIA: solo console globale
    if (isSuperAdmin) {
      return <SuperAdminDashboard />;
    }

    // 2. Protezione assoluta: azienda cliente non può accedere al Super Admin
    if (currentTab === 'superadmin') {
      return (
        <AccessDeniedScreen
          message="Area protetta. La Console Super Admin è accessibile esclusivamente ai fondatori e account autorizzati OMNIVIA."
          onBack={() => setCurrentTab('dashboard')}
        />
      );
    }

    // 3. Protezione Staff: non può accedere a fatture, preventivi, fornitori, catalogo, abbonamento, impostazioni
    if (isStaff && ['quotes', 'invoices', 'suppliers', 'catalog', 'subscription', 'settings'].includes(currentTab)) {
      return (
        <AccessDeniedScreen
          message="Il tuo ruolo Staff non dispone dei permessi di accesso per questo modulo aziendale."
          onBack={() => setCurrentTab('dashboard')}
        />
      );
    }

    // 4. Protezione Manager: non può gestire l'abbonamento né le impostazioni fiscali/team dell'azienda
    if (isManager && ['subscription', 'settings'].includes(currentTab)) {
      return (
        <AccessDeniedScreen
          message="L'accesso alle impostazioni fiscali, alla gestione dei collaboratori e all'abbonamento è riservato all'Amministratore aziendale."
          onBack={() => setCurrentTab('dashboard')}
        />
      );
    }

    switch (currentTab) {
      case 'dashboard':
        return (
          <CompanyDashboard
            onNavigate={(tab) => handleSelectTab(tab)}
            onOpenQuickAction={handleQuickAction}
          />
        );
      case 'clients':
        return <ClientsPage />;
      case 'suppliers':
        return <SuppliersPage />;
      case 'catalog':
        return <CatalogPage />;
      case 'tasks':
        return <TasksPage />;
      case 'calendar':
        return <CalendarPage />;
      case 'quotes':
        return <QuotesPage onNavigateToInvoice={() => handleSelectTab('invoices')} />;
      case 'invoices':
        return <InvoicesPage />;
      case 'subscription':
        return <SubscriptionPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return (
          <CompanyDashboard
            onNavigate={(tab) => handleSelectTab(tab)}
            onOpenQuickAction={handleQuickAction}
          />
        );
    }
  };

  return (
    <Layout
      currentTab={currentTab}
      onSelectTab={handleSelectTab}
      onQuickAction={handleQuickAction}
    >
      {renderContent()}
    </Layout>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
