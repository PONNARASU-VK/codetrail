import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Icon from './Icon.jsx';
import { Avatar, Skeleton } from './ui.jsx';

export function Brand({ to = '/' }) {
  return (
    <Link to={to} className="brand" aria-label="CodeTrail home">
      <span className="brand-mark"><Icon name="code" size={20} /></span>
      <span className="name">Code<span className="grad-text">Trail</span></span>
    </Link>
  );
}

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/roadmap', label: 'Problems', icon: 'code' },
  { to: '/learning-roadmap', label: 'Roadmap', icon: 'map' },
  { to: '/leaderboard', label: 'Leaderboard', icon: 'trophy' },
  { to: '/profile', label: 'My Profile', icon: 'user' },
];

function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [location.pathname]);   // close the mobile menu after navigating

  const items = user.role === 'admin' ? [...NAV, { to: '/admin', label: 'Admin', icon: 'shield' }] : NAV;
  const signOut = async () => { await logout(); navigate('/'); };

  return (
    <div className={`app ${collapsed ? 'collapsed' : ''} ${drawer ? 'drawer-open' : ''}`}>
      {drawer && <div className="scrim" onClick={() => setDrawer(false)} />}
      <aside className="sidebar" aria-label="Main navigation">
        <Brand to="/dashboard" />
        <nav className="nav">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} title={i.label}>
              <Icon name={i.icon} /><span className="label-text">{i.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button className="nav-link collapse-btn" onClick={() => setCollapsed((c) => !c)} aria-label="Collapse sidebar" style={{ display: 'flex' }}>
            <Icon name={collapsed ? 'right' : 'left'} /><span className="label-text">Collapse</span>
          </button>
          <div className="user-chip">
            <Avatar avatarKey={user.avatarKey} name={user.username} size={34} />
            <div style={{ minWidth: 0 }}><b>{user.username}</b><span className="faint" style={{ fontSize: 12 }}>{user.role === 'admin' ? 'Administrator' : 'Developer'}</span></div>
          </div>
          <div className="nav"><button className="nav-link" onClick={signOut}><Icon name="logout" /><span className="label-text">Log out</span></button></div>
        </div>
      </aside>
      <div style={{ minWidth: 0 }}>
        <div className="mobile-bar">
          <Brand to="/dashboard" />
          <button className="icon-btn" onClick={() => setDrawer(true)} aria-label="Open menu"><Icon name="menu" /></button>
        </div>
        <main className="main"><div className="main-inner"><div key={location.pathname} className="page-enter"><Outlet /></div></div></main>
      </div>
    </div>
  );
}

function PublicShell() {
  const location = useLocation();
  return (
    <>
      <header className="topnav">
        <div className="topnav-inner">
          <Brand />
          <div className="links">
            <Link className="plain hide-sm" to="/leaderboard">Leaderboard</Link>
            <Link className="plain" to="/login">Log in</Link>
            <Link className="btn primary sm" to="/register">Sign up</Link>
          </div>
        </div>
      </header>
      <main className="main"><div className="main-inner"><div key={location.pathname} className="page-enter"><Outlet /></div></div></main>
    </>
  );
}

// Logged-in visitors get the sidebar layout, guests get the simple top bar.
export function ShellLayout() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="main"><Skeleton h={300} r={16} /></div>;
  return user ? <AppShell /> : <PublicShell />;
}

export function Protected({ children, admin = false }) {
  const { user, ready, expired } = useAuth();
  const location = useLocation();
  if (!ready) return <Skeleton h={300} r={16} />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname, expired }} />;
  if (admin && user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return children;
}
