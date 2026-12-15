import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Icon from '../components/Icon.jsx';
import { Brand } from '../components/Layout.jsx';

function PasswordInput({ id, value, onChange, invalid, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw-wrap">
      <input id={id} type={show ? 'text' : 'password'} value={value} onChange={onChange} aria-invalid={invalid} autoComplete={autoComplete} required />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
    </div>
  );
}

function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="auth-wrap">
      <div className="auth-panel">
        <div className="auth-card lc-card page-enter" style={{ animationName: 'spinAngle, fadeUp', animationDuration: '7s, .5s', animationIterationCount: 'infinite, 1' }}>
          <Brand />
          <div><h1 style={{ fontSize: '1.7rem' }}>{title}</h1><p className="muted" style={{ marginTop: 6 }}>{subtitle}</p></div>
          {children}
          <p className="muted" style={{ textAlign: 'center' }}>{footer}</p>
        </div>
      </div>
      <aside className="auth-art" aria-hidden="true">
        <h2>Your DSA journey, <span className="grad-text">one problem a day.</span></h2>
        <ul className="plain">
          {['Track solved, attempted and revisit problems', 'Keep your daily streak alive', 'Earn XP and unlock achievements', 'Climb the weekly leaderboard'].map((t) => (
            <li key={t}><Icon name="check" size={18} />{t}</li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

export function Login() {
  const { user, login, expired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/dashboard" replace />;
  const from = location.state?.from || '/dashboard';

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await login(form.identifier, form.password); navigate(from, { replace: true }); }
    catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <AuthLayout title="Welcome back" subtitle="Log in to continue your streak." footer={<>New here? <Link to="/register" className="grad-text">Create an account</Link></>}>
      {(expired || location.state?.expired) && <div className="notice info" role="status">Your session expired. Please log in again.</div>}
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field"><label htmlFor="identifier">Email or username</label>
          <input id="identifier" value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} autoComplete="username" required autoFocus /></div>
        <div className="field"><label htmlFor="password">Password</label>
          <PasswordInput id="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" /></div>
        {error && <div className="field-error" role="alert">{error}</div>}
        <button className="btn primary block" disabled={busy || !form.identifier || !form.password}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
    </AuthLayout>
  );
}

export function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/dashboard" replace />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({});
    try { await register(form); navigate('/dashboard', { replace: true }); }
    catch (err) { setErrors({ [err.field || 'form']: err.message }); setBusy(false); }
  };
  return (
    <AuthLayout title="Create your account" subtitle="Free forever. No credit card." footer={<>Already have an account? <Link to="/login" className="grad-text">Log in</Link></>}>
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field"><label htmlFor="username">Username</label>
          <input id="username" value={form.username} onChange={set('username')} aria-invalid={!!errors.username} autoComplete="username" autoFocus required />
          {errors.username ? <span className="field-error">{errors.username}</span> : <span className="hint">3-30 characters: letters, numbers, underscore</span>}</div>
        <div className="field"><label htmlFor="email">Email</label>
          <input id="email" type="email" value={form.email} onChange={set('email')} aria-invalid={!!errors.email} autoComplete="email" required />
          {errors.email ? <span className="field-error">{errors.email}</span> : <span className="hint">Kept private. Never shown on your profile.</span>}</div>
        <div className="field"><label htmlFor="password">Password</label>
          <PasswordInput id="password" value={form.password} onChange={set('password')} invalid={!!errors.password} autoComplete="new-password" />
          {errors.password ? <span className="field-error">{errors.password}</span> : <span className="hint">At least 8 characters with a letter and a number</span>}</div>
        {errors.form && <div className="field-error" role="alert">{errors.form}</div>}
        <button className="btn primary block" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
    </AuthLayout>
  );
}
