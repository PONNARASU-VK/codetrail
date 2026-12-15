import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { StatsView } from '../components/stats.jsx';
import { ErrorState, Skeleton } from '../components/ui.jsx';

export function DashboardSkeleton() {
  return (
    <div className="stack-lg" aria-busy="true" aria-label="Loading">
      <div className="grid stats">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={128} r={16} />)}</div>
      <div className="grid two"><Skeleton h={230} r={16} /><Skeleton h={230} r={16} /></div>
      <Skeleton h={170} r={16} />
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi('/dashboard');
  return (
    <div className="stack-lg">
      <div className="page-head">
        <div><h1>Hey {user.username} <span aria-hidden="true">👋</span></h1><p>Here is how your DSA journey is going.</p></div>
        <Link to="/roadmap" className="btn primary">Continue practicing</Link>
      </div>
      {error && !data ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <DashboardSkeleton /> : <StatsView stats={data} />}
    </div>
  );
}
