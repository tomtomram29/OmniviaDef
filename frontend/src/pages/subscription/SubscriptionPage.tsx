import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api, MOCK_PLANS } from '../../services/api';
import { Plan, Subscription } from '../../types';
import {
  CreditCard, Check, Sparkles, Shield, Clock,
  CheckCircle2, Send, AlertCircle
} from 'lucide-react';

const IS_DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

export const SubscriptionPage: React.FC = () => {
  const { company, subscription: authSub, refreshProfile } = useAuth();
  const [plans, setPlans] = useState<Plan[]>(IS_DEMO_MODE ? MOCK_PLANS : []);
  const [subscription, setSubscription] = useState<(Subscription & { plan?: Plan; daysRemaining?: number }) | null>(null);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [requestNotes, setRequestNotes] = useState('');
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sendingRequest, setSendingRequest] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [fetchedPlans, fetchedSub] = await Promise.allSettled([
        api.plans.getAll(),
        api.subscriptions.getMine(),
      ]);

      if (fetchedPlans.status === 'fulfilled' && Array.isArray(fetchedPlans.value) && fetchedPlans.value.length > 0) {
        setPlans(fetchedPlans.value);
      } else if (fetchedPlans.status === 'rejected') {
        setLoadError(fetchedPlans.reason?.message || 'Impossibile caricare i piani dal server.');
      }
      if (fetchedSub.status === 'fulfilled' && fetchedSub.value) {
        setSubscription(fetchedSub.value);
      }
    } finally {
      setLoading(false);
    }
  };

  const currentStatus = subscription?.status || authSub?.status || 'TRIAL';
  const currentPlanName = subscription?.plan?.name || authSub?.plan?.name || 'Starter';
  const daysRemaining = subscription?.daysRemaining ?? authSub?.daysRemaining ?? 14;
  const trialEnd = subscription?.trialEnd || authSub?.trialEnd;
  const endDate = subscription?.endDate || authSub?.endDate;

  const totalTrialDays = 14;
  const progressPercent = Math.min(100, Math.max(0, ((totalTrialDays - daysRemaining) / totalTrialDays) * 100));

  const handleOpenRequest = (plan: Plan) => {
    setSelectedPlan(plan);
    setRequestNotes('');
    setRequestSent(false);
    setRequestError(null);
    setShowRequestModal(true);
  };

  const handleSendRequest = async () => {
    if (!selectedPlan) return;
    setSendingRequest(true);
    setRequestError(null);
    try {
      await api.subscriptions.requestUpgrade(selectedPlan.id, requestNotes);
      setRequestSent(true);
      await refreshProfile();
    } catch (err: any) {
      setRequestError(err?.message || 'Impossibile inviare la richiesta al server. Riprova tra poco.');
    } finally {
      setSendingRequest(false);
    }
  };

  const formatPrice = (val?: number | string | null): string => {
    if (val === undefined || val === null) return '0,00';
    const num = typeof val === 'string' ? parseFloat(val) : val;
    return num.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px', maxWidth: '1100px', margin: '0 auto' }}>
      {/* Current Subscription Status Banner */}
      {loadError && (
        <div style={{ padding: '12px 16px', backgroundColor: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.35)', borderRadius: 'var(--radius-md)', color: '#f87171', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} /> {loadError}
        </div>
      )}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.7) 0%, rgba(15, 23, 42, 0.9) 100%)',
          border: currentStatus === 'EXPIRED' ? '1px solid rgba(239, 68, 68, 0.5)' : '1px solid rgba(99, 102, 241, 0.3)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
              <span className={`badge ${
                currentStatus === 'ACTIVE' ? 'badge-success' :
                currentStatus === 'TRIAL' ? 'badge-warning' :
                'badge-danger'
              }`}>
                {currentStatus === 'TRIAL' ? 'PERIODO DI PROVA' :
                 currentStatus === 'ACTIVE' ? 'ABBONAMENTO ATTIVO' :
                 currentStatus === 'SUSPENDED' ? 'SOSPESO' : 'SCADUTO'}
              </span>
              <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                Azienda: <strong>{company?.name || 'La tua Azienda'}</strong>
              </span>
            </div>
            <h2 style={{ fontSize: '1.5rem', margin: 0 }}>
              Piano Attuale: {currentPlanName}
            </h2>
            <p style={{ fontSize: '0.85rem', marginTop: '4px', color: '#cbd5e1' }}>
              {currentStatus === 'TRIAL' && (
                <>Periodo di prova gratuito di 14 giorni. Restano <strong>{daysRemaining} giorni</strong> alla scadenza.</>
              )}
              {currentStatus === 'ACTIVE' && (
                <>Abbonamento commerciale attivo con rinnovo previsto. Restano <strong>{daysRemaining} giorni</strong>.</>
              )}
              {currentStatus === 'EXPIRED' && (
                <span style={{ color: '#f87171' }}>Il periodo di prova o abbonamento è terminato. Contatta il Super Admin OMNIVIA per attivare la licenza.</span>
              )}
            </p>
          </div>

          <button
            className="btn btn-primary btn-lg"
            onClick={() => handleOpenRequest(plans[1] || plans[0])}
          >
            <Sparkles size={18} />
            Richiedi Attivazione / Upgrade
          </button>
        </div>

        {/* Progress bar per Trial */}
        {currentStatus === 'TRIAL' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '6px' }}>
              <span>Giorni rimanenti: {daysRemaining} su 14</span>
              <span>
                Scadenza:{' '}
                {trialEnd
                  ? new Date(trialEnd).toLocaleDateString('it-IT')
                  : new Date(Date.now() + daysRemaining * 86400000).toLocaleDateString('it-IT')}
              </span>
            </div>
            <div style={{ width: '100%', height: '8px', backgroundColor: 'rgba(255, 255, 255, 0.08)', borderRadius: '4px', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${progressPercent}%`,
                  height: '100%',
                  background: 'linear-gradient(to right, #6366f1, #06b6d4)',
                  borderRadius: '4px',
                }}
              />
            </div>
          </div>
        )}

        {currentStatus === 'ACTIVE' && endDate && (
          <div style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Clock size={15} color="#10b981" />
            <span>Abbonamento valido fino al <strong>{new Date(endDate).toLocaleDateString('it-IT')}</strong></span>
          </div>
        )}
      </div>

      {/* Plan selection header & cycle toggle */}
      <div style={{ textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.75rem', marginBottom: '8px' }}>Piani Commerciali OMNIVIA</h2>
        <p style={{ fontSize: '0.9rem', maxWidth: '650px', margin: '0 auto 20px', color: '#94a3b8' }}>
          Tutti i prezzi sono in Euro (EUR). Scegli il piano più adatto alla dimensione e alle necessità della tua azienda.
        </p>

        {/* Monthly vs Yearly Switch */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '4px', backgroundColor: 'rgba(15, 23, 42, 0.8)', borderRadius: 'var(--radius-full)', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
          <button
            className={`btn btn-sm ${billingCycle === 'monthly' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ borderRadius: 'var(--radius-full)' }}
            onClick={() => setBillingCycle('monthly')}
          >
            Fatturazione Mensile
          </button>
          <button
            className={`btn btn-sm ${billingCycle === 'yearly' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ borderRadius: 'var(--radius-full)' }}
            onClick={() => setBillingCycle('yearly')}
          >
            Fatturazione Annuale
          </button>
        </div>
      </div>

      {/* Plans Pricing Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '22px' }}>
        {plans.map((plan: Plan) => {
          const isCurrent = plan.name.toLowerCase() === currentPlanName.toLowerCase();
          const isPopular = plan.name === 'Professional';
          const priceMonthly = typeof plan.priceMonthly === 'string' ? parseFloat(plan.priceMonthly) : plan.priceMonthly;
          const priceYearly = plan.priceYearly ? (typeof plan.priceYearly === 'string' ? parseFloat(plan.priceYearly) : plan.priceYearly) : null;
          const displayPrice = billingCycle === 'monthly' ? priceMonthly : (priceYearly ? Math.round(priceYearly / 12) : priceMonthly);

          return (
            <div
              key={plan.id}
              className="card"
              style={{
                border: isCurrent ? '2px solid #10b981' : isPopular ? '2px solid #6366f1' : '1px solid rgba(255, 255, 255, 0.1)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                position: 'relative',
                transform: isPopular ? 'scale(1.02)' : 'none',
              }}
            >
              {isCurrent && (
                <div
                  style={{
                    position: 'absolute',
                    top: '-12px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    backgroundColor: '#10b981',
                    color: '#ffffff',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    padding: '3px 12px',
                    borderRadius: 'var(--radius-full)',
                    letterSpacing: '0.05em',
                  }}
                >
                  PIANO ATTUALE
                </div>
              )}
              {!isCurrent && isPopular && (
                <div
                  style={{
                    position: 'absolute',
                    top: '-12px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    backgroundColor: '#6366f1',
                    color: '#ffffff',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    padding: '3px 12px',
                    borderRadius: 'var(--radius-full)',
                    letterSpacing: '0.05em',
                  }}
                >
                  CONSIGLIATO
                </div>
              )}

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <h3 style={{ fontSize: '1.35rem', margin: 0 }}>Piano {plan.name}</h3>
                </div>

                <p style={{ fontSize: '0.825rem', color: '#94a3b8', minHeight: '40px' }}>
                  {plan.description}
                </p>

                <div style={{ margin: '20px 0' }}>
                  <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#ffffff', fontFamily: 'var(--font-display)' }}>
                    €{formatPrice(displayPrice)}
                    <span style={{ fontSize: '0.9rem', color: '#94a3b8', fontWeight: 500 }}> / mese</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    {billingCycle === 'yearly' && priceYearly
                      ? `Fatturati €${formatPrice(priceYearly)} all’anno`
                      : 'Fatturazione mensile EUR senza vincoli'}
                  </div>
                </div>

                {/* Features List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '18px' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                    LIMITI E FUNZIONALITÀ
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', color: '#f8fafc' }}>
                    <Check size={16} color="#10b981" />
                    <span><strong>{plan.maxUsers ? `Fino a ${plan.maxUsers} Utenti` : 'Utenti Illimitati'}</strong></span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', color: '#f8fafc' }}>
                    <Check size={16} color="#10b981" />
                    <span><strong>{plan.maxClients ? `Fino a ${plan.maxClients} Clienti` : 'Clienti Illimitati'}</strong></span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', color: '#f8fafc' }}>
                    <Check size={16} color="#10b981" />
                    <span><strong>{plan.maxDocuments ? `Fino a ${plan.maxDocuments} Documenti/anno` : 'Documenti Illimitati'}</strong></span>
                  </div>

                  {plan.features && typeof plan.features === 'object' && Object.entries(plan.features).map(([feat, enabled], i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', color: enabled ? '#f8fafc' : '#64748b' }}>
                      <Check size={16} color={enabled ? '#10b981' : '#475569'} />
                      <span style={{ textDecoration: enabled ? 'none' : 'line-through' }}>
                        {feat.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                className={`btn ${isCurrent ? 'btn-secondary' : isPopular ? 'btn-primary' : 'btn-secondary'}`}
                style={{ width: '100%', marginTop: '24px', padding: '12px' }}
                onClick={() => handleOpenRequest(plan)}
              >
                {isCurrent ? 'Piano Attuale' : `Passa a ${plan.name} (€${formatPrice(plan.priceMonthly)}/m)`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Request Modal */}
      {showRequestModal && selectedPlan && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Richiesta Attivazione / Upgrade</h3>
              <button className="btn-icon" onClick={() => setShowRequestModal(false)}>
                &times;
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {requestSent ? (
                <div style={{ textAlign: 'center', padding: '24px 0' }}>
                  <CheckCircle2 size={54} color="#10b981" style={{ margin: '0 auto 16px' }} />
                  <h3 style={{ fontSize: '1.25rem', marginBottom: '8px' }}>Richiesta Inviata con Successo</h3>
                  <p style={{ fontSize: '0.85rem', color: '#94a3b8', lineHeight: '1.5' }}>
                    La tua richiesta per il piano <strong>{selectedPlan.name}</strong> (€{formatPrice(selectedPlan.priceMonthly)}/mese) è stata registrata per l'amministrazione OMNIVIA.
                    L'attivazione verrà eseguita dal Super Admin a seguito della conferma amministrativa.
                  </p>
                  <button className="btn btn-primary" style={{ marginTop: '20px' }} onClick={() => setShowRequestModal(false)}>
                    Chiudi
                  </button>
                </div>
              ) : (
                <>
                  <div style={{ padding: '14px', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(99, 102, 241, 0.1)', border: '1px solid rgba(99, 102, 241, 0.2)' }}>
                    <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>PIANO SELEZIONATO:</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#ffffff', marginTop: '4px' }}>
                      {selectedPlan.name} — €{formatPrice(billingCycle === 'monthly' ? selectedPlan.priceMonthly : (selectedPlan.priceYearly ? selectedPlan.priceYearly / 12 : selectedPlan.priceMonthly))} / mese
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#818cf8', marginTop: '2px' }}>
                      Ciclo: {billingCycle === 'monthly' ? 'Mensile' : 'Annuale'} • Valuta: EUR
                    </div>
                  </div>

                  <div style={{ fontSize: '0.85rem', color: '#cbd5e1', lineHeight: '1.5' }}>
                    In conformità con le policy di sicurezza OMNIVIA, l'attivazione dei piani commerciali avviene tramite verifica amministrativa o pagamento concordato (Bonifico, SEPA o fatturazione diretta).
                  </div>

                  <div className="form-group">
                    <label className="form-label">Note o istruzioni aggiuntive (opzionale)</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      placeholder="Indica eventuali richieste speciali o contatti per la fatturazione..."
                      value={requestNotes}
                      onChange={(e) => setRequestNotes(e.target.value)}
                    />
                  </div>

                  {requestError && (
                    <div style={{ padding: '10px 14px', backgroundColor: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.35)', borderRadius: 'var(--radius-md)', color: '#f87171', fontSize: '0.85rem' }}>
                      {requestError}
                    </div>
                  )}

                  <button
                    className="btn btn-primary"
                    style={{ width: '100%', padding: '12px' }}
                    onClick={handleSendRequest}
                    disabled={sendingRequest}
                  >
                    <Send size={16} />
                    {sendingRequest ? 'Invio in corso...' : 'Invia Richiesta al Super Admin'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
