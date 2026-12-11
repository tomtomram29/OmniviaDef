import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { Invoice, Client, PaymentMethod } from '../../types';
import {
  Receipt, Plus, Search, DollarSign, CheckCircle2, Clock,
  AlertCircle, CreditCard, X, Check, ArrowRight
} from 'lucide-react';

export const InvoicesPage: React.FC = () => {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewFilter, setViewFilter] = useState<'all' | 'receivables' | 'paid'>('receivables');
  const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState<Invoice | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Payment modal state
  const [payAmount, setPayAmount] = useState<string>('0');
  const [payDate, setPayDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [payNotes, setPayNotes] = useState('Bonifico ricevuto su conto corrente aziendale');
  const [payError, setPayError] = useState<string | null>(null);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // New Invoice State
  const [newClientId, setNewClientId] = useState('');
  const [newDescription, setNewDescription] = useState('Servizi di consulenza e fornitura');
  const [newAmount, setNewAmount] = useState<number>(1000);
  const [newDueDate, setNewDueDate] = useState<string>(
    new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]
  );

  const [statsTotals, setStatsTotals] = useState<{
    totalBilled: number;
    totalPaid: number;
    totalRemaining: number;
  } | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [inv, c, stats] = await Promise.all([
        api.invoices.getAll({ limit: 500 }),
        api.clients.getAll({ limit: 500 }),
        api.invoices.getStats().catch(() => null),
      ]);
      const invoicesList = Array.isArray(inv) ? inv : (inv.invoices || []);
      const clientsList = Array.isArray(c) ? c : (c.clients || []);
      setInvoices(invoicesList);
      setClients(clientsList);
      if (stats && typeof (stats as any).totalBilled !== 'undefined') {
        setStatsTotals({
          totalBilled: Number((stats as any).totalBilled || 0),
          totalPaid: Number((stats as any).totalPaid || 0),
          totalRemaining: Number((stats as any).totalRemaining || 0),
        });
      } else {
        setStatsTotals(null);
      }
      if (clientsList.length > 0 && !newClientId) setNewClientId(clientsList[0].id);
    } catch (e) {
      console.error(e);
    }
  };

  const handleOpenPayment = (inv: Invoice) => {
    setSelectedInvoiceForPayment(inv);
    setPayAmount(toAmount(inv.remainingAmount).toFixed(2));
    setPayDate(new Date().toISOString().split('T')[0]);
    setPayMethod('BANK_TRANSFER');
    setPayNotes('');
    setPayError(null);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoiceForPayment) return;
    setPayError(null);
    const parsedPayAmount = Number(String(payAmount).replace(',', '.'));
    if (!Number.isFinite(parsedPayAmount) || parsedPayAmount <= 0) {
      setPayError('Inserisci un importo valido maggiore di zero.');
      return;
    }
    setSubmittingPayment(true);
    try {
      await api.invoices.addPayment(selectedInvoiceForPayment.id, {
        amount: parsedPayAmount,
        method: payMethod,
        paidAt: payDate ? new Date(payDate).toISOString() : new Date().toISOString(),
        notes: payNotes,
      });
      setSelectedInvoiceForPayment(null);
      await loadData();
    } catch (err: any) {
      setPayError(err?.message || 'Errore durante la registrazione dell\'incasso.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const vat = Math.round(newAmount * 0.22 * 100) / 100;
    const total = Math.round((newAmount + vat) * 100) / 100;
    try {
      await api.invoices.create({
        clientId: newClientId,
        status: 'ISSUED',
        subtotal: newAmount,
        taxable: newAmount,
        vatAmount: vat,
        total,
        dueDate: new Date(newDueDate).toISOString(),
        items: [
          {
            itemType: 'SERVICE',
            description: newDescription,
            quantity: 1,
            unitPrice: newAmount,
            discount: 0,
            vatRate: 22,
            subtotal: newAmount,
            vatAmount: vat,
            total,
          },
        ],
      });
      setShowCreateModal(false);
      await loadData();
    } catch (err: any) {
      setCreateError(err?.message || 'Errore durante l\'emissione della fattura.');
    }
  };

  const handleIssueDraft = async (invoiceId: string) => {
    try {
      await api.invoices.update(invoiceId, { status: 'ISSUED' });
      await loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const roundCurrency = (val: number) => Math.round((val + Number.EPSILON) * 100) / 100;
  const toAmount = (val: unknown): number => {
    const n = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(n) ? n : 0;
  };
  const activeInvoices = invoices.filter((i) => i.status !== 'DRAFT' && i.status !== 'CANCELLED');
  const computedIssued = roundCurrency(activeInvoices.reduce((s, i) => s + toAmount(i.total), 0));
  const computedCollected = roundCurrency(activeInvoices.reduce((s, i) => s + toAmount(i.paidAmount), 0));
  const computedOutstanding = roundCurrency(activeInvoices.reduce((s, i) => s + toAmount(i.remainingAmount), 0));
  const totalIssued = statsTotals ? roundCurrency(statsTotals.totalBilled) : computedIssued;
  const totalCollected = statsTotals ? roundCurrency(statsTotals.totalPaid) : computedCollected;
  const totalOutstanding = statsTotals ? roundCurrency(statsTotals.totalRemaining) : computedOutstanding;

  const formatEur = (val: number) =>
    toAmount(val).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'PAID': return 'Pagata';
      case 'PARTIALLY_PAID': return 'Parzialmente pagata';
      case 'ISSUED':
      case 'DUE': return 'Non pagata';
      case 'OVERDUE': return 'Scaduta';
      case 'DRAFT': return 'Bozza';
      case 'CANCELLED': return 'Annullata';
      default: return status;
    }
  };

  const filtered = invoices.filter((i) => {
    const matchesSearch =
      i.number.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (i.client?.businessName && i.client.businessName.toLowerCase().includes(searchTerm.toLowerCase()));
    if (!matchesSearch) return false;
    if (viewFilter === 'receivables') {
      return i.status !== 'DRAFT' && i.status !== 'PAID' && i.status !== 'CANCELLED' && Number(i.remainingAmount || 0) > 0;
    }
    if (viewFilter === 'paid') {
      return i.status === 'PAID';
    }
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '4px' }}>Fatturazione & Gestione Incassi</h1>
          <p style={{ fontSize: '0.85rem' }}>Emetti documenti fiscali, controlla lo stato dei crediti e registra i pagamenti</p>
        </div>

        <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
          <Plus size={16} />
          <span>Emetti Nuova Fattura</span>
        </button>
      </div>

      {/* Toolbar */}
      <div className="card" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: 'rgba(15, 23, 42, 0.8)', padding: '8px 14px', borderRadius: 'var(--radius-md)', border: '1px solid rgba(255, 255, 255, 0.08)', width: '320px' }}>
          <Search size={16} color="#64748b" />
          <input
            type="text"
            placeholder="Cerca fattura per numero o cliente..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ background: 'transparent', border: 'none', outline: 'none', color: '#ffffff', width: '100%', fontSize: '0.85rem' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${viewFilter === 'receivables' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setViewFilter('receivables')}
          >
            Crediti da riscuotere
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewFilter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setViewFilter('all')}
          >
            Storico fatture ({invoices.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewFilter === 'paid' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setViewFilter('paid')}
          >
            Saldate
          </button>
        </div>

        <div style={{ display: 'flex', gap: '20px', fontSize: '0.85rem', flexWrap: 'wrap' }}>
          <div>Totale Emesso: <strong style={{ color: '#ffffff' }}>€{formatEur(totalIssued)}</strong></div>
          <div>Incassato: <strong style={{ color: '#10b981' }}>€{formatEur(totalCollected)}</strong></div>
          <div>Crediti Residui: <strong style={{ color: '#f59e0b' }}>€{formatEur(totalOutstanding)}</strong></div>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>Numero Documento</th>
              <th>Cliente</th>
              <th>Data Emissione / Scadenza</th>
              <th>Stato Pagamento</th>
              <th>Importo Totale</th>
              <th>Incassato</th>
              <th>Residuo da Pagare</th>
              <th>Azioni</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '36px', color: '#64748b' }}>
                  Nessuna fattura registrata.
                </td>
              </tr>
            ) : (
              filtered.map((inv) => (
                <tr key={inv.id}>
                  <td>
                    <span style={{ fontWeight: 700, color: '#38bdf8', fontFamily: 'var(--font-mono)' }}>
                      {inv.number}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, color: '#f8fafc' }}>
                      {inv.client?.businessName || (inv.client ? `${inv.client.firstName} ${inv.client.lastName}` : 'Cliente')}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: '0.8rem', color: '#ffffff' }}>{new Date(inv.issueDate).toLocaleDateString('it-IT')}</div>
                    {inv.dueDate && (
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color:
                            inv.status === 'OVERDUE' ||
                            (inv.status !== 'PAID' &&
                              inv.status !== 'CANCELLED' &&
                              inv.status !== 'DRAFT' &&
                              new Date(inv.dueDate) < new Date())
                              ? '#ef4444'
                              : '#64748b',
                        }}
                      >
                        Scadenza: {new Date(inv.dueDate).toLocaleDateString('it-IT')}
                      </div>
                    )}
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        inv.status === 'PAID'
                          ? 'badge-success'
                          : inv.status === 'PARTIALLY_PAID'
                          ? 'badge-warning'
                          : inv.status === 'OVERDUE'
                          ? 'badge-danger'
                          : 'badge-primary'
                      }`}
                    >
                      {getStatusLabel(inv.status)}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 700, color: '#ffffff' }}>
                      €{formatEur(Number(inv.total))}
                    </div>
                  </td>
                  <td>
                    <div style={{ color: '#10b981', fontWeight: 600 }}>
                      €{formatEur(Number(inv.paidAmount))}
                    </div>
                  </td>
                  <td>
                    <div style={{ color: Number(inv.remainingAmount) > 0 ? '#fbbf24' : '#64748b', fontWeight: 600 }}>
                      €{formatEur(Number(inv.remainingAmount))}
                    </div>
                  </td>
                  <td>
                    {inv.status === 'DRAFT' ? (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleIssueDraft(inv.id)}
                      >
                        <ArrowRight size={13} />
                        Emetti
                      </button>
                    ) : inv.status !== 'PAID' && inv.status !== 'CANCELLED' ? (
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => handleOpenPayment(inv)}
                      >
                        <DollarSign size={13} />
                        Registra Incasso
                      </button>
                    ) : inv.status === 'PAID' ? (
                      <span style={{ fontSize: '0.8rem', color: '#10b981', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <CheckCircle2 size={14} /> Saldata
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Annullata</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Payment Registration Modal */}
      {selectedInvoiceForPayment && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '520px' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Registra Pagamento per {selectedInvoiceForPayment.number}</h3>
              <button className="btn-icon" onClick={() => setSelectedInvoiceForPayment(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRecordPayment}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {payError && (
                  <div style={{ padding: '10px 14px', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#f87171', fontSize: '0.85rem' }}>
                    {payError}
                  </div>
                )}

                <div style={{ padding: '14px', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(99, 102, 241, 0.1)', border: '1px solid rgba(99, 102, 241, 0.2)' }}>
                  <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Importo Totale Fattura: <strong>€{formatEur(Number(selectedInvoiceForPayment.total))}</strong></div>
                  <div style={{ fontSize: '1rem', color: '#ffffff', fontWeight: 700, marginTop: '4px' }}>
                    Residuo attuale da incassare: <span style={{ color: '#fbbf24' }}>€{formatEur(Number(selectedInvoiceForPayment.remainingAmount))}</span>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">Importo Incassato (€)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={toAmount(selectedInvoiceForPayment.remainingAmount)}
                      className="form-control"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Data Incasso</label>
                    <input
                      type="date"
                      className="form-control"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Metodo di Pagamento</label>
                  <select
                    className="form-control"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  >
                    <option value="BANK_TRANSFER">Bonifico Bancario</option>
                    <option value="CREDIT_CARD">Carta di Credito</option>
                    <option value="PAYPAL">PayPal</option>
                    <option value="CASH">Contanti</option>
                    <option value="CHECK">Assegno</option>
                    <option value="OTHER">Altro</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Note / Riferimento Accredito</label>
                  <textarea
                    className="form-control"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    placeholder="Es. CRO bonifico, estremi di pagamento..."
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setSelectedInvoiceForPayment(null)} disabled={submittingPayment}>
                  Annulla
                </button>
                <button type="submit" className="btn btn-primary" disabled={submittingPayment}>
                  <Check size={16} /> {submittingPayment ? 'Salvataggio...' : 'Conferma Incasso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Invoice Modal */}
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '600px' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Emetti Nuova Fattura</h3>
              <button className="btn-icon" onClick={() => setShowCreateModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateInvoice}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {createError && (
                  <div style={{ padding: '10px 14px', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#f87171', fontSize: '0.85rem' }}>
                    {createError}
                  </div>
                )}
                <div className="form-group">
                  <label className="form-label">Cliente Intestatario</label>
                  <select
                    className="form-control"
                    value={newClientId}
                    onChange={(e) => setNewClientId(e.target.value)}
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.type === 'COMPANY' ? c.businessName : `${c.firstName} ${c.lastName}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Descrizione Prestazione Principale</label>
                  <input
                    type="text"
                    className="form-control"
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    required
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">Imponibile Netto (€)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control"
                      value={newAmount}
                      onChange={(e) => setNewAmount(parseFloat(e.target.value) || 0)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Data Scadenza Pagamento</label>
                    <input
                      type="date"
                      className="form-control"
                      value={newDueDate}
                      onChange={(e) => setNewDueDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div style={{ padding: '12px', backgroundColor: 'rgba(255, 255, 255, 0.03)', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>IVA 22%: <strong>€{(newAmount * 0.22).toFixed(2)}</strong></div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#ffffff', marginTop: '4px' }}>
                    Totale Fattura: €{(newAmount * 1.22).toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>
                  Annulla
                </button>
                <button type="submit" className="btn btn-primary">
                  <Check size={16} /> Emetti Fattura
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
