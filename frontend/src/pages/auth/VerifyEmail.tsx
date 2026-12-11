import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import {
  Sparkles,
  Mail,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';

interface VerifyEmailProps {
  token?: string | null;
  onComplete: () => void;
}

// Deduplica la verifica in React StrictMode per evitare che un token monouso venga consumato due volte
const verificationRequests = new Map<
  string,
  Promise<{ email: string; firstName: string; lastName: string }>
>();

const verifyTokenOnce = (token: string) => {
  const existing = verificationRequests.get(token);
  if (existing) return existing;
  const promise = api.auth.verifyEmail(token);
  verificationRequests.set(token, promise);
  return promise;
};

export const VerifyEmail: React.FC<VerifyEmailProps> = ({ token, onComplete }) => {
  const [verifying, setVerifying] = useState<boolean>(Boolean(token));
  const [verifiedData, setVerifiedData] = useState<{
    email: string;
    firstName: string;
    lastName: string;
  } | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (!token) {
      setVerifying(false);
      return;
    }

    let cancelled = false;
    setVerifying(true);
    setVerifyError(null);

    verifyTokenOnce(token)
      .then((res) => {
        if (!cancelled) {
          setVerifiedData(res);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setVerifyError(err?.message || 'Link di verifica non valido o scaduto.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setVerifying(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || cooldown > 0) return;
    setResending(true);
    setResendMessage(null);
    setResendError(null);
    try {
      const res = await api.auth.resendVerification(email.trim());
      setResendMessage(
        res?.message ||
          "Se l'indirizzo email è registrato e non ancora verificato, riceverai a breve una nuova email di conferma."
      );
      setCooldown(60);
    } catch (err: any) {
      setResendError(err?.message || 'Impossibile elaborare la richiesta in questo momento.');
    } finally {
      setResending(false);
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
          <h1 style={{ fontSize: '1.65rem', marginBottom: '6px' }}>Verifica Email OMNIVIA</h1>
          <p style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
            Conferma del tuo indirizzo email per accedere alla piattaforma
          </p>
        </div>

        {verifying ? (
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
              Verifica del collegamento in corso...
            </p>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        ) : verifiedData ? (
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            <CheckCircle2 size={54} color="#10b981" style={{ margin: '0 auto 16px' }} />
            <h3 style={{ fontSize: '1.25rem', marginBottom: '10px', color: '#ffffff' }}>
              Indirizzo email confermato!
            </h3>
            <p style={{ fontSize: '0.875rem', color: '#cbd5e1', marginBottom: '24px', lineHeight: '1.6' }}>
              Ciao <strong>{verifiedData.firstName}</strong>, il tuo indirizzo{' '}
              <strong>{verifiedData.email}</strong> è stato verificato con successo. Ora puoi accedere al tuo account OMNIVIA.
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {verifyError && (
              <div
                style={{
                  padding: '14px',
                  backgroundColor: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: 'var(--radius-md)',
                  color: '#f87171',
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                }}
              >
                <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontWeight: 700, marginBottom: '4px' }}>Verifica non completata</div>
                  <div>{verifyError}</div>
                </div>
              </div>
            )}

            <p style={{ fontSize: '0.85rem', color: '#cbd5e1', lineHeight: '1.5', margin: 0 }}>
              Inserisci il tuo indirizzo email per richiedere un nuovo collegamento di conferma monouso.
            </p>

            {resendMessage && (
              <div
                style={{
                  padding: '12px 14px',
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  borderRadius: 'var(--radius-md)',
                  color: '#34d399',
                  fontSize: '0.84rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                <span>{resendMessage}</span>
              </div>
            )}

            {resendError && (
              <div
                style={{
                  padding: '10px 14px',
                  backgroundColor: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: 'var(--radius-md)',
                  color: '#f87171',
                  fontSize: '0.84rem',
                }}
              >
                {resendError}
              </div>
            )}

            <form onSubmit={handleResend} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Indirizzo Email</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="email"
                    className="form-control"
                    style={{ paddingLeft: '38px' }}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    placeholder="nome@azienda.it"
                  />
                  <Mail size={16} color="#64748b" style={{ position: 'absolute', left: '12px', top: '13px' }} />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', padding: '12px' }}
                disabled={resending || cooldown > 0}
              >
                <RefreshCw size={15} />
                {resending
                  ? 'Invio in corso...'
                  : cooldown > 0
                  ? `Attendi ${cooldown}s per un nuovo invio`
                  : 'Invia nuova email di verifica'}
              </button>
            </form>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={onComplete}
              style={{ width: '100%' }}
            >
              Torna al Login
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
