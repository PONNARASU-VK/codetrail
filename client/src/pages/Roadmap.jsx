import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import Icon from '../components/Icon.jsx';
import { DifficultyBadge, EmptyState, ErrorState, Pagination, Skeleton, StatusPill } from '../components/ui.jsx';

export default function Roadmap() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();       // filters live in the URL, so refresh/back/share all work
  const { data: meta } = useApi('/meta');
  const q = params.get('q') ?? '';
  const [text, setText] = useState(q);

  // Wait 300ms after typing stops before searching (avoids a request per keystroke)
  useEffect(() => {
    if (text === q) return undefined;
    const id = setTimeout(() => update({ q: text, page: '' }), 300);
    return () => clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  function update(changes) {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in changes)) next.delete('page');
    setParams(next, { replace: true });
  }

  const apiParams = new URLSearchParams();
  [['search', 'q'], ['difficulty', 'difficulty'], ['topic', 'topic'], ['platform', 'platform'], ['status', 'status'], ['sort', 'sort'], ['page', 'page']]
    .forEach(([api, url]) => params.get(url) && apiParams.set(api, params.get(url)));
  const { data, loading, error, reload } = useApi(`/problems?${apiParams}`);
  const page = Number(params.get('page') || 1);
  const hasFilters = ['q', 'difficulty', 'topic', 'platform', 'status'].some((k) => params.get(k));

  const Select = ({ k, label, options }) => (
    <select aria-label={label} value={params.get(k) ?? ''} onChange={(e) => update({ [k]: e.target.value })}>
      <option value="">{label}</option>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );

  return (
    <div className="stack-lg">
      <div className="page-head"><div><h1>DSA Problem List</h1><p>{data ? `${data.total} problems` : 'Loading problems…'} · solve them on the original platform, then track them here.</p></div></div>

      <div className="card flat" style={{ padding: 16 }}>
        <div className="filters">
          <div className="search-box"><Icon name="search" size={16} /><input type="search" aria-label="Search problems by title" placeholder="Search by title…" value={text} onChange={(e) => setText(e.target.value)} /></div>
          <Select k="difficulty" label="Difficulty" options={['Easy', 'Medium', 'Hard'].map((d) => ({ value: d, label: d }))} />
          <Select k="topic" label="Topic" options={(meta?.topics ?? []).map((t) => ({ value: t.id, label: t.name }))} />
          <Select k="platform" label="Platform" options={(meta?.platforms ?? []).map((t) => ({ value: t.id, label: t.name }))} />
          {user && <Select k="status" label="My status" options={[['unsolved', 'Not started'], ['solved', 'Solved'], ['attempted', 'Attempted'], ['revisit', 'Revisit']].map(([value, label]) => ({ value, label }))} />}
          <Select k="sort" label="Sort: newest" options={[['title', 'Title A-Z'], ['difficulty', 'Easiest first'], ['difficulty_desc', 'Hardest first']].map(([value, label]) => ({ value, label }))} />
        </div>
        {hasFilters && <div style={{ marginTop: 12 }}><button className="btn ghost sm" onClick={() => { setText(''); setParams({}, { replace: true }); }}>Clear filters</button></div>}
      </div>

      {error && !data ? <ErrorState error={error} onRetry={reload} /> : (
        <div className="list" aria-busy={loading} style={{ opacity: loading && data ? 0.6 : 1, transition: 'opacity .2s' }}>
          {!data ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={82} r={14} />) :
            data.items.length === 0 ? <EmptyState title="No problems match">Try different filters or a shorter search.</EmptyState> :
              data.items.map((p, i) => (
                <article className="problem" key={p.id} style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}>
                  <div style={{ minWidth: 0 }}>
                    <h3><Link to={`/problems/${p.id}`}>{p.title}</Link></h3>
                    <div className="meta">
                      <DifficultyBadge level={p.difficulty} /><span className="tag">{p.platform}</span>
                      {p.topics.slice(0, 3).map((t) => <span className="tag" key={t.id}>{t.name}</span>)}
                      {p.topics.length > 3 && <span className="tag">+{p.topics.length - 3}</span>}
                    </div>
                  </div>
                  <div className="actions">
                    <StatusPill status={p.myStatus} />
                    <a className="icon-btn" href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${p.title} on ${p.platform}`} title={`Open on ${p.platform}`}><Icon name="external" size={16} /></a>
                    <Link className="btn ghost sm" to={`/problems/${p.id}`}>{p.myStatus ? 'Update' : 'Track'}</Link>
                  </div>
                </article>
              ))}
        </div>
      )}
      {data && <Pagination page={page} totalPages={data.totalPages} onChange={(p) => { update({ page: String(p) }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
    </div>
  );
}
