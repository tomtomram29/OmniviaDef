import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import {
  Sparkles,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
} from 'lucide-react';

interface ActivateAccountProps {
  token: string;
  onComplete: () => void;
}

interface ActivationInfo {
  email: string;
  firstName: string;
  lastName: string;
  companyName: string;
  expiresAt: string;
}

export const ActivateAccount: React.FC<ActivateAccountProps> = ({ token, onComplete }) => {
  const [info, setInfo] = useState<ActivationInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [infoError, setInfoError] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activated, setActivated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadActivationInfo = async () => {
      setLoadingInfo(true);
      setInfoError(null);
      try {
        const data = await api.auth.getActivationInfo(token);
        if (!cancelled) {
          setInfo(data);
        }
      } catch (err: any) {
        if (!cancelled) {
          setInfoError(err?.message || 'Link di attivazione non valido o scaduto.');
        }
      } finally {
        if (!cancelled) {
          setLoadingInfo(false);
        }
      }
    };

    loadActivationInfo();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (password.length < 8) {
      setSubmitError('La password deve avere almeno 8 caratteri.');
      return;
    }

    if (password !== confirmPassword) {
      setSubmitError('Le password non coincidono.');
      return;
    }

    setSubmitting(true);
    try {
      await api.auth.activateAccount(token, password);
      setActivated(true);
    } catch (err: any) {
      setSubmitError(err?.message || 'Errore durante l\'attivazione dell\'account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        position: 'relative',
      }}
    >
      <div
        className="card"
        style={{
          maxWidth: '460px',
          width: '100%',
          padding: '36px',
          boxShadow: 'var(--shadow-lg), 0 0 40px rgba(99, 102, 241, 0.15)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
        }}
      >
        {/* Brand Header */}
        <div style={{ textAlign: 'center', marginBottom: '26px' }}>
          <div
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #6366f1 0%, #06b6d4 100%)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 24px rgba(99, 102, 241, 0.4)',
              marginBottom: '16px',
            }}
          >
            <Sparkles size={28} color="#ffffff" />
          </div>
          <h1 style={{ fontSize: '1.65rem', marginBottom: '6px' }}>Attivazione Account OMNIVIA</h1>
          <p style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
            Imposta la tua password personale per accedere alla piattaforma
          </p>
        </div>

        {loadingInfo ? (
          <div style={{ textAlign: 'center', padding: '28px 0' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                border: '3px solid rgba(255,255,255,0.1)',
                borderTopColor: '#6366f1',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite',
                margin: '0 auto 14px',
              }}
            />
            <p style={{ fontSize: '0.875rem', color: '#94a3b8' }}>
              Verifica del link di attivazione in corso...
            </p>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        ) : infoError ? (
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                background: 'rgba(239, 68, 68, 0.14)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '16px',
              }}
            >
              <AlertTriangle size={28} color="#ef4444" />
            </div>
            <h3 style={{ fontSize: '1.15rem', marginBottom: '8px', color: '#ffffff' }}>
              Link non valido o scaduto
            </h3>
            <p style={{ fontSize: '0.875rem', color: '#94a3b8', marginBottom: '24px', lineHeight: '1.5' }}>
              {infoError}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onComplete}
              style={{ width: '100%' }}
            >
              Torna al Login
            </button>
          </div>
        ) : activated ? (
          <div style={{ textAlign: 'center', padding: '16px 0' }}>
            <CheckCircle2 size={52} color="#10b981" style={{ margin: '0 auto 16px' }} />
            <h3 style={{ fontSize: '1.25rem', marginBottom: '8px', color: '#ffffff' }}>
              Account Attivato!
            </h3>
            <p style={{ fontSize: '0.875rem', color: '#94a3b8', marginBottom: '24px', lineHeight: '1.6' }}>
              Il tuo account per <strong>{info?.companyName || 'la tua azienda'}</strong> ({info?.email}) è ora attivo.
              Puoi accedere immediatamente con la tua email e la password appena impostata.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onComplete}
              style={{ width: '100%', padding: '12px' }}
            >
              <span>Vai al Login</span>
              <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          <>
            {info && (
              <div
                style={{
                  backgroundColor: 'rgba(99, 102, 241, 0.08)',
                  border: '1px solid rgba(99, 102, 241, 0.25)',
                  borderRadius: 'var(--radius-md)',
                  padding: '14px 16px',
                  marginBottom: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#ffffff' }}>
                  Benvenuto, {info.firstName} {info.lastName}
                </div>
                {info.companyName && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: '#cbd5e1' }}>
                    <Building2 size={14} color="#818cf8" />
                    <span>{info.companyName}</span>
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: '#94a3b8' }}>
                  <Mail size={14} color="#818cf8" />
                  <span>{info.email}</span>
                </div>
              </div>
            )}

            {submitError && (
              <div
                style={{
                  padding: '10px 14px',
                  backgroundColor: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: 'var(--radius-md)',
                  color: '#f87171',
                  fontSize: '0.85rem',
                  marginBottom: '18px',
                }}
              >
                {submitError}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Nuova Password</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="form-control"
                    style={{ paddingLeft: '38px', paddingRight: '38px' }}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Minimo 8 caratteri"
                  />
                  <Lock size={16} color="#64748b" style={{ position: 'absolute', left: '12px', top: '13px' }} />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '10px',
                      background: 'none',
                      border: 'none',
                      color: '#64748b',
                      cursor: 'pointer',
                      padding: '2px',
                    }}
                    aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Conferma Password</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="form-control"
                    style={{ paddingLeft: '38px' }}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Ripeti la password"
                  />
                  <Lock size={16} color="#64748b" style={{ position: 'absolute', left: '12px', top: '13px' }} />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', marginTop: '12px', padding: '12px' }}
                disabled={submitting}
              >
                {submitting ? 'Attivazione in corso...' : 'Attiva Account'}
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={onComplete}
                style={{ width: '100%', marginTop: '10px' }}
                disabled={submitting}
              >
                Torna al Login
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
