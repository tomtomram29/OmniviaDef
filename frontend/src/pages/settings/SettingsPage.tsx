import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import {
  Building2, Users, FileText, Lock, Check,
  Mail, Phone, Save, Plus, X, AlertTriangle, ShieldCheck
} from 'lucide-react';

interface CompanyUserItem {
  id: string;
  companyId: string;
  userId: string;
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE';
  isActive: boolean;
  joinedAt: string;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    isActive: boolean;
    emailVerified?: boolean;
    lastLoginAt?: string | null;
    createdAt: string;
  };
}

export const SettingsPage: React.FC = () => {
  const { company, user, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'company' | 'billing' | 'team' | 'security'>('company');

  // Company Form State
  const [companyData, setCompanyData] = useState({
    name: company?.name || '',
    vatNumber: company?.vatNumber || '',
    fiscalCode: company?.fiscalCode || '',
    email: company?.email || '',
    phone: company?.phone || '',
    website: company?.website || '',
    address: company?.address || '',
    city: company?.city || '',
    province: company?.province || '',
    postalCode: company?.postalCode || '',
    invoicePrefix: company?.invoicePrefix || 'FT',
    invoiceNextNumber: company?.invoiceNextNumber || 1,
    quotePrefix: company?.quotePrefix || 'PV',
    quoteNextNumber: company?.quoteNextNumber || 1,
    defaultVatRate: company?.defaultVatRate || 22,
  });

  const [savingCompany, setSavingCompany] = useState(false);
  const [companySuccess, setCompanySuccess] = useState<string | null>(null);
  const [companyError, setCompanyError] = useState<string | null>(null);

  // Team State
  const [teamMembers, setTeamMembers] = useState<CompanyUserItem[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [teamError, setTeamError] = useState<string | null>(null);
  const [teamSuccess, setTeamSuccess] = useState<string | null>(null);

  // Invite Modal State
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    role: 'STAFF',
  });
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  // Password Form State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab === 'team') {
      loadTeam();
    }
  }, [activeTab]);

  const loadTeam = async () => {
    setLoadingTeam(true);
    setTeamError(null);
    try {
      const data = await api.users.getAll();
      setTeamMembers(Array.isArray(data) ? (data as unknown as CompanyUserItem[]) : []);
    } catch (err: any) {
      setTeamError(err.message || 'Errore nel caricamento dei collaboratori.');
    } finally {
      setLoadingTeam(false);
    }
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCompany(true);
    setCompanySuccess(null);
    setCompanyError(null);
    try {
      await api.company.updateMine(companyData);
      setCompanySuccess('Impostazioni aziendali salvate con successo.');
      await refreshProfile();
      setTimeout(() => setCompanySuccess(null), 3000);
    } catch (err: any) {
      setCompanyError(err.message || 'Errore durante il salvataggio dei dati aziendali.');
    } finally {
      setSavingCompany(false);
    }
  };

  const handleInviteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    setInviteError(null);
    try {
      const res = await api.users.create({
        firstName: inviteForm.firstName,
        lastName: inviteForm.lastName,
        email: inviteForm.email,
        password: inviteForm.password,
        role: inviteForm.role,
      });
      setShowInviteModal(false);
      const createdName = inviteForm.firstName;
      setInviteForm({ firstName: '', lastName: '', email: '', password: '', role: 'STAFF' });
      if (res && res.emailSent === false) {
        setTeamSuccess(`Collaboratore ${createdName} creato in attesa di verifica email (invio SMTP non riuscito: usa "Reinvia verifica").`);
      } else {
        setTeamSuccess(`Collaboratore ${createdName} aggiunto! Email di verifica inviata al suo indirizzo.`);
      }
      await loadTeam();
      setTimeout(() => setTeamSuccess(null), 5000);
    } catch (err: any) {
      setInviteError(err.message || 'Errore durante la creazione del collaboratore.');
    } finally {
      setInviting(false);
    }
  };

  const handleResendUserVerification = async (targetUserId: string) => {
    setTeamError(null);
    setTeamSuccess(null);
    try {
      const res = await api.users.resendVerification(targetUserId);
      if (res.emailSent) {
        setTeamSuccess(`Email di verifica reinviata a ${res.email}.`);
      } else {
        setTeamError(res.emailError || 'Impossibile inviare l\'email di verifica (verifica SMTP nel backend).');
      }
    } catch (err: any) {
      setTeamError(err.message || 'Errore durante il reinvio dell\'email di verifica.');
    }
  };

  const handleChangeRole = async (targetUserId: string, newRole: string) => {
    setTeamError(null);
    try {
      await api.users.updateRole(targetUserId, newRole);
      setTeamSuccess('Ruolo collaboratore aggiornato con successo.');
      await loadTeam();
      setTimeout(() => setTeamSuccess(null), 3000);
    } catch (err: any) {
      setTeamError(err.message || 'Errore durante l\'aggiornamento del ruolo.');
    }
  };

  const handleToggleActive = async (targetUserId: string) => {
    setTeamError(null);
    try {
      await api.users.toggleActive(targetUserId);
      await loadTeam();
    } catch (err: any) {
      setTeamError(err.message || 'Errore durante la modifica dello stato utente.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordSuccess(null);
    setPasswordError(null);

    if (newPassword.length < 8) {
      setPasswordError('La nuova password deve contenere almeno 8 caratteri.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('Le due password non corrispondono.');
      return;
    }

    setSavingPassword(true);
    try {
      await api.auth.changePassword(currentPassword, newPassword);
      setPasswordSuccess('Password modificata con successo.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordSuccess(null), 3500);
    } catch (err: any) {
      setPasswordError(err.message || 'Errore durante la modifica della password. Verifica la password attuale.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '1000px' }}>
      {/* Top Header */}
      <div>
        <h1 style={{ fontSize: '1.6rem', marginBottom: '4px' }}>Impostazioni Piattaforma</h1>
        <p style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
          Configura i parametri fiscali, le anagrafiche aziendali e i collaboratori autorizzati
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '12px' }}>
        <button
          className={`btn ${activeTab === 'company' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('company')}
        >
          <Building2 size={16} /> Dati Azienda
        </button>
        <button
          className={`btn ${activeTab === 'billing' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('billing')}
        >
          <FileText size={16} /> Numerazione & Fiscale
        </button>
        <button
          className={`btn ${activeTab === 'team' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('team')}
        >
          <Users size={16} /> Collaboratori ({teamMembers.length})
        </button>
        <button
          className={`btn ${activeTab === 'security' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('security')}
        >
          <Lock size={16} /> Sicurezza & Password
        </button>
      </div>

      {/* Alerts */}
      {companySuccess && (
        <div style={{ padding: '12px 16px', backgroundColor: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: 'var(--radius-md)', color: '#34d399', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem' }}>
          <Check size={16} /> {companySuccess}
        </div>
      )}
      {companyError && (
        <div style={{ padding: '12px 16px', backgroundColor: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 'var(--radius-md)', color: '#f87171', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem' }}>
          <AlertTriangle size={16} /> {companyError}
        </div>
      )}

      {/* Tab 1: Dati Azienda */}
      {activeTab === 'company' && (
        <form onSubmit={handleSaveCompany} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <h3 style={{ fontSize: '1.15rem', marginBottom: '8px' }}>Informazioni Generali Azienda</h3>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Ragione Sociale</label>
              <input
                type="text"
                className="form-control"
                value={companyData.name}
                onChange={(e) => setCompanyData({ ...companyData, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Partita IVA</label>
              <input
                type="text"
                className="form-control"
                value={companyData.vatNumber}
                onChange={(e) => setCompanyData({ ...companyData, vatNumber: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Codice Fiscale</label>
              <input
                type="text"
                className="form-control"
                value={companyData.fiscalCode}
                onChange={(e) => setCompanyData({ ...companyData, fiscalCode: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Email Ufficiale</label>
              <input
                type="email"
                className="form-control"
                value={companyData.email}
                onChange={(e) => setCompanyData({ ...companyData, email: e.target.value })}
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Telefono</label>
              <input
                type="text"
                className="form-control"
                value={companyData.phone}
                onChange={(e) => setCompanyData({ ...companyData, phone: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Sito Web</label>
              <input
                type="url"
                className="form-control"
                value={companyData.website}
                onChange={(e) => setCompanyData({ ...companyData, website: e.target.value })}
                placeholder="https://..."
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '14px' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Indirizzo Sede Legale</label>
              <input
                type="text"
                className="form-control"
                value={companyData.address}
                onChange={(e) => setCompanyData({ ...companyData, address: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Città</label>
              <input
                type="text"
                className="form-control"
                value={companyData.city}
                onChange={(e) => setCompanyData({ ...companyData, city: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Provincia</label>
              <input
                type="text"
                className="form-control"
                value={companyData.province}
                onChange={(e) => setCompanyData({ ...companyData, province: e.target.value })}
                maxLength={2}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ alignSelf: 'flex-start', marginTop: '10px' }}
            disabled={savingCompany}
          >
            <Save size={16} /> {savingCompany ? 'Salvataggio...' : 'Salva Dati Azienda'}
          </button>
        </form>
      )}

      {/* Tab 2: Numerazione & Fiscale */}
      {activeTab === 'billing' && (
        <form onSubmit={handleSaveCompany} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <h3 style={{ fontSize: '1.15rem', marginBottom: '4px' }}>Regole Numerazione Documenti</h3>
          <p style={{ fontSize: '0.825rem', color: '#94a3b8', margin: 0 }}>
            Configura i prefissi e i contatori progressivi utilizzati per la generazione automatica dei documenti.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginTop: '10px' }}>
            <div style={{ padding: '16px', backgroundColor: 'rgba(255, 255, 255, 0.02)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
              <h4 style={{ fontSize: '0.95rem', marginBottom: '12px', color: '#ffffff' }}>Sezionale Fatture</h4>
              <div className="form-group">
                <label className="form-label">Prefisso Fattura</label>
                <input
                  type="text"
                  className="form-control"
                  value={companyData.invoicePrefix}
                  onChange={(e) => setCompanyData({ ...companyData, invoicePrefix: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Prossimo Numero Progressivo</label>
                <input
                  type="number"
                  className="form-control"
                  value={companyData.invoiceNextNumber}
                  onChange={(e) => setCompanyData({ ...companyData, invoiceNextNumber: parseInt(e.target.value) || 1 })}
                />
              </div>
            </div>

            <div style={{ padding: '16px', backgroundColor: 'rgba(255, 255, 255, 0.02)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
              <h4 style={{ fontSize: '0.95rem', marginBottom: '12px', color: '#ffffff' }}>Sezionale Preventivi</h4>
              <div className="form-group">
                <label className="form-label">Prefisso Preventivo</label>
                <input
                  type="text"
                  className="form-control"
                  value={companyData.quotePrefix}
                  onChange={(e) => setCompanyData({ ...companyData, quotePrefix: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Prossimo Numero Progressivo</label>
                <input
                  type="number"
                  className="form-control"
                  value={companyData.quoteNextNumber}
                  onChange={(e) => setCompanyData({ ...companyData, quoteNextNumber: parseInt(e.target.value) || 1 })}
                />
              </div>
            </div>
          </div>

          <div className="form-group" style={{ width: '260px' }}>
            <label className="form-label">Aliquota IVA Predefinita (%)</label>
            <select
              className="form-control"
              value={companyData.defaultVatRate}
              onChange={(e) => setCompanyData({ ...companyData, defaultVatRate: parseInt(e.target.value) })}
            >
              <option value={22}>22% (Ordinaria)</option>
              <option value={10}>10% (Ridotta)</option>
              <option value={4}>4% (Minima)</option>
              <option value={0}>0% (Esente)</option>
            </select>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ alignSelf: 'flex-start', marginTop: '10px' }}
            disabled={savingCompany}
          >
            <Save size={16} /> {savingCompany ? 'Salvataggio...' : 'Salva Parametri Fiscali'}
          </button>
        </form>
      )}

      {/* Tab 3: Collaboratori / Team */}
      {activeTab === 'team' && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ fontSize: '1.15rem', margin: 0 }}>Membri del Team Aziendale</h3>
              <p style={{ fontSize: '0.825rem', color: '#94a3b8', margin: '4px 0 0' }}>
                Gestisci gli accessi dei tuoi dipendenti e assegna i ruoli: Admin Aziendale, Manager o Staff
              </p>
            </div>

            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                setShowInviteModal(true);
                setInviteError(null);
              }}
            >
              <Plus size={15} /> Invita Collaboratore
            </button>
          </div>

          {teamSuccess && (
            <div style={{ padding: '10px 14px', backgroundColor: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: 'var(--radius-md)', color: '#34d399', fontSize: '0.85rem' }}>
              <Check size={14} style={{ display: 'inline', marginRight: '6px' }} /> {teamSuccess}
            </div>
          )}

          {teamError && (
            <div style={{ padding: '10px 14px', backgroundColor: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 'var(--radius-md)', color: '#f87171', fontSize: '0.85rem' }}>
              <AlertTriangle size={14} style={{ display: 'inline', marginRight: '6px' }} /> {teamError}
            </div>
          )}

          {loadingTeam ? (
            <div style={{ padding: '30px', textAlign: 'center', color: '#94a3b8' }}>
              Caricamento collaboratori in corso...
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Collaboratore</th>
                    <th>Email</th>
                    <th>Ruolo Aziendale</th>
                    <th>Stato</th>
                    <th>Azioni</th>
                  </tr>
                </thead>
                <tbody>
                  {teamMembers.map((m) => {
                    const isSelf = m.user?.id === user?.id;
                    const roleLabel = m.role === 'ADMIN' ? 'Admin Aziendale' : m.role === 'MANAGER' ? 'Manager' : 'Staff';
                    const normalizedRole = m.role === 'EMPLOYEE' ? 'STAFF' : m.role;

                    return (
                      <tr key={m.id}>
                        <td style={{ fontWeight: 600, color: '#f8fafc' }}>
                          {m.user ? `${m.user.firstName} ${m.user.lastName}` : 'Utente'}
                          {isSelf && (
                            <span style={{ fontSize: '0.7rem', color: '#818cf8', marginLeft: '6px' }}>
                              (Tu)
                            </span>
                          )}
                        </td>
                        <td style={{ fontSize: '0.85rem' }}>{m.user?.email}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span
                              className={`badge ${
                                m.role === 'ADMIN'
                                  ? 'badge-primary'
                                  : m.role === 'MANAGER'
                                  ? 'badge-warning'
                                  : 'badge-neutral'
                              }`}
                            >
                              {roleLabel}
                            </span>

                            {!isSelf && (
                              <select
                                className="form-control"
                                style={{ padding: '3px 8px', fontSize: '0.75rem', width: 'auto', height: 'auto' }}
                                value={normalizedRole}
                                onChange={(e) => handleChangeRole(m.user.id, e.target.value)}
                              >
                                <option value="STAFF">Staff</option>
                                <option value="MANAGER">Manager</option>
                                <option value="ADMIN">Admin</option>
                              </select>
                            )}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                            <span className={`badge ${m.isActive ? 'badge-success' : 'badge-danger'}`}>
                              {m.isActive ? 'ATTIVO' : 'DISATTIVATO'}
                            </span>
                            {m.user?.emailVerified === false && (
                              <span className="badge badge-warning" style={{ fontSize: '0.68rem' }}>
                                EMAIL NON VERIFICATA
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          {!isSelf && (
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                className={`btn btn-sm ${m.isActive ? 'btn-secondary' : 'btn-success'}`}
                                style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                                onClick={() => handleToggleActive(m.user.id)}
                              >
                                {m.isActive ? 'Disattiva' : 'Attiva'}
                              </button>
                              {m.user?.emailVerified === false && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-secondary"
                                  style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                                  onClick={() => handleResendUserVerification(m.user.id)}
                                >
                                  <Mail size={12} /> Reinvia verifica
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Modal Invita Collaboratore */}
          {showInviteModal && (
            <div
              style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(0, 0, 0, 0.75)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 100,
                padding: '20px',
              }}
            >
              <div
                className="card"
                style={{
                  maxWidth: '480px',
                  width: '100%',
                  padding: '28px',
                  boxShadow: 'var(--shadow-lg), 0 0 40px rgba(99, 102, 241, 0.2)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ fontSize: '1.25rem', margin: 0 }}>Invita Nuovo Collaboratore</h3>
                  <button
                    className="btn-icon"
                    onClick={() => setShowInviteModal(false)}
                    style={{ padding: '4px' }}
                  >
                    <X size={18} />
                  </button>
                </div>

                <p style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: '18px' }}>
                  Aggiungi un dipendente o responsabile alla tua azienda. I limiti massimi di utenti sono regolati dal piano sottoscritto.
                </p>

                {inviteError && (
                  <div
                    style={{
                      padding: '10px 14px',
                      backgroundColor: 'rgba(239, 68, 68, 0.15)',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      borderRadius: 'var(--radius-md)',
                      color: '#f87171',
                      fontSize: '0.825rem',
                      marginBottom: '16px',
                    }}
                  >
                    {inviteError}
                  </div>
                )}

                <form onSubmit={handleInviteUser} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label">Nome</label>
                      <input
                        type="text"
                        className="form-control"
                        required
                        value={inviteForm.firstName}
                        onChange={(e) => setInviteForm({ ...inviteForm, firstName: e.target.value })}
                        placeholder="Nome"
                      />
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label">Cognome</label>
                      <input
                        type="text"
                        className="form-control"
                        required
                        value={inviteForm.lastName}
                        onChange={(e) => setInviteForm({ ...inviteForm, lastName: e.target.value })}
                        placeholder="Cognome"
                      />
                    </div>
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Email</label>
                    <input
                      type="email"
                      className="form-control"
                      required
                      value={inviteForm.email}
                      onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                      placeholder="dipendente@azienda.it"
                    />
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Password Iniziale</label>
                    <input
                      type="password"
                      className="form-control"
                      required
                      value={inviteForm.password}
                      onChange={(e) => setInviteForm({ ...inviteForm, password: e.target.value })}
                      placeholder="Almeno 8 caratteri"
                    />
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Ruolo Aziendale</label>
                    <select
                      className="form-control"
                      value={inviteForm.role}
                      onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value })}
                    >
                      <option value="STAFF">Staff — Dipendente (Attività, clienti, calendario)</option>
                      <option value="MANAGER">Manager — Responsabile operativo (Gestione operativa e commesse)</option>
                      <option value="ADMIN">Admin Aziendale — Amministratore (Pieno controllo azienda)</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setShowInviteModal(false)}
                      disabled={inviting}
                    >
                      Annulla
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={inviting}
                    >
                      {inviting ? 'Creazione...' : 'Crea Collaboratore'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Security */}
      {activeTab === 'security' && (
        <form onSubmit={handleChangePassword} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '480px' }}>
          <h3 style={{ fontSize: '1.15rem', margin: 0 }}>Modifica Password di Accesso</h3>
          <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: 0 }}>
            Aggiorna la password del tuo account personale. La nuova password deve avere almeno 8 caratteri.
          </p>

          {passwordSuccess && (
            <div style={{ padding: '10px 14px', backgroundColor: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: 'var(--radius-md)', color: '#34d399', fontSize: '0.85rem' }}>
              <Check size={14} style={{ display: 'inline', marginRight: '6px' }} /> {passwordSuccess}
            </div>
          )}

          {passwordError && (
            <div style={{ padding: '10px 14px', backgroundColor: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 'var(--radius-md)', color: '#f87171', fontSize: '0.85rem' }}>
              <AlertTriangle size={14} style={{ display: 'inline', marginRight: '6px' }} /> {passwordError}
            </div>
          )}

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Password Attuale</label>
            <input
              type="password"
              className="form-control"
              placeholder="••••••••••••"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Nuova Password</label>
            <input
              type="password"
              className="form-control"
              placeholder="Almeno 8 caratteri"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Conferma Nuova Password</label>
            <input
              type="password"
              className="form-control"
              placeholder="Ripeti password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ alignSelf: 'flex-start', marginTop: '8px' }}
            disabled={savingPassword}
          >
            {savingPassword ? 'Salvataggio...' : 'Aggiorna Password'}
          </button>
        </form>
      )}
    </div>
  );
};
