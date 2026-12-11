import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Sparkles, Building2, Mail, Lock, User as UserIcon, ArrowRight, Check, ShieldCheck, AlertTriangle, RefreshCw } from 'lucide-react';

interface RegisterProps {
  onSwitchToLogin: () => void;
}

export const Register: React.FC<RegisterProps> = ({ onSwitchToLogin }) => {
  const { register, isLoading } = useAuth();
  const [companyName, setCompanyName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingVerification, setPendingVerification] = useState<{
    email: string;
    emailSent: boolean;
    emailError?: string;
  } | null>(null);
  const [resending, setResending] = useState(false);
  const [resendInfo, setResendInfo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await register({ companyName, firstName, lastName, email, password });
      setPendingVerification({
        email: res.email,
        emailSent: res.emailSent,
        emailError: res.emailError,
      });
      if (res.emailSent) {
        setCooldown(60);
      }
    } catch (err: any) {
      setError(err.message || 'Errore durante la registrazione.');
    }
  };

  const handleResendEmail = async () => {
    if (!pendingVerification || cooldown > 0) return;
    setResending(true);
    setResendInfo(null);
    try {
      const res = await api.auth.resendVerification(pendingVerification.email);
      setResendInfo(
        res?.message ||
          'Se l\'indirizzo email è registrato e non ancora verificato, riceverai a breve una nuova email di conferma.'
      );
      setCooldown(60);
    } catch (err: any) {
      setResendInfo(err?.message || 'Impossibile inviare nuovamente l\'email in questo momento.');
    } finally {
      setResending(false);
    }
  };

  if (pendingVerification) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
        }}
      >
        <div
          className="card"
          style={{
            maxWidth: '500px',
            width: '100%',
            padding: '36px',
            textAlign: 'center',
            boxShadow: 'var(--shadow-lg), 0 0 40px rgba(99, 102, 241, 0.15)',
          }}
        >
          <div
            style={{
              width: '58px',
              height: '58px',
              borderRadius: '16px',
              background: pendingVerification.emailSent
                ? 'rgba(16, 185, 129, 0.15)'
                : 'rgba(245, 158, 11, 0.15)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '18px',
            }}
          >
            {pendingVerification.emailSent ? (
              <Mail size={28} color="#10b981" />
            ) : (
              <AlertTriangle size={28} color="#f59e0b" />
            )}
          </div>

          <h1 style={{ fontSize: '1.5rem', marginBottom: '10px', color: '#ffffff' }}>
            Conferma il tuo indirizzo email
          </h1>

          {pendingVerification.emailSent ? (
            <p style={{ fontSize: '0.9rem', color: '#cbd5e1', lineHeight: '1.6', marginBottom: '20px' }}>
              Abbiamo inviato un&apos;email di conferma a <strong>{pendingVerification.email}</strong>.
              Apri il messaggio e clicca sul pulsante <strong>CONFERMA IL MIO INDIRIZZO EMAIL</strong> per attivare il tuo account.
            </p>
          ) : (
            <div
              style={{
                padding: '12px 14px',
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                borderRadius: 'var(--radius-md)',
                color: '#fbbf24',
                fontSize: '0.85rem',
                lineHeight: '1.5',
                marginBottom: '20px',
                textAlign: 'left',
              }}
            >
              L&apos;account per <strong>{pendingVerification.email}</strong> è stato creato in stato <strong>in attesa di verifica</strong>, ma non è stato possibile inviare l&apos;email automaticamente.
              {pendingVerification.emailError && (
                <div style={{ marginTop: '6px', opacity: 0.9 }}>Dettaglio: {pendingVerification.emailError}</div>
              )}
            </div>
          )}

          {resendInfo && (
            <div
              style={{
                padding: '10px 14px',
                backgroundColor: 'rgba(99, 102, 241, 0.12)',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                borderRadius: 'var(--radius-md)',
                color: '#a5b4fc',
                fontSize: '0.84rem',
                marginBottom: '16px',
              }}
            >
              {resendInfo}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleResendEmail}
              disabled={resending || cooldown > 0}
              style={{ width: '100%' }}
            >
              <RefreshCw size={15} />
              {resending
                ? 'Invio in corso...'
                : cooldown > 0
                ? `Reinvia email di verifica (${cooldown}s)`
                : 'Reinvia email di verifica'}
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={onSwitchToLogin}
              style={{ width: '100%' }}
            >
              Torna al Login
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        style={{
          maxWidth: '900px',
          width: '100%',
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '24px',
          alignItems: 'stretch',
        }}
      >
        {/* Left Side: Commercial Plans Summary */}
        <div
          className="card"
          style={{
            padding: '32px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.7) 0%, rgba(15, 23, 42, 0.9) 100%)',
            border: '1px solid rgba(99, 102, 241, 0.3)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #6366f1 0%, #06b6d4 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Sparkles size={20} color="#ffffff" />
              </div>
              <div>
                <h2 style={{ fontSize: '1.25rem', margin: 0, color: '#ffffff' }}>Piani Commerciali OMNIVIA</h2>
                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Valuta EUR • Fatturazione trasparente</span>
              </div>
            </div>

            <p style={{ fontSize: '0.825rem', color: '#cbd5e1', lineHeight: '1.5', marginBottom: '20px' }}>
              Attiva la tua azienda oggi con <strong>14 giorni di prova gratuita</strong> sul piano Starter. Nessun vincolo, potrai effettuare l&apos;upgrade in qualsiasi momento.
            </p>

            {/* The 3 Official Plans */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* Plan 1 */}
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'rgba(99, 102, 241, 0.12)',
                  border: '1px solid rgba(99, 102, 241, 0.3)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 700, color: '#ffffff', fontSize: '0.9rem' }}>Piano 1: Starter</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#818cf8' }}>
                    99,90 € <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#94a3b8' }}>/ mese</span>
                  </div>
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>
                  Fino a 3 utenti, 100 clienti, preventivi, fatture, attività e calendario.
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.7rem', color: '#34d399', marginTop: '6px', fontWeight: 600 }}>
                  <Check size={12} /> Incluso nei 14 giorni di prova gratuita iniziale
                </div>
              </div>

              {/* Plan 2 */}
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 700, color: '#ffffff', fontSize: '0.9rem' }}>Piano 2: Professional</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#f8fafc' }}>
                    149,90 € <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#94a3b8' }}>/ mese</span>
                  </div>
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>
                  Fino a 10 utenti, 500 clienti, report avanzati, statistiche e audit log completo.
                </div>
              </div>

              {/* Plan 3 */}
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 700, color: '#ffffff', fontSize: '0.9rem' }}>Piano 3: Enterprise</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#f8fafc' }}>
                    199,90 € <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#94a3b8' }}>/ mese</span>
                  </div>
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>
                  Utenti e clienti illimitati, accesso API, supporto prioritario dedicato.
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: '20px',
              padding: '12px',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'rgba(15, 23, 42, 0.6)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <ShieldCheck size={20} color="#10b981" style={{ flexShrink: 0 }} />
            <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
              La registrazione crea il tuo account come <strong>Admin Aziendale</strong> e associa l&apos;ambiente isolato della tua azienda.
            </div>
          </div>
        </div>

        {/* Right Side: Registration Form */}
        <div
          className="card"
          style={{
            padding: '32px',
            boxShadow: 'var(--shadow-lg), 0 0 40px rgba(99, 102, 241, 0.15)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <div style={{ marginBottom: '20px' }}>
            <h1 style={{ fontSize: '1.5rem', marginBottom: '6px' }}>Crea Account Aziendale</h1>
            <p style={{ fontSize: '0.825rem', color: '#94a3b8' }}>
              Compila i dati per attivare la prova gratuita della tua azienda
            </p>
          </div>

          {error && (
            <div
              style={{
                padding: '10px 14px',
                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: 'var(--radius-md)',
                color: '#f87171',
                fontSize: '0.85rem',
                marginBottom: '16px',
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Nome Azienda / Ragione Sociale</label>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  className="form-control"
                  style={{ paddingLeft: '38px' }}
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  required
                  placeholder="Es. Apex Software S.r.l."
                />
                <Building2 size={16} color="#64748b" style={{ position: 'absolute', left: '12px', top: '13px' }} />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label">Nome</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    className="form-control"
                    style={{ paddingLeft: '38px' }}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                    placeholder="Mario"
                  />
                  <UserIcon size={16} color="#64748b" style={{ position: 'absolute', left: '12px', top: '13px' }} />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Cognome</label>
                <input
                  type="text"
                  className="form-control"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                  placeholder="Rossi"
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Email Aziendale (Admin)</label>
              <div style={{ position: 'relative' }}>
                <input
                  type="email"
                  className="form-control"
                  style={{ paddingLeft: '38px' }}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="mario@azienda.it"
                />
                <Mail size={16} color="#64748b" style={{ position: 'absolute', left: '12px', top: '13px' }} />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  type="password"
                  className="form-control"
                  style={{ paddingLeft: '38px' }}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="Almeno 8 caratteri"
                />
                <Lock size={16} color="#64748b" style={{ position: 'absolute', left: '12px', top: '13px' }} />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: '12px', padding: '12px' }}
              disabled={isLoading}
            >
              {isLoading ? 'Creazione in corso...' : 'Inizia Prova Gratuita (14 giorni)'}
              <ArrowRight size={16} />
            </button>
          </form>

          <div style={{ marginTop: '20px', textAlign: 'center', fontSize: '0.85rem', color: '#94a3b8' }}>
            Hai già un account?{' '}
            <button
              onClick={onSwitchToLogin}
              style={{ background: 'none', border: 'none', color: '#6366f1', fontWeight: 600, cursor: 'pointer' }}
            >
              Accedi qui
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
