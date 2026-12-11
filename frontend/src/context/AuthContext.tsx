import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User, UserRole, CompanyStatus, SubscriptionStatus } from '../types';
import { api, getToken, removeToken, ApiError } from '../services/api';

interface AuthUser extends User {
  isSuperAdmin: boolean;
}

export interface CompanyInfo {
  id: string;
  name: string;
  status: CompanyStatus;
  role?: UserRole;
  vatNumber?: string | null;
  fiscalCode?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  address?: string | null;
  city?: string | null;
  province?: string | null;
  postalCode?: string | null;
  country?: string;
  invoicePrefix?: string | null;
  invoiceNextNumber?: number;
  quotePrefix?: string | null;
  quoteNextNumber?: number;
  defaultVatRate?: number;
  currency?: string;
}

interface SubscriptionInfo {
  status: SubscriptionStatus;
  trialStart?: string | null;
  trialEnd?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  daysRemaining?: number;
  plan?: { id: string; name: string } | null;
}

interface AuthContextType {
  user: AuthUser | null;
  company: CompanyInfo | null;
  subscription: SubscriptionInfo | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, pass: string) => Promise<void>;
  register: (data: any) => Promise<{
    requiresEmailVerification: boolean;
    email: string;
    emailSent: boolean;
    emailError?: string;
  }>;
  logout: () => void;
  clearError: () => void;
  refreshProfile: () => Promise<void>;
  isSuperAdmin: boolean;
  isAccessBlocked: boolean;
  accessBlockedReason: string | null;
  connectionError: string | null;
  retryConnection: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const isSuperAdmin = user?.role === 'SUPER_ADMIN_OMNIVIA' || user?.isSuperAdmin === true;

  // Determine if access is blocked based on subscription status
  const getAccessBlockedInfo = useCallback(() => {
    if (isSuperAdmin) return { blocked: false, reason: null };
    if (!company) return { blocked: false, reason: null };

    const companyStatus = company.status;
    const subStatus = subscription?.status;

    if (companyStatus === 'SUSPENDED') {
      return { blocked: true, reason: 'Il tuo account è stato sospeso. Contatta il supporto per informazioni.' };
    }
    if (companyStatus === 'CANCELLED') {
      return { blocked: true, reason: 'Il tuo account è stato cancellato.' };
    }
    if (companyStatus === 'EXPIRED' || subStatus === 'EXPIRED') {
      return { blocked: true, reason: 'Il tuo abbonamento è scaduto. Contatta il supporto per rinnovarlo.' };
    }
    return { blocked: false, reason: null };
  }, [isSuperAdmin, company, subscription]);

  const { blocked: isAccessBlocked, reason: accessBlockedReason } = getAccessBlockedInfo();

  // Load profile from existing token
  const loadProfile = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setConnectionError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setConnectionError(null);
    try {
      const profile = await api.auth.getProfile();
      const userData: AuthUser = {
        ...profile.user,
        isSuperAdmin: profile.user.role === 'SUPER_ADMIN_OMNIVIA',
      };
      setUser(userData);
      if (profile.company) setCompany(profile.company);
      if (profile.subscription) setSubscription(profile.subscription);
    } catch (err: any) {
      // Non cancellare una sessione valida per errori di rete o rate limit (429)
      if (err instanceof ApiError && (err.status === 0 || err.status === 429)) {
        setConnectionError(err.message);
        return;
      }
      // Token invalid/expired
      removeToken();
      localStorage.removeItem('omnivia_user');
      setUser(null);
      setCompany(null);
      setSubscription(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.auth.login(email, password);
      const isSuper = data.user.role === 'SUPER_ADMIN_OMNIVIA' || (data as any).user?.isSuperAdmin === true;
      const userData: AuthUser = {
        ...data.user,
        isSuperAdmin: isSuper,
      };
      setUser(userData);
      if (data.company) {
        setCompany(data.company);
      } else {
        setCompany(null);
      }
      if (data.subscription) {
        setSubscription(data.subscription);
      } else {
        setSubscription(null);
      }
      localStorage.setItem('omnivia_user', JSON.stringify(userData));
    } catch (err: any) {
      const message = err instanceof ApiError ? err.message : (err.message || 'Errore durante il login. Verifica le credenziali e che il server sia attivo.');
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (data: any) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.auth.register(data);
      // L'account creato resta in attesa di verifica email finché non viene confermato il token
      removeToken();
      localStorage.removeItem('omnivia_user');
      setUser(null);
      setCompany(null);
      setSubscription(null);
      return {
        requiresEmailVerification: Boolean(res.requiresEmailVerification ?? true),
        email: res.email || data.email,
        emailSent: Boolean(res.emailSent),
        emailError: res.emailError,
      };
    } catch (err: any) {
      const message = err instanceof ApiError ? err.message : 'Errore durante la registrazione.';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await api.auth.logout();
    } catch {
      // Even if API call fails, clear local state
    }
    removeToken();
    localStorage.removeItem('omnivia_user');
    setUser(null);
    setCompany(null);
    setSubscription(null);
  };

  const clearError = () => setError(null);

  const refreshProfile = async () => {
    await loadProfile();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        company,
        subscription,
        isAuthenticated: !!user,
        isLoading,
        error,
        login,
        register,
        logout,
        clearError,
        refreshProfile,
        isSuperAdmin,
        isAccessBlocked,
        accessBlockedReason,
        connectionError,
        retryConnection: loadProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve essere utilizzato all\'interno di un AuthProvider');
  return ctx;
};
