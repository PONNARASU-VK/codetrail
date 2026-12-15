import { Link, useParams } from 'react-router-dom';
import { useApi } from '../hooks/useApi.js';
import { formatDate } from '../api.js';
import { LeetCodeCard, StatsView } from '../components/stats.jsx';
import { Avatar, ErrorState, Skeleton } from '../components/ui.jsx';
import { DashboardSkeleton } from './Dashboard.jsx';

export default function PublicProfile() {
  const { username } = useParams();
  const { data, error, reload } = useApi(`/users/${encodeURIComponent(username)}`);

  if (error?.status === 404) {
    return <div className="card state"><h2>Profile not found</h2><p className="muted">This developer doesn't exist, or their profile is private.</p><Link className="btn ghost" to="/leaderboard">Back to leaderboard</Link></div>;
  }
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <div className="stack-lg"><Skeleton h={130} r={16} /><DashboardSkeleton /></div>;

  return (
    <div className="stack-lg">
      {data.isOwner && !data.isPublic && <div className="notice">Only you can see this page, because your profile is private. <Link to="/profile" className="grad-text">Make it public</Link></div>}
      <div className="card profile-head">
        <Avatar avatarKey={data.user.avatarKey} name={data.user.username} size={84} />
        <div className="info"><h1>{data.user.username}</h1><p className="muted">{data.user.bio || 'This developer has not written a bio yet.'}</p><p className="hint" style={{ marginTop: 4 }}>Joined {formatDate(data.user.createdAt)}</p></div>
      </div>
      {data.leetcodeUrl && <LeetCodeCard url={data.leetcodeUrl} />}
      <StatsView stats={data.stats} linkProblems />
    </div>
  );
}
