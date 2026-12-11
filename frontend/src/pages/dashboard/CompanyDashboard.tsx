import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Task, Invoice, Quote, CalendarEvent } from '../../types';
import {
  TrendingUp, Clock, CheckCircle2, AlertCircle, FileText,
  Calendar as CalendarIcon, ArrowUpRight, Plus, Users, DollarSign,
  CreditCard, Sparkles
} from 'lucide-react';

interface DashboardProps {
  onNavigate: (tab: string) => void;
  onOpenQuickAction: (action: 'quote' | 'invoice' | 'task' | 'client') => void;
}

export const CompanyDashboard: React.FC<DashboardProps> = ({ onNavigate, onOpenQuickAction }) => {
  const { subscription, company, user } = useAuth();
  const userRole = user?.companyRole || user?.role || 'EMPLOYEE';
  const isAdmin = userRole === 'ADMIN';
  const isStaff = userRole === 'EMPLOYEE' || (userRole as string) === 'STAFF';
  const [tasks, setTasks] = useState<Task[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [t, i, q, e] = await Promise.all([
          api.tasks.getAll({ limit: 500 }),
          api.invoices.getAll({ limit: 500 }),
          api.quotes.getAll({ limit: 500 }),
          api.calendar.getEvents(),
        ]);
        setTasks(Array.isArray(t) ? t : (t.tasks || []));
        setInvoices(Array.isArray(i) ? i : (i.invoices || []));
        setQuotes(Array.isArray(q) ? q : (q.quotes || []));
        setEvents(Array.isArray(e) ? e : []);
      } catch (err) {
        console.error('Error fetching dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const roundCurrency = (val: number) => Math.round((val + Number.EPSILON) * 100) / 100;
  const activeInvoices = invoices.filter((inv) => inv.status !== 'DRAFT' && inv.status !== 'CANCELLED');
  const totalCollected = roundCurrency(activeInvoices.reduce((sum, inv) => sum + Number(inv.paidAmount || 0), 0));
  const totalPending = roundCurrency(activeInvoices.reduce((sum, inv) => sum + Number(inv.remainingAmount || 0), 0));
  const scheduledTasks = tasks
    .filter((t) => Boolean(t.dueDate))
    .sort((a, b) => new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime());
  const overdueTasksCount = tasks.filter((t) => t.status === 'OVERDUE').length;
  const inProgressTasksCount = tasks.filter((t) => t.status === 'IN_PROGRESS').length;
  const pendingQuotesCount = quotes.filter((q) => q.status === 'SENT' || q.status === 'PENDING' || q.status === 'DRAFT').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* Top Welcome & Quick Actions Banner */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.7) 0%, rgba(15, 23, 42, 0.9) 100%)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '20px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '6px' }}>
            Benvenuto nel centro di controllo OMNIVIA
          </h1>
          <p style={{ fontSize: '0.9rem' }}>
            Ecco il riepilogo operativo della tua azienda: fatturato, stato commesse e scadenze di oggi.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {!isStaff && (
            <>
              <button className="btn btn-primary" onClick={() => onOpenQuickAction('quote')}>
                <Plus size={16} />
                <span>Nuovo Preventivo</span>
              </button>
              <button className="btn btn-secondary" onClick={() => onOpenQuickAction('invoice')}>
                <Plus size={16} />
                <span>Emetti Fattura</span>
              </button>
            </>
          )}
          <button className="btn btn-secondary" onClick={() => onOpenQuickAction('task')}>
            <Plus size={16} />
            <span>Nuova Attività</span>
          </button>
        </div>
      </div>

      {/* Commercial Plan & Subscription Summary Banner */}
      {(() => {
        const planName = subscription?.plan?.name || 'Starter';
        const priceMonthly = planName === 'Enterprise' ? '199,90' : planName === 'Professional' ? '149,90' : '99,90';
        const status = subscription?.status || company?.status || 'TRIAL';
        const days = subscription?.daysRemaining ?? 14;

        return (
          <div
            className="card"
            style={{
              padding: '14px 20px',
              backgroundColor: 'rgba(99, 102, 241, 0.08)',
              border: '1px solid rgba(99, 102, 241, 0.25)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  backgroundColor: 'rgba(99, 102, 241, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <CreditCard size={18} color="#818cf8" />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontWeight: 700, color: '#ffffff', fontSize: '0.95rem' }}>
                    Piano {planName}
                  </span>
                  <span className="badge badge-primary" style={{ fontSize: '0.75rem', fontWeight: 600 }}>
                    {priceMonthly} € / mese
                  </span>
                  <span className={`badge ${status === 'ACTIVE' ? 'badge-success' : status === 'TRIAL' ? 'badge-warning' : 'badge-danger'}`} style={{ fontSize: '0.75rem' }}>
                    {status === 'TRIAL' ? `Prova Gratuita (${days} gg rimanenti)` : status === 'ACTIVE' ? 'Abbonamento Attivo' : status}
                  </span>
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '2px' }}>
                  Azienda: <strong>{company?.name || 'Omnivia System'}</strong> • Valuta EUR • Tutte le funzionalità del piano attive
                </div>
              </div>
            </div>

            {isAdmin && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('subscription')}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Sparkles size={14} color="#818cf8" />
                <span>Gestisci Piano & Abbonamento</span>
              </button>
            )}
          </div>
        );
      })()}

      {/* KPI Cards Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '18px',
        }}
      >
        {!isStaff ? (
          <>
            {/* KPI 1 - Commerciale / Finanza */}
            <div className="card" style={{ position: 'relative', overflow: 'hidden' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                <div>
                  <div className="form-label" style={{ marginBottom: '4px' }}>Fatturato Incassato</div>
                  <h2 style={{ fontSize: '1.8rem', fontFamily: 'var(--font-display)', color: '#ffffff' }}>
                    €{totalCollected.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h2>
                </div>
                <div
                  style={{
                    padding: '10px',
                    borderRadius: '12px',
                    backgroundColor: 'rgba(16, 185, 129, 0.15)',
                    color: '#34d399',
                  }}
                >
                  <DollarSign size={22} />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: '#10b981' }}>
                <TrendingUp size={14} />
                <span>Su {activeInvoices.length} fatture emesse</span>
              </div>
            </div>

            {/* KPI 2 - Commerciale / Finanza */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                <div>
                  <div className="form-label" style={{ marginBottom: '4px' }}>Da Incassare (Crediti)</div>
                  <h2 style={{ fontSize: '1.8rem', fontFamily: 'var(--font-display)', color: '#ffffff' }}>
                    €{totalPending.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h2>
                </div>
                <div
                  style={{
                    padding: '10px',
                    borderRadius: '12px',
                    backgroundColor: 'rgba(245, 158, 11, 0.15)',
                    color: '#fbbf24',
                  }}
                >
                  <Clock size={22} />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: '#94a3b8' }}>
                <span>{invoices.filter((i) => i.status !== 'DRAFT' && i.status !== 'PAID' && i.status !== 'CANCELLED' && Number(i.remainingAmount || 0) > 0).length} fatture aperte da incassare</span>
              </div>
            </div>

            {/* KPI 3 - Operativo */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                <div>
                  <div className="form-label" style={{ marginBottom: '4px' }}>Attività in Corso</div>
                  <h2 style={{ fontSize: '1.8rem', fontFamily: 'var(--font-display)', color: '#ffffff' }}>
                    {inProgressTasksCount} <span style={{ fontSize: '1rem', color: '#64748b' }}>/ {tasks.length}</span>
                  </h2>
                </div>
                <div
                  style={{
                    padding: '10px',
                    borderRadius: '12px',
                    backgroundColor: 'rgba(99, 102, 241, 0.15)',
                    color: '#818cf8',
                  }}
                >
                  <CheckCircle2 size={22} />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}>
                {overdueTasksCount > 0 ? (
                  <span style={{ color: '#ef4444', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <AlertCircle size={14} /> {overdueTasksCount} attività scadute richiedono attenzione
                  </span>
                ) : (
                  <span style={{ color: '#10b981' }}>Nessuna attività in ritardo</span>
                )}
              </div>
            </div>

            {/* KPI 4 - Preventivi */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                <div>
                  <div className="form-label" style={{ marginBottom: '4px' }}>Preventivi Pendenti</div>
                  <h2 style={{ fontSize: '1.8rem', fontFamily: 'var(--font-display)', color: '#ffffff' }}>
                    {pendingQuotesCount}
                  </h2>
                </div>
                <div
                  style={{
                    padding: '10px',
                    borderRadius: '12px',
                    backgroundColor: 'rgba(6, 182, 212, 0.15)',
                    color: '#22d3ee',
                  }}
                >
                  <FileText size={22} />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: '#94a3b8' }}>
                <span>In attesa di approvazione cliente</span>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* KPI 1 Staff - Attività Assegnate */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                <div>
                  <div className="form-label" style={{ marginBottom: '4px' }}>Attività Totali</div>
                  <h2 style={{ fontSize: '1.8rem', fontFamily: 'var(--font-display)', color: '#ffffff' }}>
                    {tasks.length}
                  </h2>
                </div>
                <div style={{ padding: '10px', borderRadius: '12px', backgroundColor: 'rgba(99, 102, 241, 0.15)', color: '#818cf8' }}>
                  <CheckCircle2 size={22} />
                </div>
              </div>
              <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Tutte le attività assegnate</div>
            </div>

            {/* KPI 2 Staff - Attività in Corso */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                <div>
                  <div className="form-label" style={{ marginBottom: '4px' }}>Attività in Corso</div>
                  <h2 style={{ fontSize: '1.8rem', fontFamily: 'var(--font-display)', color: '#ffffff' }}>
                    {inProgressTasksCount}
                  </h2>
                </div>
                <div style={{ padding: '10px', borderRadius: '12px', backgroundColor: 'rgba(6, 182, 212, 0.15)', color: '#22d3ee' }}>
                  <Clock size={22} />
                </div>
              </div>
              <div style={{ fontSize: '0.78rem', color: '#38bdf8' }}>In lavorazione attiva</div>
            </div>

            {/* KPI 3 Staff - Attività Completate */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                <div>
                  <div className="form-label" style={{ marginBottom: '4px' }}>Attività Completate</div>
                  <h2 style={{ fontSize: '1.8rem', fontFamily: 'var(--font-display)', color: '#ffffff' }}>
                    {tasks.filter((t) => t.status === 'COMPLETED').length}
                  </h2>
                </div>
                <div style={{ padding: '10px', borderRadius: '12px', backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#34d399' }}>
                  <CheckCircle2 size={22} />
                </div>
              </div>
              <div style={{ fontSize: '0.78rem', color: '#10b981' }}>Completate con successo</div>
            </div>

            {/* KPI 4 Staff - Appuntamenti */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                <div>
                  <div className="form-label" style={{ marginBottom: '4px' }}>Appuntamenti in Calendario</div>
                  <h2 style={{ fontSize: '1.8rem', fontFamily: 'var(--font-display)', color: '#ffffff' }}>
                    {scheduledTasks.length}
                  </h2>
                </div>
                <div style={{ padding: '10px', borderRadius: '12px', backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#fbbf24' }}>
                  <CalendarIcon size={22} />
                </div>
              </div>
              <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Attività pianificate con scadenza</div>
            </div>
          </>
        )}
      </div>

      {/* Main Content Grid: Chart + Task/Calendar Split */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '22px' }}>
        {!isStaff ? (
          /* Financial Flow Overview */
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', marginBottom: '4px' }}>Andamento Fatturato Mensile</h3>
                <p style={{ fontSize: '0.8rem' }}>Raffronto tra fatturato emesso e incassi registrati (ultimi 6 mesi)</p>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('invoices')}>
                Vedi tutte <ArrowUpRight size={14} />
              </button>
            </div>

            {/* SaaS Bar Chart visualization (dynamic over last 6 months) */}
            {(() => {
              const now = new Date();
              const monthlyData = Array.from({ length: 6 }, (_, idx) => {
                const d = new Date(now.getFullYear(), now.getMonth() - (5 - idx), 1);
                const y = d.getFullYear();
                const m = d.getMonth();
                const monthLabel = d.toLocaleDateString('it-IT', { month: 'short' });
                const monthInvs = activeInvoices.filter((inv) => {
                  const invDate = new Date(inv.issueDate);
                  return invDate.getFullYear() === y && invDate.getMonth() === m;
                });
                const issued = roundCurrency(monthInvs.reduce((s, inv) => s + Number(inv.total || 0), 0));
                const paid = roundCurrency(monthInvs.reduce((s, inv) => s + Number(inv.paidAmount || 0), 0));
                return { month: monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1, 3), issued, paid };
              });
              const maxVal = Math.max(100, ...monthlyData.map((d) => Math.max(d.issued, d.paid)));
              return (
                <div
                  style={{
                    height: '220px',
                    display: 'flex',
                    alignItems: 'flex-end',
                    gap: '18px',
                    padding: '20px 10px 10px',
                    borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                  }}
                >
                  {monthlyData.map((m, idx) => {
                    const issuedHeight = Math.round((m.issued / maxVal) * 160);
                    const paidHeight = Math.round((m.paid / maxVal) * 160);
                    return (
                      <div
                        key={idx}
                        style={{
                          flex: 1,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '8px',
                          height: '100%',
                          justifyContent: 'flex-end',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '170px' }}>
                          <div
                            title={`Emesso: €${m.issued.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                            style={{
                              width: '18px',
                              height: `${issuedHeight}px`,
                              background: 'rgba(99, 102, 241, 0.35)',
                              borderTop: '2px solid #818cf8',
                              borderRadius: '4px 4px 0 0',
                              transition: 'height 0.4s ease',
                            }}
                          />
                          <div
                            title={`Incassato: €${m.paid.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                            style={{
                              width: '18px',
                              height: `${paidHeight}px`,
                              background: 'linear-gradient(to top, #059669, #10b981)',
                              borderRadius: '4px 4px 0 0',
                              boxShadow: '0 2px 8px rgba(16, 185, 129, 0.25)',
                              transition: 'height 0.4s ease',
                            }}
                          />
                        </div>
                        <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>{m.month}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            <div style={{ display: 'flex', justifyContent: 'center', gap: '24px', fontSize: '0.8rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '12px', height: '12px', borderRadius: '3px', background: 'rgba(99, 102, 241, 0.5)' }} />
                <span style={{ color: '#94a3b8' }}>Fatturato Emesso</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '12px', height: '12px', borderRadius: '3px', background: '#10b981' }} />
                <span style={{ color: '#94a3b8' }}>Incassi Reali</span>
              </div>
            </div>
          </div>
        ) : (
          /* Staff Operational Task Overview */
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', marginBottom: '4px' }}>Stato Attività Operative</h3>
                <p style={{ fontSize: '0.8rem' }}>Riepilogo delle commesse e compiti assegnati</p>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('tasks')}>
                Vai alla Kanban <ArrowUpRight size={14} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '16px 0' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '6px' }}>
                  <span>Da Completare (Da fare / In corso)</span>
                  <span style={{ fontWeight: 700 }}>{tasks.filter(t => t.status === 'TODO' || t.status === 'IN_PROGRESS').length} su {tasks.length}</span>
                </div>
                <div style={{ width: '100%', height: '8px', backgroundColor: 'rgba(255, 255, 255, 0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${tasks.length > 0 ? (tasks.filter(t => t.status === 'TODO' || t.status === 'IN_PROGRESS').length / tasks.length) * 100 : 0}%`,
                      height: '100%',
                      backgroundColor: '#6366f1',
                      borderRadius: '4px',
                    }}
                  />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '6px' }}>
                  <span>Completate</span>
                  <span style={{ fontWeight: 700, color: '#34d399' }}>{tasks.filter(t => t.status === 'COMPLETED').length}</span>
                </div>
                <div style={{ width: '100%', height: '8px', backgroundColor: 'rgba(255, 255, 255, 0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${tasks.length > 0 ? (tasks.filter(t => t.status === 'COMPLETED').length / tasks.length) * 100 : 0}%`,
                      height: '100%',
                      backgroundColor: '#10b981',
                      borderRadius: '4px',
                    }}
                  />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '6px' }}>
                  <span>Scadute / In ritardo</span>
                  <span style={{ fontWeight: 700, color: overdueTasksCount > 0 ? '#f87171' : '#94a3b8' }}>{overdueTasksCount}</span>
                </div>
                <div style={{ width: '100%', height: '8px', backgroundColor: 'rgba(255, 255, 255, 0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${tasks.length > 0 ? (overdueTasksCount / tasks.length) * 100 : 0}%`,
                      height: '100%',
                      backgroundColor: '#ef4444',
                      borderRadius: '4px',
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Upcoming Tasks & Appointments */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
          {/* Upcoming Calendar Events */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CalendarIcon size={18} color="#6366f1" />
                Appuntamenti Imminenti
              </h3>
              <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('calendar')}>
                Calendario
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {scheduledTasks.length === 0 && events.length === 0 ? (
                <div style={{ fontSize: '0.85rem', color: '#64748b', textAlign: 'center', padding: '16px 0' }}>
                  Nessun appuntamento in programma.
                </div>
              ) : (
                (scheduledTasks.length > 0 ? scheduledTasks.slice(0, 3) : events.slice(0, 3)).map((item: any) => (
                  <div
                    key={item.id}
                    style={{
                      padding: '10px 14px',
                      backgroundColor: 'rgba(255, 255, 255, 0.02)',
                      borderLeft: `3px solid ${item.status === 'COMPLETED' ? '#10b981' : item.status === 'OVERDUE' ? '#ef4444' : item.color || '#6366f1'}`,
                      borderRadius: '0 8px 8px 0',
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: '0.85rem', color: '#f8fafc' }}>{item.title}</div>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '2px' }}>
                      {new Date(item.dueDate || item.startDate).toLocaleDateString('it-IT', { day: '2-digit', month: 'short' })}
                      {item.client?.businessName && ` • ${item.client.businessName}`}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Urgent / Active Tasks */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={18} color="#10b981" />
                Attività Prioritarie
              </h3>
              <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('tasks')}>
                Kanban
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {tasks.filter((t) => t.status !== 'COMPLETED').slice(0, 3).map((tsk) => (
                <div
                  key={tsk.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'rgba(255, 255, 255, 0.02)',
                  }}
                >
                  <div style={{ overflow: 'hidden' }}>
                    <div style={{ fontSize: '0.825rem', fontWeight: 600, color: '#f8fafc', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                      {tsk.title}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                      {tsk.assignee ? `${tsk.assignee.firstName} ${tsk.assignee.lastName}` : 'Non assegnato'}
                    </div>
                  </div>

                  <span
                    className={`badge ${
                      tsk.priority === 'URGENT'
                        ? 'badge-danger'
                        : tsk.priority === 'HIGH'
                        ? 'badge-warning'
                        : 'badge-primary'
                    }`}
                  >
                    {tsk.priority}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
