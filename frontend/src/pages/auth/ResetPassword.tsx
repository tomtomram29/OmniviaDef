import React, { useState } from 'react';
import { api } from '../../services/api';
import { Sparkles, Lock, CheckCircle2, ArrowRight, Eye, EyeOff } from 'lucide-react';

interface ResetPasswordProps {
  token: string;
  onComplete: () => void;
}

export const ResetPassword: React.FC<ResetPasswordProps> = ({ token, onComplete }) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError('La nuova password deve avere almeno 8 caratteri.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Le password non coincidono.');
      return;
    }

    setSubmitting(true);
    try {
      await api.auth.resetPassword(token, newPassword);
      setDone(true);
    } catch (err: any) {
      setError(err?.message || 'Token di recupero non valido o scaduto.');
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
      }}
    >
      <div
        className="card"
        style={{
          maxWidth: '440px',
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
          <h1 style={{ fontSize: '1.65rem', marginBottom: '6px' }}>Imposta Nuova Password</h1>
          <p style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
            Scegli una nuova password sicura per il tuo account OMNIVIA
          </p>
        </div>

        {done ? (
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            <CheckCircle2 size={52} color="#10b981" style={{ margin: '0 auto 16px' }} />
            <h3 style={{ fontSize: '1.2rem', marginBottom: '8px', color: '#ffffff' }}>
              Password aggiornata!
            </h3>
            <p style={{ fontSize: '0.875rem', color: '#94a3b8', marginBottom: '24px', lineHeight: '1.6' }}>
              La tua password è stata reimpostata con successo. Ora puoi accedere con le nuove credenziali.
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
          <form onSubmit={handleSubmit}>
            {error && (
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
                {error}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Nuova Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="form-control"
                  style={{ paddingLeft: '38px', paddingRight: '38px' }}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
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
              <label className="form-label">Conferma Nuova Password</label>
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
              {submitting ? 'Salvataggio...' : 'Reimposta Password'}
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
        )}
      </div>
    </div>
  );
};
