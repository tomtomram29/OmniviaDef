import React, { useState, useEffect } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { subscribeApiAlerts, ApiAlert } from '../../services/api';
import { AlertTriangle, X } from 'lucide-react';

interface LayoutProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  children: React.ReactNode;
  onQuickAction?: (action: 'quote' | 'invoice' | 'task' | 'client') => void;
}

export const Layout: React.FC<LayoutProps> = ({
  currentTab,
  onSelectTab,
  children,
  onQuickAction,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [apiAlert, setApiAlert] = useState<ApiAlert | null>(null);

  useEffect(() => {
    return subscribeApiAlerts((alert) => {
      setApiAlert(alert);
    });
  }, []);

  return (
    <div style={{ display: 'flex', width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <Sidebar
        currentTab={currentTab}
        onSelectTab={onSelectTab}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed(!collapsed)}
      />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
        <Header currentTab={currentTab} onOpenQuickAction={onQuickAction} />
        {apiAlert && (
          <div
            style={{
              backgroundColor: apiAlert.type === 'rate_limit' ? 'rgba(245, 158, 11, 0.14)' : 'rgba(239, 68, 68, 0.14)',
              borderBottom: `1px solid ${apiAlert.type === 'rate_limit' ? 'rgba(245, 158, 11, 0.35)' : 'rgba(239, 68, 68, 0.35)'}`,
              color: apiAlert.type === 'rate_limit' ? '#fbbf24' : '#f87171',
              padding: '10px 28px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              fontSize: '0.85rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertTriangle size={16} />
              <span>{apiAlert.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setApiAlert(null)}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '2px' }}
              aria-label="Chiudi avviso"
            >
              <X size={16} />
            </button>
          </div>
        )}
        <main
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '28px',
            backgroundColor: 'var(--bg-main)',
          }}
        >
          {children}
        </main>
      </div>
    </div>
  );
};
