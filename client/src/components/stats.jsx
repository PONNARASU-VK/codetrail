// The statistics display shared by the Dashboard, My Profile and public profiles.
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { Counter, DifficultyBadge, SpotlightCard, StatusPill } from './ui.jsx';
import { timeAgo } from '../api.js';

function StatCard({ icon, tone = '', label, value, sub }) {
  return (
    <SpotlightCard className="stat lift">
      <div className="stat-top"><span>{label}</span><span className={`stat-icon ${tone}`}><Icon name={icon} size={18} /></span></div>
      <div className="stat-value"><Counter value={value} /></div>
      <div className="stat-sub">{sub}</div>
    </SpotlightCard>
  );
}

export function Ring({ solved, total }) {
  const R = 60; const C = 2 * Math.PI * R;
  const pct = total ? solved / total : 0;
  return (
    <div className="ring" role="img" aria-label={`${solved} of ${total} problems solved`}>
      <svg width="150" height="150" viewBox="0 0 150 150">
        <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2563EB" /><stop offset=".55" stopColor="#8B5CF6" /><stop offset="1" stopColor="#EC4899" /></linearGradient></defs>
        <circle cx="75" cy="75" r={R} fill="none" stroke="rgba(148,163,184,.14)" strokeWidth="12" />
        {solved > 0 && <circle className="arc" cx="75" cy="75" r={R} fill="none" stroke="url(#ringGrad)" strokeWidth="12" strokeLinecap="round" style={{ '--len': pct * C }} />}
      </svg>
      <div className="ring-center"><b><Counter value={solved} /></b><span className="muted" style={{ fontSize: 12 }}>of {total}</span></div>
    </div>
  );
}

const Bar = ({ label, solved, total, tone = '' }) => (
  <div className="bar-row">
    <div className="bar-label"><span>{label}</span><span className="muted">{solved} / {total}</span></div>
    <div className="bar-track"><div className={`bar-fill ${tone}`} style={{ '--w': `${total ? Math.min(100, (solved / total) * 100) : 0}%`, width: `${total ? Math.min(100, (solved / total) * 100) : 0}%` }} /></div>
  </div>
);

// ---- Activity heatmap: last 365 days, columns = weeks ----
const utc = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const level = (n) => (n >= 5 ? 4 : n >= 3 ? 3 : n === 2 ? 2 : n === 1 ? 1 : 0);

export function Heatmap({ today, rows }) {
  const scroller = useRef(null);
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth; }, [today]);
  const counts = new Map(rows.map((r) => [r.date, r.count]));
  const end = utc(today);
  const start = end - 364 * 86400000;
  const pad = (new Date(start).getUTCDay() + 6) % 7;                 // week starts on Monday
  const cells = [];
  for (let i = 0; i < pad; i++) cells.push(<i key={`p${i}`} className="fut" />);
  for (let i = 0; i < 365; i++) {
    const date = iso(start + i * 86400000); const n = counts.get(date) ?? 0;
    const tip = `${n} solved · ${new Date(start + i * 86400000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}`;
    cells.push(<i key={date} className={`l${level(n)}`} data-tip={tip} aria-label={tip} />);
  }
  const active = rows.length;
  return (
    <>
      <div className="heat-scroll" ref={scroller}><div className="heat" role="img" aria-label={`Activity: ${active} active days in the last year`}>{cells}</div></div>
      <div className="heat-legend">Less <i /><i style={{ background: 'rgba(37,99,235,.55)' }} /><i style={{ background: 'rgba(99,102,241,.75)' }} /><i style={{ background: 'rgba(139,92,246,.9)' }} /><i style={{ background: 'var(--pink)' }} /> More</div>
    </>
  );
}

