import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Task, TaskPriority, TaskStatus, Client } from '../../types';
import {
  ChevronLeft, ChevronRight, Plus, Clock, X, Check, Edit2
} from 'lucide-react';

export const CalendarPage: React.FC = () => {
  const { user } = useAuth();
  const userRole = user?.companyRole || user?.role || 'EMPLOYEE';
  const isStaff = userRole === 'EMPLOYEE' || (userRole as string) === 'STAFF';

  const [tasks, setTasks] = useState<Task[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<number | null>(new Date().getDate());
  const [showModal, setShowModal] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [formData, setFormData] = useState<{
    title: string;
    description: string;
    dueDate: string;
    status: TaskStatus;
    priority: TaskPriority;
    clientId: string;
    notes: string;
  }>({
    title: '',
    description: '',
    dueDate: '',
    status: 'TODO',
    priority: 'MEDIUM',
    clientId: '',
    notes: '',
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [t, c] = await Promise.all([
        api.tasks.getAll({ limit: 500 }),
        api.clients.getAll({ limit: 500 }),
      ]);
      const taskList = Array.isArray(t) ? t : (t.tasks || []);
      setTasks(taskList);
      setClients(Array.isArray(c) ? c : (c.clients || []));
    } catch (err) {
      console.error(err);
    }
  };

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const monthNames = [
    'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
    'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
  ];

  const firstDayOfWeek = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
    setSelectedDay(1);
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
    setSelectedDay(1);
  };

  const formatLocalDateInput = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const handleOpenCreate = (day?: number) => {
    if (isStaff) return;
    const targetDay = day || selectedDay || new Date().getDate();
    const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
    setEditingTaskId(null);
    setErrorMsg(null);
    setFormData({
      title: '',
      description: '',
      dueDate: dStr,
      status: 'TODO',
      priority: 'MEDIUM',
      clientId: '',
      notes: '',
    });
    setShowModal(true);
  };

  const handleOpenEdit = (task: Task) => {
    setEditingTaskId(task.id);
    setErrorMsg(null);
    setFormData({
      title: task.title,
      description: task.description || '',
      dueDate: task.dueDate ? formatLocalDateInput(new Date(task.dueDate)) : '',
      status: task.status,
      priority: task.priority,
      clientId: task.clientId || '',
      notes: task.notes || '',
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const payload: Partial<Task> = isStaff
      ? {
          status: formData.status,
          notes: formData.notes,
        }
      : {
          title: formData.title,
          description: formData.description || undefined,
          status: formData.status,
          priority: formData.priority,
          clientId: formData.clientId ? formData.clientId : null,
          dueDate: formData.dueDate ? new Date(`${formData.dueDate}T12:00:00`).toISOString() : null,
          notes: formData.notes || undefined,
        };

    try {
      if (editingTaskId) {
        await api.tasks.update(editingTaskId, payload);
      } else {
        await api.tasks.create(payload);
      }
      setShowModal(false);
      setEditingTaskId(null);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Errore durante il salvataggio dell\'attività.');
    }
  };

  const handleStatusChange = async (taskId: string, newStatus: TaskStatus) => {
    setErrorMsg(null);
    try {
      await api.tasks.update(taskId, { status: newStatus });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t)));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossibile aggiornare lo stato dell\'attività.');
    }
  };

  const getTaskColor = (task: Task) => {
    if (task.status === 'COMPLETED') return '#10b981';
    if (task.status === 'OVERDUE') return '#ef4444';
    if (task.status === 'IN_PROGRESS') return '#818cf8';
    if (task.priority === 'URGENT' || task.priority === 'HIGH') return '#f59e0b';
    return '#6366f1';
  };

  const getStatusLabel = (status: TaskStatus) => {
    switch (status) {
      case 'TODO': return 'Da Fare';
      case 'IN_PROGRESS': return 'In Corso';
      case 'COMPLETED': return 'Completata';
      case 'OVERDUE': return 'Scaduta';
    }
  };

  const getTasksForDay = (d: number) => {
    return tasks.filter((t) => {
      if (!t.dueDate) return false;
      const date = new Date(t.dueDate);
      return date.getFullYear() === year && date.getMonth() === month && date.getDate() === d;
    });
  };

  const selectedDayTasks = selectedDay ? getTasksForDay(selectedDay) : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '4px' }}>Calendario Attività</h1>
          <p style={{ fontSize: '0.85rem' }}>Visualizzazione a calendario sincronizzata in tempo reale con la Kanban Board</p>
        </div>

        {!isStaff && (
          <button className="btn btn-primary" onClick={() => handleOpenCreate()}>
            <Plus size={16} />
            <span>Nuova Attività</span>
          </button>
        )}
      </div>

      {errorMsg && !showModal && (
        <div style={{ padding: '10px 14px', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#f87171', fontSize: '0.85rem' }}>
          {errorMsg}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '22px' }}>
        {/* Calendar Grid Card */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-display)', margin: 0 }}>
              {monthNames[month]} {year}
            </h2>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button className="btn btn-secondary btn-sm" onClick={handlePrevMonth}>
                <ChevronLeft size={16} />
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => { setCurrentDate(new Date()); setSelectedDay(new Date().getDate()); }}>
                Oggi
              </button>
              <button className="btn btn-secondary btn-sm" onClick={handleNextMonth}>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', textAlign: 'center', fontWeight: 700, fontSize: '0.78rem', color: '#64748b' }}>
            {['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM'].map((d) => (
              <div key={d} style={{ padding: '8px 0' }}>{d}</div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
            {Array.from({ length: firstDayOfWeek }).map((_, i) => (
              <div key={`empty-${i}`} style={{ height: '78px', borderRadius: 'var(--radius-sm)', opacity: 0.2 }} />
            ))}

            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dayTasks = getTasksForDay(dayNum);
              const isSelected = selectedDay === dayNum;
              const isToday =
                new Date().getDate() === dayNum &&
                new Date().getMonth() === month &&
                new Date().getFullYear() === year;

              return (
                <div
                  key={dayNum}
                  onClick={() => setSelectedDay(dayNum)}
                  style={{
                    height: '78px',
                    borderRadius: 'var(--radius-md)',
                    border: isSelected
                      ? '1px solid #6366f1'
                      : isToday
                      ? '1px solid rgba(16, 185, 129, 0.4)'
                      : '1px solid rgba(255, 255, 255, 0.05)',
                    backgroundColor: isSelected
                      ? 'rgba(99, 102, 241, 0.12)'
                      : isToday
                      ? 'rgba(16, 185, 129, 0.05)'
                      : 'rgba(255, 255, 255, 0.02)',
                    padding: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span
                      style={{
                        fontSize: '0.825rem',
                        fontWeight: isSelected || isToday ? 700 : 500,
                        color: isToday ? '#34d399' : isSelected ? '#ffffff' : '#94a3b8',
                      }}
                    >
                      {dayNum}
                    </span>
                    {dayTasks.length > 0 && (
                      <span className="badge badge-primary" style={{ fontSize: '0.6rem', padding: '1px 5px' }}>
                        {dayTasks.length}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', overflow: 'hidden' }}>
                    {dayTasks.slice(0, 2).map((t) => {
                      const color = getTaskColor(t);
                      return (
                        <div
                          key={t.id}
                          style={{
                            fontSize: '0.65rem',
                            padding: '2px 4px',
                            borderRadius: '3px',
                            backgroundColor: `${color}33`,
                            color,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            fontWeight: 600,
                            textDecoration: t.status === 'COMPLETED' ? 'line-through' : 'none',
                          }}
                        >
                          {t.title}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Day Agenda View */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.1rem', margin: 0 }}>
              Agenda: {selectedDay} {monthNames[month]} {year}
            </h3>
            {!isStaff && (
              <button className="btn btn-primary btn-sm" onClick={() => handleOpenCreate(selectedDay || undefined)}>
                <Plus size={14} /> Aggiungi
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, overflowY: 'auto' }}>
            {selectedDayTasks.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '36px 0', color: '#64748b', fontSize: '0.85rem' }}>
                Nessuna attività prevista per questo giorno.
              </div>
            ) : (
              selectedDayTasks.map((task) => {
                const color = getTaskColor(task);
                return (
                  <div
                    key={task.id}
                    style={{
                      padding: '14px',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'rgba(255, 255, 255, 0.03)',
                      borderLeft: `4px solid ${color}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#ffffff' }}>
                        {task.title}
                      </div>
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => handleOpenEdit(task)}
                        title="Modifica attività"
                        style={{ padding: '4px' }}
                      >
                        <Edit2 size={14} color="#94a3b8" />
                      </button>
                    </div>

                    {task.description && (
                      <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                        {task.description}
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: '#64748b' }}>
                        <Clock size={13} />
                        <span>{getStatusLabel(task.status)}</span>
                      </div>

                      <select
                        className="input-control"
                        style={{ padding: '4px 8px', fontSize: '0.75rem', width: '130px' }}
                        value={task.status}
                        onChange={(e) => handleStatusChange(task.id, e.target.value as TaskStatus)}
                      >
                        <option value="TODO">Da Fare</option>
                        <option value="IN_PROGRESS">In Corso</option>
                        <option value="COMPLETED">Completata</option>
                        <option value="OVERDUE">Scaduta</option>
                      </select>
                    </div>

                    {task.client && (
                      <div style={{ fontSize: '0.75rem', color: '#818cf8' }}>
                        Cliente: {task.client.businessName || `${task.client.firstName || ''} ${task.client.lastName || ''}`.trim()}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Modal create / edit task */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>{editingTaskId ? 'Modifica Attività' : 'Nuova Attività in Calendario'}</h3>
              <button className="btn-icon" onClick={() => setShowModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {errorMsg && (
                  <div style={{ padding: '10px 14px', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#f87171', fontSize: '0.85rem' }}>
                    {errorMsg}
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Titolo Attività</label>
                  <input
                    type="text"
                    className="form-control"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    required
                    disabled={isStaff}
                    placeholder="Es. Presentazione proposta commerciale"
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">Data di Scadenza</label>
                    <input
                      type="date"
                      className="form-control"
                      value={formData.dueDate}
                      onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                      required
                      disabled={isStaff}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Stato</label>
                    <select
                      className="form-control"
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value as TaskStatus })}
                    >
                      <option value="TODO">Da Fare</option>
                      <option value="IN_PROGRESS">In Corso</option>
                      <option value="COMPLETED">Completata</option>
                      <option value="OVERDUE">Scaduta</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">Priorità</label>
                    <select
                      className="form-control"
                      value={formData.priority}
                      onChange={(e) => setFormData({ ...formData, priority: e.target.value as TaskPriority })}
                      disabled={isStaff}
                    >
                      <option value="LOW">Bassa</option>
                      <option value="MEDIUM">Media</option>
                      <option value="HIGH">Alta</option>
                      <option value="URGENT">Urgente</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Cliente Associato</label>
                    <select
                      className="form-control"
                      value={formData.clientId}
                      onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
                      disabled={isStaff}
                    >
                      <option value="">Nessun cliente</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.type === 'COMPANY' ? c.businessName : `${c.firstName} ${c.lastName}`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Descrizione</label>
                  <textarea
                    className="form-control"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    disabled={isStaff}
                    placeholder="Dettagli operativi dell'attività..."
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Note operative</label>
                  <textarea
                    className="form-control"
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Aggiornamenti o annotazioni..."
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Annulla
                </button>
                <button type="submit" className="btn btn-primary">
                  <Check size={16} />
                  {editingTaskId ? 'Salva Modifiche' : 'Salva Attività'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
