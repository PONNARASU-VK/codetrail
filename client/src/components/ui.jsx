// Small reusable building blocks used across the app.
import { useEffect, useRef, useState, createContext, useContext, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import { useCountUp } from '../hooks/useCountUp.js';

export function Avatar({ avatarKey = 'avatar-1', name = '?', size = 40 }) {
  const n = avatarKey.replace('avatar-', '');
  return (
    <span className={`avatar av-${n}`} style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Counter({ value, suffix = '' }) {
  const v = useCountUp(value);
  return <span>{v.toLocaleString('en-IN')}{suffix}</span>;
}

// A card with a soft light that follows the mouse (pure CSS variables, very cheap).
export function SpotlightCard({ children, className = '', as: Tag = 'div', ...rest }) {
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return <Tag className={`card spotlight ${className}`} onPointerMove={onMove} {...rest}>{children}</Tag>;
}

export const Skeleton = ({ h = 20, w = '100%', r = 10, className = '' }) =>
  <span className={`skeleton ${className}`} style={{ height: h, width: w, borderRadius: r }} aria-hidden="true" />;

export function ErrorState({ error, onRetry }) {
  return (
    <div className="state error-state" role="alert">
      <p>{error?.message || 'Something went wrong.'}</p>
      {onRetry && <button className="btn ghost" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export const EmptyState = ({ title, children }) =>
  <div className="state"><h3>{title}</h3>{children && <p className="muted">{children}</p>}</div>;

export const DifficultyBadge = ({ level }) =>
  <span className={`badge diff-${level.toLowerCase()}`}>{level}</span>;

const STATUS_LABEL = { solved: 'Solved', attempted: 'Attempted', revisit: 'Revisit' };
export const StatusPill = ({ status }) => status
  ? <span className={`pill st-${status}`}>{status === 'solved' && <Icon name="check" size={12} />}{STATUS_LABEL[status]}</span>
  : null;

export function Pagination({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Pagination">
      <button className="btn ghost sm" disabled={page <= 1} onClick={() => onChange(page - 1)}><Icon name="left" size={16} /> Prev</button>
      <span className="muted">Page {page} of {totalPages}</span>
      <button className="btn ghost sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next <Icon name="right" size={16} /></button>
    </nav>
  );
}

export function Modal({ title, onClose, children, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector('input, select, textarea, button:not(.modal-close)')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, [onClose]);
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn modal-close" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </header>
        {children}
      </div>
    </div>, document.body);
}

export function ConfirmModal({ title, message, confirmLabel = 'Delete', onConfirm, onClose, busy }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="muted">{message}</p>
      <div className="row end gap">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn danger" onClick={onConfirm} disabled={busy}>{busy ? 'Working…' : confirmLabel}</button>
      </div>
    </Modal>
  );
}

// ---- Toasts (small messages in the corner) ----
const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, type = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-3), { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.type}`}>{t.message}</div>)}
      </div>
    </ToastContext.Provider>
  );
}

// Celebration: glowing badge pop-up with a few CSS sparkles
export function AchievementModal({ achievements, onClose }) {
  return (
    <Modal title="Achievement unlocked!" onClose={onClose}>
      <div className="celebrate">
        {achievements.map((a) => (
          <div key={a.code} className="celebrate-badge">
            <div className="sparkles" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>
            <div className="badge-orb"><Icon name="trophy" size={34} /></div>
            <h3>{a.name}</h3>
            <p className="muted">{a.description}</p>
          </div>
        ))}
      </div>
      <div className="row end"><button className="btn primary" onClick={onClose}>Awesome</button></div>
    </Modal>
  );
}