export function Achievements({ list }) {
  const earned = list.filter((a) => a.earnedAt).length;
  return (
    <>
      <p className="muted" style={{ marginTop: -8, marginBottom: 14 }}>{earned} of {list.length} unlocked</p>
      <div className="badges">
        {list.map((a) => (
          <div key={a.code} className={`ach ${a.earnedAt ? 'earned' : 'locked'}`} title={a.description}>
            <span className="orb"><Icon name={a.earnedAt ? 'trophy' : 'lock'} size={22} /></span>
            <b>{a.name}</b><small>{a.threshold} solved</small>
          </div>
        ))}
      </div>
    </>
  );
}

export function StatsView({ stats, linkProblems = true }) {
  const t = stats.totalByDifficulty;
  const topics = stats.topics.filter((x) => x.total > 0);
  const next = stats.achievements.find((a) => !a.earnedAt);
  return (
    <div className="stack-lg">
      <div className="grid stats stagger">
        <StatCard icon="check" label="Problems solved" value={stats.solved} sub={`of ${stats.totalProblems} in the roadmap`} />
        <StatCard icon="bolt" tone="blue" label="Total XP" value={stats.xp} sub="Easy 10 · Medium 20 · Hard 40" />
        <StatCard icon="flame" tone="flame" label="Current streak" value={stats.streak.current} sub={stats.streak.current === 1 ? 'day in a row' : 'days in a row'} />
        <StatCard icon="star" label="Longest streak" value={stats.streak.longest} sub="your personal best" />
      </div>

      <div className="grid two">
        <div className="card">
          <h2>Difficulty breakdown</h2>
          <div className="ring-wrap">
            <Ring solved={stats.solved} total={stats.totalProblems} />
            <div className="bars">
              <Bar label="Easy" tone="easy" solved={stats.easy} total={t.easy} />
              <Bar label="Medium" tone="medium" solved={stats.medium} total={t.medium} />
              <Bar label="Hard" tone="hard" solved={stats.hard} total={t.hard} />
            </div>
          </div>
          {next && <p className="hint" style={{ marginTop: 16 }}>Next badge: <b>{next.name}</b> at {next.threshold} solved ({Math.max(0, next.threshold - stats.solved)} to go)</p>}
        </div>
        <div className="card">
          <h2>Recent activity</h2>
          {stats.recent.length === 0 ? <p className="muted">No activity yet. Pick a problem from the roadmap and track it.</p> : (
            <ul className="plain recent">
              {stats.recent.map((r) => (
                <li key={r.problemId}>
                  {linkProblems ? <Link to={`/problems/${r.problemId}`}>{r.title}</Link> : <span style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{r.title}</span>}
                  <DifficultyBadge level={r.difficulty} /><StatusPill status={r.status} />
                  <span className="faint" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{timeAgo(r.updatedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card"><h2>Activity (last 12 months)</h2><Heatmap today={stats.today} rows={stats.heatmap} /></div>

      <div className="card">
        <h2>Topic-wise progress</h2>
        <div className="topic-grid">{topics.map((x) => <Bar key={x.id} label={x.name} solved={x.solved} total={x.total} />)}</div>
      </div>

      <div className="card"><h2>Achievements</h2><Achievements list={stats.achievements} /></div>
    </div>
  );
}

export function LeetCodeCard({ url, children }) {
  if (!url) {
    return (
      <div className="lc-card lc-empty">
        <div className="lc-top"><span className="lc-logo"><Icon name="code" size={24} /></span><div><b>LeetCode profile</b><span className="url">Not linked yet</span></div></div>
        {children}
      </div>
    );
  }
  const shown = url.replace(/^https:\/\//, '');
  return (
    <div className="lc-card linkable">
      <div className="lc-top"><span className="lc-logo"><Icon name="code" size={24} /></span><div><b>LeetCode profile</b><span className="url">{shown}</span></div></div>
      <a className="lc-open" href={url} target="_blank" rel="noopener noreferrer" aria-label="Open LeetCode profile in a new tab">
        Open profile <Icon name="external" size={16} />
      </a>
      {children}
    </div>
  );
}
