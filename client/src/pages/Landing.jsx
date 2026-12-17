import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Icon from '../components/Icon.jsx';
import { Brand } from '../components/Layout.jsx';
import { Counter, SpotlightCard } from '../components/ui.jsx';

const FEATURES = [
  ['map', 'Interactive DSA Roadmap', 'Master 250 curated problems across 18 topics with an interactive roadmap. Explore Easy, Medium and Hard challenges, track your progress and strengthen your problem-solving skills.'],
  ['flame', 'Streaks that mean something', 'One new solve a day keeps your streak alive. Re-saving old problems never inflates it.'],
  ['bolt', 'XP and achievements', 'Earn XP by difficulty and unlock eight badges, from Problem Explorer to Grandmaster.'],
  ['trophy', 'Leaderboards', 'Daily, weekly, monthly and all-time rankings. Compete with other developers.'],
  ['edit', 'Notes that help you revise', 'Save your approach, techniques, complexities and notes for every problem.'],
  ['shield', 'Private by default', 'Your profile is hidden until you decide to share it, and your email is never shown.'],
];

export default function Landing() {
  const { user, ready } = useAuth();
  if (ready && user) return <Navigate to="/dashboard" replace />;
  return (
    <div>
      <header className="topnav">
        <div className="topnav-inner">
          <Brand />
          <div className="links">
            <Link className="plain hide-sm" to="/leaderboard">Leaderboard</Link>
            <Link className="plain" to="/login">Log in</Link>
            <Link className="btn primary sm" to="/register">Get started</Link>
          </div>
        </div>
      </header>

      <div className="landing-wrap">
        <section className="hero page-enter">
          <span className="eyebrow"><i /> Built for developers preparing for interviews</span>
          <h1>Track every DSA problem. <span className="grad-text">Build the habit.</span></h1>
          <p className="lead">Solve on LeetCode or GeeksforGeeks, then log it in CodeTrail. Keep your streak, earn XP, revise from your own notes and see how you rank.</p>
          <div className="hero-actions">
            <Link className="btn primary lg" to="/register">Start tracking free</Link>
            <Link className="btn ghost lg" to="/leaderboard">View leaderboard</Link>
          </div>

          <div className="card preview" aria-label="Example of the CodeTrail dashboard">
            <span className="preview-label">Sample preview</span>
            <div className="grid stats">
              {[['Solved', 87, 'check'], ['XP', 1840, 'bolt'], ['Streak', 12, 'flame'], ['Best streak', 30, 'star']].map(([l, v, i]) => (
                <div key={l} className="stat"><div className="stat-top"><span>{l}</span><span className="stat-icon"><Icon name={i} size={16} /></span></div><div className="stat-value"><Counter value={v} /></div></div>
              ))}
            </div>
            <div className="bars" style={{ marginTop: 20 }}>
              {[['Arrays', 82, ''], ['Dynamic Programming', 45, ''], ['Graphs', 60, '']].map(([l, p]) => (
                <div className="bar-row" key={l}><div className="bar-label"><span>{l}</span><span className="muted">{p}%</span></div><div className="bar-track"><div className="bar-fill" style={{ width: `${p}%` }} /></div></div>
              ))}
            </div>
          </div>
        </section>

        <section className="section">
          <div className="section-title"><h2>Everything you need to stay consistent</h2><p>No clutter. Just the tools that make daily practice stick.</p></div>
          <div className="grid three">
            {FEATURES.map(([icon, title, text]) => (
              <SpotlightCard key={title} className="feature lift">
                <span className="stat-icon"><Icon name={icon} size={20} /></span><h3>{title}</h3><p className="muted">{text}</p>
              </SpotlightCard>
            ))}
          </div>
        </section>

        <section className="section">
          <div className="section-title"><h2>How it works</h2></div>
          <div className="grid three steps">
            {[['Pick a problem', 'Browse the roadmap by topic or difficulty and open it on its original platform.'],
              ['Solve it, then log it', 'Mark it solved, attempted or to revisit, with your approach and notes.'],
              ['Watch your progress grow', 'Streaks, XP, badges and your rank update automatically.']].map(([t, p]) => (
              <div className="card step" key={t}><h3>{t}</h3><p className="muted" style={{ marginTop: 6 }}>{p}</p></div>
            ))}
          </div>
        </section>

        <section className="section">
          <div className="lc-card" style={{ maxWidth: 760, margin: '0 auto', width: '100%' }}>
            <div className="lc-top"><span className="lc-logo"><Icon name="code" size={24} /></span><div><b>Show off your LeetCode profile</b><span className="url">Link it on your CodeTrail profile</span></div></div>
            <p className="muted">Add your LeetCode profile link and choose whether it appears on your public profile. CodeTrail only stores the link you give it. It does not import your LeetCode stats.</p>
          </div>
        </section>

        <section className="card cta">
          <h2 style={{ fontSize: 'clamp(1.5rem,3vw,2.1rem)' }}>Ready to start your trail?</h2>
          <p className="muted">Create a free account in under a minute.</p>
          <Link className="btn primary lg" to="/register">Create my account</Link>
        </section>
        <footer className="footer"><span>© {new Date().getFullYear()} CodeTrail</span><span>Built with PostgreSQL, Express, React and Node.js</span></footer>
      </div>
    </div>
  );
}
