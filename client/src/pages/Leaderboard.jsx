import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { Avatar, EmptyState, ErrorState, Pagination, Skeleton } from '../components/ui.jsx';

const PERIODS = [['daily', 'Today'], ['weekly', 'This week'], ['monthly', 'This month'], ['all', 'All time']];

function Row({ item, me, index }) {
  return (
    <div className={`lb-row ${me ? 'me' : ''}`} style={{ animationDelay: `${Math.min(index, 12) * 30}ms` }}>
      <span className={`rank ${item.rank <= 3 ? `r${item.rank}` : ''}`} aria-label={`Rank ${item.rank}`}>{item.rank}</span>
      <Link className="lb-user" to={`/u/${item.username}`}><Avatar avatarKey={item.avatarKey} name={item.username} size={38} /><span>{item.username}{me && ' (you)'}</span></Link>
      <span className="num">{item.solved}</span><span className="num">{item.xp}</span>
    </div>
  );
}

export default function Leaderboard() {
  const { user } = useAuth();
  const [period, setPeriod] = useState('weekly');
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useApi(`/leaderboard?period=${period}&page=${page}`);

  return (
    <div className="stack-lg">
      <div className="page-head"><div><h1>Leaderboard</h1><p>Ranked by unique problems solved, then XP. Times follow Indian Standard Time (IST).</p></div></div>
      <div className="tabs" role="tablist" aria-label="Leaderboard period">
        {PERIODS.map(([v, l]) => <button key={v} role="tab" aria-selected={period === v} onClick={() => { setPeriod(v); setPage(1); }}>{l}</button>)}
      </div>

      {user && data && (data.me
        ? <div className="notice info">Your rank: <b>#{data.me.rank}</b> · {data.me.solved} solved · {data.me.xp} XP</div>
        : <div className="notice info">You are not ranked for this period yet. Solve a problem{' '}(and make sure your profile is <Link to="/profile" className="grad-text">public</Link>) to appear here.</div>)}

      {error && !data ? <ErrorState error={error} onRetry={reload} /> : !data ? <div className="list">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={64} r={14} />)}</div> : (
        <>
          <div className="list" aria-busy={loading} style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .2s' }}>
            {data.items.length === 0 ? <EmptyState title="Nobody here yet">Be the first: solve a problem and make your profile public.</EmptyState> : (
              <>
                <div className="lb-head"><span>Rank</span><span>Developer</span><span>Solved</span><span>XP</span></div>
                {data.items.map((it, i) => <Row key={`${it.username}`} item={it} index={i} me={user && it.username.toLowerCase() === user.username.toLowerCase()} />)}
              </>
            )}
          </div>
          <Pagination page={page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
      <p className="hint">Only developers with a public profile are listed.</p>
    </div>
  );
}
