import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { Company, Plan, AuditLog, CompanyStatus } from '../../types';
import {
  ShieldCheck, Building2, Users, DollarSign, Activity,
  CheckCircle2, AlertTriangle, Play, Pause, Plus, RefreshCw,
  XCircle, Edit, Save, Check, Mail, Copy
} from 'lucide-react';

export const SuperAdminDashboard: React.FC = () => {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'companies' | 'plans' | 'audit'>('companies');
  const [loading, setLoading] = useState(true);

  // Edit Plan Modal State
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [editPlanForm, setEditPlanForm] = useState<{
    name: string;
    description: string;
    priceMonthly: number | string;
    priceYearly: number | string;
    maxUsers: number | string;
    maxClients: number | string;
    maxDocuments: number | string;
  }>({
    name: '',
    description: '',
    priceMonthly: 0,
    priceYearly: 0,
    maxUsers: '',
    maxClients: '',
    maxDocuments: '',
  });
  const [savingPlan, setSavingPlan] = useState(false);
  const [planSuccessMsg, setPlanSuccessMsg] = useState<string | null>(null);
  const [planErrorMsg, setPlanErrorMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Change Company Plan Modal State
  const [changingPlanCompany, setChangingPlanCompany] = useState<Company | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [savingCompanyPlan, setSavingCompanyPlan] = useState(false);

  // Create Company + Admin Modal State
  const [showCreateCompanyModal, setShowCreateCompanyModal] = useState(false);
  const [creatingCompany, setCreatingCompany] = useState(false);
  const [createCompanyError, setCreateCompanyError] = useState<string | null>(null);
  const [activationNotice, setActivationNotice] = useState<{
    message: string;
    emailSent: boolean;
    activationUrl?: string;
    emailError?: string;
  } | null>(null);
  const [createCompanyForm, setCreateCompanyForm] = useState({
    companyName: '',
    companyEmail: '',
    vatNumber: '',
    fiscalCode: '',
    phone: '',
    adminFirstName: '',
    adminLastName: '',
    adminEmail: '',
    planId: '',
    subscriptionType: 'TRIAL' as 'TRIAL' | 'ACTIVE',
    trialDays: 14,
    endDate: '',
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setActionError(null);
    try {
      const [cRes, pRes, aRes, sRes] = await Promise.allSettled([
        api.superAdmin.getCompanies(),
        api.plans.getAll(),
        api.superAdmin.getAuditLogs(),
        api.superAdmin.getDashboardStats(),
      ]);

      if (cRes.status === 'fulfilled' && cRes.value) {
        setCompanies(Array.isArray(cRes.value) ? cRes.value : ((cRes.value as any).companies || []));
      } else if (cRes.status === 'rejected') {
        setActionError(cRes.reason?.message || 'Errore nel caricamento delle aziende.');
      }
      if (pRes.status === 'fulfilled' && pRes.value) {
        setPlans(Array.isArray(pRes.value) ? pRes.value : []);
      }
      if (aRes.status === 'fulfilled' && aRes.value) {
        setAuditLogs(Array.isArray(aRes.value) ? aRes.value : ((aRes.value as any).logs || []));
      }
      if (sRes.status === 'fulfilled' && sRes.value) {
        setStats(sRes.value);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSuspend = async (companyId: string) => {
    setActionError(null);
    try {
      await api.superAdmin.suspendCompany(companyId, 'Sospensione amministrativa');
      setCompanies((prev) =>
        prev.map((c) => (c.id === companyId ? { ...c, status: 'SUSPENDED' as CompanyStatus } : c))
      );
    } catch (e: any) {
      setActionError(e?.message || 'Errore durante la sospensione dell\'azienda.');
    }
  };

  const handleReactivate = async (companyId: string) => {
    setActionError(null);
    try {
      await api.superAdmin.reactivateCompany(companyId);
      setCompanies((prev) =>
        prev.map((c) => (c.id === companyId ? { ...c, status: 'ACTIVE' as CompanyStatus } : c))
      );
    } catch (e: any) {
      setActionError(e?.message || 'Errore durante la riattivazione dell\'azienda.');
    }
  };

  const handleExtendTrial = async (companyId: string, days = 14) => {
    setActionError(null);
    try {
      await api.superAdmin.extendTrial(companyId, days);
      setCompanies((prev) =>
        prev.map((c) => (c.id === companyId ? { ...c, status: 'TRIAL' as CompanyStatus } : c))
      );
      loadData();
    } catch (e: any) {
      setActionError(e?.message || 'Errore durante l\'estensione del trial.');
    }
  };

  const handleTerminateTrial = async (companyId: string) => {
    setActionError(null);
    try {
      await api.superAdmin.terminateTrial(companyId);
      setCompanies((prev) =>
        prev.map((c) => (c.id === companyId ? { ...c, status: 'EXPIRED' as CompanyStatus } : c))
      );
      loadData();
    } catch (e: any) {
      setActionError(e?.message || 'Errore durante la chiusura del trial.');
    }
  };

  const handleOpenEditPlan = (plan: Plan) => {
    setEditingPlan(plan);
    setEditPlanForm({
      name: plan.name,
      description: plan.description || '',
      priceMonthly: plan.priceMonthly,
      priceYearly: plan.priceYearly ?? '',
      maxUsers: plan.maxUsers ?? '',
      maxClients: plan.maxClients ?? '',
      maxDocuments: plan.maxDocuments ?? '',
    });
    setPlanSuccessMsg(null);
    setPlanErrorMsg(null);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    setSavingPlan(true);
    setPlanErrorMsg(null);
    setPlanSuccessMsg(null);
    try {
      const dataToSave = {
        name: editPlanForm.name,
        description: editPlanForm.description,
        priceMonthly: parseFloat(String(editPlanForm.priceMonthly)),
        priceYearly: editPlanForm.priceYearly !== '' ? parseFloat(String(editPlanForm.priceYearly)) : null,
        maxUsers: editPlanForm.maxUsers !== '' ? parseInt(String(editPlanForm.maxUsers)) : null,
        maxClients: editPlanForm.maxClients !== '' ? parseInt(String(editPlanForm.maxClients)) : null,
        maxDocuments: editPlanForm.maxDocuments !== '' ? parseInt(String(editPlanForm.maxDocuments)) : null,
      };

      await api.superAdmin.updatePlan(editingPlan.id, dataToSave);
      setPlans((prev) =>
        prev.map((p) => (p.id === editingPlan.id ? { ...p, ...dataToSave } : p))
      );
      setPlanSuccessMsg('Piano aggiornato con successo nel database!');
      setTimeout(() => {
        setEditingPlan(null);
        setPlanSuccessMsg(null);
      }, 1500);
    } catch (err: any) {
      setPlanErrorMsg(err?.message || 'Errore durante il salvataggio del piano nel database.');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleChangeCompanyPlan = async () => {
    if (!changingPlanCompany || !selectedPlanId) return;
    setSavingCompanyPlan(true);
    setActionError(null);
    try {
      await api.superAdmin.changePlan(changingPlanCompany.id, selectedPlanId);
      setChangingPlanCompany(null);
      await loadData();
    } catch (e: any) {
      setActionError(e?.message || 'Errore durante il cambio piano dell\'azienda.');
      setChangingPlanCompany(null);
    } finally {
      setSavingCompanyPlan(false);
    }
  };

  const openCreateCompanyModal = () => {
    setCreateCompanyError(null);
    setCreateCompanyForm({
      companyName: '',
      companyEmail: '',
      vatNumber: '',
      fiscalCode: '',
      phone: '',
      adminFirstName: '',
      adminLastName: '',
      adminEmail: '',
      planId: plans[0]?.id || '',
      subscriptionType: 'TRIAL',
      trialDays: 14,
      endDate: '',
    });
    setShowCreateCompanyModal(true);
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCompany(true);
    setCreateCompanyError(null);
    try {
      const payload = {
        ...createCompanyForm,
        planId: createCompanyForm.planId || undefined,
        companyEmail: createCompanyForm.companyEmail || undefined,
        endDate: createCompanyForm.subscriptionType === 'ACTIVE' && createCompanyForm.endDate
          ? createCompanyForm.endDate
          : undefined,
      };
      const res = await api.superAdmin.createCompany(payload);
      setShowCreateCompanyModal(false);
      setActivationNotice({
        message: res.emailSent
          ? `Azienda "${res.company.name}" creata! Email di attivazione inviata a ${res.admin.email}.`
          : `Azienda "${res.company.name}" creata! Invio email SMTP non riuscito: condividi manualmente il link di attivazione.`,
        emailSent: res.emailSent,
        activationUrl: res.activationUrl,
        emailError: res.emailError,
      });
      await loadData();
    } catch (err: any) {
      setCreateCompanyError(err?.message || 'Errore nella creazione dell\'azienda.');
    } finally {
      setCreatingCompany(false);
    }
  };

  const handleResendActivation = async (companyId: string) => {
    setActionError(null);
    try {
      const res = await api.superAdmin.resendActivation(companyId);
      setActivationNotice({
        message: res.emailSent
          ? `Email di attivazione reinviata a ${res.adminEmail}.`
          : `Impossibile inviare l'email a ${res.adminEmail}. Usa il link manuale qui sotto.`,
        emailSent: res.emailSent,
        activationUrl: res.activationUrl,
        emailError: res.emailError,
      });
    } catch (err: any) {
      setActionError(err?.message || 'Errore durante il reinvio dell\'email di attivazione.');
    }
  };

  const formatPrice = (val?: number | string | null): string => {
    if (val === undefined || val === null) return '0,00';
    const num = typeof val === 'string' ? parseFloat(val) : val;
    return num.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const activeCompanies = companies.filter((c) => c.status === 'ACTIVE').length;
  const trialCompanies = companies.filter((c) => c.status === 'TRIAL').length;
  const suspendedCompanies = companies.filter((c) => c.status === 'SUSPENDED').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* Super Admin Top Badge & Header */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, rgba(30, 27, 75, 0.7) 0%, rgba(15, 23, 42, 0.9) 100%)',
          border: '1px solid rgba(168, 85, 247, 0.3)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '8px' }}>
          <div
            style={{
              padding: '10px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)',
              color: '#ffffff',
            }}
          >
            <ShieldCheck size={24} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.7rem', margin: 0 }}>Console Super Admin OMNIVIA</h1>
            <p style={{ fontSize: '0.875rem', color: '#c084fc', marginTop: '2px' }}>
              Controllo proprietario multi-tenant: gestione aziende clienti, licenze, prezzi, periodi di prova e audit globale.
            </p>
          </div>
        </div>
      </div>

      {/* Global SaaS Platform KPIs */}
      {activationNotice && (
        <div
          style={{
            padding: '14px 16px',
            backgroundColor: activationNotice.emailSent ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
            border: activationNotice.emailSent ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(245, 158, 11, 0.35)',
            borderRadius: 'var(--radius-md)',
            color: activationNotice.emailSent ? '#34d399' : '#fbbf24',
            fontSize: '0.85rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {activationNotice.emailSent ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              <span>{activationNotice.message}</span>
            </div>
            <button
              className="btn-icon"
              onClick={() => setActivationNotice(null)}
              title="Chiudi avviso"
            >
              &times;
            </button>
          </div>
          {activationNotice.activationUrl && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                readOnly
                value={activationNotice.activationUrl}
                className="form-control"
                style={{ flex: 1, minWidth: '240px', fontSize: '0.78rem' }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigator.clipboard?.writeText(activationNotice.activationUrl!)}
              >
                <Copy size={13} /> Copia Link
              </button>
            </div>
          )}
        </div>
      )}
      {actionError && (
        <div style={{ padding: '12px 16px', backgroundColor: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239, 68, 68, 0.35)', borderRadius: 'var(--radius-md)', color: '#f87171', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertTriangle size={16} /> {actionError}
        </div>
      )}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '18px',
        }}
      >
        <div className="card">
          <div className="form-label" style={{ marginBottom: '4px' }}>Aziende Clienti Totali</div>
          <h2 style={{ fontSize: '1.8rem', color: '#ffffff' }}>
            {stats?.companies?.total ?? companies.length}
          </h2>
          <div style={{ fontSize: '0.78rem', color: '#10b981', marginTop: '6px' }}>
            {stats?.companies?.active ?? activeCompanies} Attive • {stats?.companies?.trial ?? trialCompanies} In Prova
          </div>
        </div>

        <div className="card">
          <div className="form-label" style={{ marginBottom: '4px' }}>Stato Aziende Sospese</div>
          <h2 style={{ fontSize: '1.8rem', color: suspendedCompanies > 0 ? '#ef4444' : '#ffffff' }}>
            {stats?.companies?.suspended ?? suspendedCompanies}
          </h2>
          <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '6px' }}>
            Aziende temporaneamente bloccate
          </div>
        </div>

        <div className="card">
          <div className="form-label" style={{ marginBottom: '4px' }}>Piani Commerciali Configurati</div>
          <h2 style={{ fontSize: '1.8rem', color: '#ffffff' }}>{plans.length}</h2>
          <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '6px' }}>
            Starter (99,90€), Pro (149,90€), Ent (199,90€)
          </div>
        </div>

        <div className="card">
          <div className="form-label" style={{ marginBottom: '4px' }}>Eventi di Audit Globali</div>
          <h2 style={{ fontSize: '1.8rem', color: '#ffffff' }}>{auditLogs.length}</h2>
          <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '6px' }}>
            Registro attività multi-tenant in tempo reale
          </div>
        </div>
      </div>

      {/* Tabs navigation */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '12px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            className={`btn ${activeTab === 'companies' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('companies')}
          >
            <Building2 size={16} />
            Aziende Clienti ({companies.length})
          </button>
          <button
            className={`btn ${activeTab === 'plans' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('plans')}
          >
            <DollarSign size={16} />
            Piani & Prezzi ({plans.length})
          </button>
          <button
            className={`btn ${activeTab === 'audit' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('audit')}
          >
            <Activity size={16} />
            Audit Log Globale ({auditLogs.length})
          </button>
        </div>
        <button className="btn btn-primary" onClick={openCreateCompanyModal}>
          <Plus size={16} />
          Nuova Azienda
        </button>
      </div>

      {/* Tab 1: Companies Table */}
      {activeTab === 'companies' && (
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Azienda Cliente</th>
                <th>Contatti</th>
                <th>Piano Corrente</th>
                <th>Stato</th>
                <th>Data Registrazione</th>
                <th>Azioni Super Admin</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((c: any) => (
                <tr key={c.id}>
                  <td>
                    <div style={{ fontWeight: 600, color: '#ffffff' }}>{c.name}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>ID: {c.id.substring(0, 8)}...</div>
                  </td>
                  <td>
                    <div>{c.email}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{c.phone || c.city || '-'}</div>
                  </td>
                  <td>
                    <span className="badge badge-primary">
                      {c.subscription?.plan?.name || 'Starter'}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        c.status === 'ACTIVE'
                          ? 'badge-success'
                          : c.status === 'TRIAL'
                          ? 'badge-warning'
                          : 'badge-danger'
                      }`}
                    >
                      {c.status}
                    </span>
                    {c.companyUsers?.[0]?.user && (!c.companyUsers[0].user.isActive || !c.companyUsers[0].user.emailVerified) && (
                      <div style={{ marginTop: '4px' }}>
                        <span className="badge badge-neutral" style={{ fontSize: '0.68rem', color: '#fbbf24' }}>
                          Admin in attesa attivazione
                        </span>
                      </div>
                    )}
                  </td>
                  <td style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                    {new Date(c.createdAt).toLocaleDateString('it-IT')}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {c.status === 'SUSPENDED' ? (
                        <button
                          className="btn btn-success btn-sm"
                          onClick={() => handleReactivate(c.id)}
                          title="Riattiva azienda"
                        >
                          <Play size={13} /> Riattiva
                        </button>
                      ) : (
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => handleSuspend(c.id)}
                          title="Sospendi azienda"
                        >
                          <Pause size={13} /> Sospendi
                        </button>
                      )}

                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleExtendTrial(c.id, 14)}
                        title="Estendi trial di 14 giorni"
                      >
                        <RefreshCw size={13} /> +14gg Trial
                      </button>

                      {c.status === 'TRIAL' && (
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleTerminateTrial(c.id)}
                          title="Termina periodo di prova immediatamente"
                          style={{ color: '#f87171' }}
                        >
                          <XCircle size={13} /> Chiudi Trial
                        </button>
                      )}

                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setChangingPlanCompany(c);
                          setSelectedPlanId(c.subscription?.planId || (plans[0] ? plans[0].id : ''));
                        }}
                        title="Cambia piano azienda"
                      >
                        Cambia Piano
                      </button>

                      {(!c.companyUsers?.[0]?.user || !c.companyUsers[0].user.isActive || !c.companyUsers[0].user.emailVerified) && (
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleResendActivation(c.id)}
                          title="Reinvia email di attivazione all'Admin"
                        >
                          <Mail size={13} /> Attivazione
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 2: Plans Management */}
      {activeTab === 'plans' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '20px' }}>
          {plans.map((p) => (
            <div
              key={p.id}
              className="card"
              style={{
                border: p.name === 'Professional' ? '2px solid #6366f1' : '1px solid rgba(255, 255, 255, 0.1)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <h3 style={{ fontSize: '1.3rem', margin: 0 }}>Piano {p.name}</h3>
                  <span className="badge badge-primary">CONFIGURATO</span>
                </div>
                <p style={{ fontSize: '0.85rem', color: '#94a3b8', marginBottom: '16px', minHeight: '38px' }}>
                  {p.description}
                </p>

                <div style={{ marginBottom: '20px' }}>
                  <div style={{ fontSize: '2.2rem', fontWeight: 800, color: '#ffffff' }}>
                    €{formatPrice(p.priceMonthly)}
                    <span style={{ fontSize: '0.9rem', color: '#94a3b8', fontWeight: 500 }}> / mese</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    oppure €{formatPrice(p.priceYearly)} all’anno
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '16px' }}>
                  <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                    <strong>Utenti max:</strong> {p.maxUsers ? `${p.maxUsers} utenti` : 'Illimitati'}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                    <strong>Clienti max:</strong> {p.maxClients ? `${p.maxClients} clienti` : 'Illimitati'}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                    <strong>Documenti/anno:</strong> {p.maxDocuments ? `${p.maxDocuments} doc` : 'Illimitati'}
                  </div>
                </div>
              </div>

              <button
                className="btn btn-secondary btn-sm"
                style={{ marginTop: '20px' }}
                onClick={() => handleOpenEditPlan(p)}
              >
                <Edit size={14} /> Modifica Parametri & Prezzi
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: System Audit Logs */}
      {activeTab === 'audit' && (
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Data / Ora</th>
                <th>Utente</th>
                <th>Azione</th>
                <th>Entità</th>
                <th>Descrizione</th>
                <th>IP Address</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((log: any) => (
                <tr key={log.id}>
                  <td style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                    {new Date(log.createdAt).toLocaleString('it-IT')}
                  </td>
                  <td style={{ fontWeight: 600 }}>
                    {log.user ? `${log.user.firstName} ${log.user.lastName}` : 'Sistema'}
                  </td>
                  <td>
                    <span className="badge badge-primary">{log.action}</span>
                  </td>
                  <td style={{ color: '#818cf8', fontWeight: 500 }}>{log.entity || '-'}</td>
                  <td style={{ fontSize: '0.85rem' }}>{log.description || '-'}</td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: '#64748b' }}>
                    {log.ipAddress || '127.0.0.1'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Modifica Piano */}
      {editingPlan && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '520px' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Modifica Piano: {editingPlan.name}</h3>
              <button className="btn-icon" onClick={() => setEditingPlan(null)}>
                &times;
              </button>
            </div>

            <form onSubmit={handleSavePlan} className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {planSuccessMsg && (
                <div style={{ padding: '10px 14px', backgroundColor: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: 'var(--radius-md)', color: '#34d399', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Check size={16} /> {planSuccessMsg}
                </div>
              )}
              {planErrorMsg && (
                <div style={{ padding: '10px 14px', backgroundColor: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 'var(--radius-md)', color: '#f87171', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={16} /> {planErrorMsg}
                </div>
              )}

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Nome Piano</label>
                <input
                  type="text"
                  className="form-control"
                  value={editPlanForm.name}
                  onChange={(e) => setEditPlanForm({ ...editPlanForm, name: e.target.value })}
                  required
                />
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Descrizione</label>
                <textarea
                  className="form-control"
                  rows={2}
                  value={editPlanForm.description}
                  onChange={(e) => setEditPlanForm({ ...editPlanForm, description: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Prezzo Mensile (€ EUR)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="form-control"
                    value={editPlanForm.priceMonthly}
                    onChange={(e) => setEditPlanForm({ ...editPlanForm, priceMonthly: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Prezzo Annuale (€ EUR)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="form-control"
                    placeholder="Opzionale"
                    value={editPlanForm.priceYearly}
                    onChange={(e) => setEditPlanForm({ ...editPlanForm, priceYearly: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Max Utenti</label>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="Illimitati"
                    value={editPlanForm.maxUsers}
                    onChange={(e) => setEditPlanForm({ ...editPlanForm, maxUsers: e.target.value })}
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Max Clienti</label>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="Illimitati"
                    value={editPlanForm.maxClients}
                    onChange={(e) => setEditPlanForm({ ...editPlanForm, maxClients: e.target.value })}
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Max Doc</label>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="Illimitati"
                    value={editPlanForm.maxDocuments}
                    onChange={(e) => setEditPlanForm({ ...editPlanForm, maxDocuments: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingPlan(null)}>
                  Annulla
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingPlan}>
                  <Save size={16} /> {savingPlan ? 'Salvataggio...' : 'Salva Modifiche'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Cambia Piano Azienda */}
      {changingPlanCompany && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Cambia Piano: {changingPlanCompany.name}</h3>
              <button className="btn-icon" onClick={() => setChangingPlanCompany(null)}>
                &times;
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Seleziona Nuovo Piano Commerciale</label>
                <select
                  className="form-control"
                  value={selectedPlanId}
                  onChange={(e) => setSelectedPlanId(e.target.value)}
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (€{formatPrice(p.priceMonthly)}/mese)
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button className="btn btn-secondary" onClick={() => setChangingPlanCompany(null)}>
                  Annulla
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleChangeCompanyPlan}
                  disabled={savingCompanyPlan || !selectedPlanId}
                >
                  {savingCompanyPlan ? 'Aggiornamento...' : 'Conferma Assegnazione'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Nuova Azienda + Admin */}
      {showCreateCompanyModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '620px' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Nuova Azienda &amp; Account Admin</h3>
              <button className="btn-icon" onClick={() => setShowCreateCompanyModal(false)}>
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateCompany} className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {createCompanyError && (
                <div style={{ padding: '10px 14px', backgroundColor: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239, 68, 68, 0.35)', borderRadius: 'var(--radius-md)', color: '#f87171', fontSize: '0.85rem' }}>
                  {createCompanyError}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Nome Azienda *</label>
                  <input
                    type="text"
                    className="form-control"
                    value={createCompanyForm.companyName}
                    onChange={(e) => setCreateCompanyForm({ ...createCompanyForm, companyName: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Email Aziendale</label>
                  <input
                    type="email"
                    className="form-control"
                    placeholder="Se vuota usa email Admin"
                    value={createCompanyForm.companyEmail}
                    onChange={(e) => setCreateCompanyForm({ ...createCompanyForm, companyEmail: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Partita IVA</label>
                  <input
                    type="text"
                    className="form-control"
                    value={createCompanyForm.vatNumber}
                    onChange={(e) => setCreateCompanyForm({ ...createCompanyForm, vatNumber: e.target.value })}
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Codice Fiscale</label>
                  <input
                    type="text"
                    className="form-control"
                    value={createCompanyForm.fiscalCode}
                    onChange={(e) => setCreateCompanyForm({ ...createCompanyForm, fiscalCode: e.target.value })}
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Telefono</label>
                  <input
                    type="text"
                    className="form-control"
                    value={createCompanyForm.phone}
                    onChange={(e) => setCreateCompanyForm({ ...createCompanyForm, phone: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '10px', fontSize: '0.82rem', fontWeight: 600, color: '#a5b4fc' }}>
                Amministratore Aziendale (riceverà email di attivazione)
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Nome Admin *</label>
                  <input
                    type="text"
                    className="form-control"
                    value={createCompanyForm.adminFirstName}
                    onChange={(e) => setCreateCompanyForm({ ...createCompanyForm, adminFirstName: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Cognome Admin *</label>
                  <input
                    type="text"
                    className="form-control"
                    value={createCompanyForm.adminLastName}
                    onChange={(e) => setCreateCompanyForm({ ...createCompanyForm, adminLastName: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Email Admin *</label>
                <input
                  type="email"
                  className="form-control"
                  value={createCompanyForm.adminEmail}
                  onChange={(e) => setCreateCompanyForm({ ...createCompanyForm, adminEmail: e.target.value })}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Piano</label>
                  <select
                    className="form-control"
                    value={createCompanyForm.planId}
                    onChange={(e) => setCreateCompanyForm({ ...createCompanyForm, planId: e.target.value })}
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (€{formatPrice(p.priceMonthly)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Stato Iniziale</label>
                  <select
                    className="form-control"
                    value={createCompanyForm.subscriptionType}
                    onChange={(e) => setCreateCompanyForm({ ...createCompanyForm, subscriptionType: e.target.value as 'TRIAL' | 'ACTIVE' })}
                  >
                    <option value="TRIAL">Prova Gratuita (Trial)</option>
                    <option value="ACTIVE">Attivo</option>
                  </select>
                </div>
                {createCompanyForm.subscriptionType === 'TRIAL' ? (
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Giorni Trial</label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      className="form-control"
                      value={createCompanyForm.trialDays}
                      onChange={(e) => setCreateCompanyForm({ ...createCompanyForm, trialDays: parseInt(e.target.value || '14', 10) })}
                    />
                  </div>
                ) : (
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Scadenza Abbonamento</label>
                    <input
                      type="date"
                      className="form-control"
                      value={createCompanyForm.endDate}
                      onChange={(e) => setCreateCompanyForm({ ...createCompanyForm, endDate: e.target.value })}
                    />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateCompanyModal(false)}>
                  Annulla
                </button>
                <button type="submit" className="btn btn-primary" disabled={creatingCompany}>
                  {creatingCompany ? 'Creazione in corso...' : 'Crea Azienda e Invia Attivazione'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
