import { useState } from 'react';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import Icon from '../components/Icon.jsx';
import { ConfirmModal, DifficultyBadge, EmptyState, ErrorState, Modal, Pagination, Skeleton, useToast } from '../components/ui.jsx';

// ---------- Problems ----------
function ProblemForm({ initial, meta, onSaved, onClose }) {
  const toast = useToast();
  const [form, setForm] = useState(initial ?? { title: '', url: '', platformId: meta.platforms[0]?.id ?? '', difficulty: 'Easy', summary: '', topicIds: [] });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const toggle = (id) => setForm((f) => ({ ...f, topicIds: f.topicIds.includes(id) ? f.topicIds.filter((x) => x !== id) : [...f.topicIds, id] }));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      const body = { ...form, platformId: Number(form.platformId) };
      if (initial) await api(`/admin/problems/${initial.id}`, { method: 'PUT', body }); else await api('/admin/problems', { method: 'POST', body });
      toast(initial ? 'Problem updated' : 'Problem added'); onSaved();
    } catch (err) { setError(err); setBusy(false); }
  };
  const fe = (f) => error?.field === f && <span className="field-error">{error.message}</span>;
  return (
    <Modal title={initial ? 'Edit problem' : 'Add problem'} onClose={onClose} wide>
      <form className="stack" onSubmit={submit}>
        <div className="form-grid">
          <div className="field full"><label htmlFor="ptitle">Title</label><input id="ptitle" value={form.title} onChange={set('title')} required maxLength={200} />{fe('title')}</div>
          <div className="field full"><label htmlFor="purl">Problem URL (https)</label><input id="purl" type="url" value={form.url} onChange={set('url')} required placeholder="https://leetcode.com/problems/two-sum/" />{fe('url')}</div>
          <div className="field"><label htmlFor="pplat">Platform</label><select id="pplat" value={form.platformId} onChange={set('platformId')}>{meta.platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div className="field"><label htmlFor="pdiff">Difficulty</label><select id="pdiff" value={form.difficulty} onChange={set('difficulty')}>{['Easy', 'Medium', 'Hard'].map((d) => <option key={d}>{d}</option>)}</select></div>
          <div className="field full"><label htmlFor="psum">Short summary (optional)</label><textarea id="psum" value={form.summary} onChange={set('summary')} maxLength={500} />{fe('summary')}</div>
          <div className="field full"><span className="label" id="ptopics">Topics</span><div className="chips" role="group" aria-labelledby="ptopics">
            {meta.topics.map((t) => <button type="button" className="chip" key={t.id} aria-pressed={form.topicIds.includes(t.id)} onClick={() => toggle(t.id)}>{t.name}</button>)}</div>{fe('topicIds')}</div>
        </div>
        {error && !error.field && <div className="field-error" role="alert">{error.message}</div>}
        <div className="row end gap"><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save problem'}</button></div>
      </form>
    </Modal>
  );
}

function ProblemsTab({ meta }) {
  const toast = useToast();
  const [search, setSearch] = useState(''); const [page, setPage] = useState(1);
  const { data, error, reload } = useApi(`/problems?search=${encodeURIComponent(search)}&page=${page}&pageSize=10&sort=title`);
  const [editing, setEditing] = useState(null); const [deleting, setDeleting] = useState(null); const [busy, setBusy] = useState(false);
  const del = async () => {
    setBusy(true);
    try { await api(`/admin/problems/${deleting.id}`, { method: 'DELETE' }); toast('Problem deleted'); setDeleting(null); reload(); }
    catch (err) { toast(err.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <div className="row gap wrap between">
        <div className="search-box" style={{ flex: '1 1 240px' }}><Icon name="search" size={16} /><input aria-label="Search problems" placeholder="Search problems…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
        <button className="btn primary" onClick={() => setEditing('new')}><Icon name="plus" size={16} /> Add problem</button>
      </div>
      {error && !data ? <ErrorState error={error} onRetry={reload} /> : !data ? <Skeleton h={300} r={16} /> : (
        <div className="card">
          {data.items.length === 0 ? <EmptyState title="No problems found" /> : data.items.map((p) => (
            <div className="admin-row" key={p.id}>
              <div className="grow"><b>{p.title}</b><span className="faint" style={{ fontSize: 12 }}>{p.platform} · {p.topics.map((t) => t.name).join(', ') || 'no topics'}</span></div>
              <DifficultyBadge level={p.difficulty} />
              <button className="icon-btn" aria-label={`Edit ${p.title}`} onClick={() => setEditing({ id: p.id, title: p.title, url: p.url, platformId: p.platformId, difficulty: p.difficulty, summary: p.summary, topicIds: p.topics.map((t) => t.id) })}><Icon name="edit" size={16} /></button>
              <button className="icon-btn" aria-label={`Delete ${p.title}`} onClick={() => setDeleting(p)}><Icon name="trash" size={16} /></button>
            </div>
          ))}
        </div>
      )}
      {data && <Pagination page={page} totalPages={data.totalPages} onChange={setPage} />}
      {editing && <ProblemForm initial={editing === 'new' ? null : editing} meta={meta} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      {deleting && <ConfirmModal title="Delete problem?" message={`"${deleting.title}" will be removed for everyone, including every user's progress on it.`} busy={busy} onConfirm={del} onClose={() => setDeleting(null)} />}
    </div>
  );
}

// ---------- Topics & platforms (same pattern) ----------
function NameForm({ title, initial, withUrl, onSubmit, onClose }) {
  const [name, setName] = useState(initial?.name ?? ''); const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? '');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => { e.preventDefault(); setBusy(true); setError(''); try { await onSubmit({ name, baseUrl: baseUrl || undefined }); } catch (err) { setError(err.message); setBusy(false); } };
  return (
    <Modal title={title} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="field"><label htmlFor="nm">Name</label><input id="nm" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} /></div>
        {withUrl && <div className="field"><label htmlFor="bu">Website (https, optional)</label><input id="bu" type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://leetcode.com" /></div>}
        {error && <div className="field-error" role="alert">{error}</div>}
        <div className="row end gap"><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !name.trim()}>Save</button></div>
      </form>
    </Modal>
  );
}

function SimpleTab({ kind, label, items, withUrl, reloadMeta }) {
  const toast = useToast();
  const [form, setForm] = useState(null); const [deleting, setDeleting] = useState(null); const [busy, setBusy] = useState(false);
  const save = async (body) => {
    if (form.item) await api(`/admin/${kind}/${form.item.id}`, { method: 'PUT', body }); else await api(`/admin/${kind}`, { method: 'POST', body });
    toast(`${label} saved`); setForm(null); reloadMeta();
  };
  const del = async () => {
    setBusy(true);
    try { await api(`/admin/${kind}/${deleting.id}`, { method: 'DELETE' }); toast(`${label} deleted`); setDeleting(null); reloadMeta(); }
    catch (err) { toast(err.message, 'error'); setDeleting(null); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <div className="row end"><button className="btn primary" onClick={() => setForm({ item: null })}><Icon name="plus" size={16} /> Add {label.toLowerCase()}</button></div>
      <div className="card">
        {items.map((it) => (
          <div className="admin-row" key={it.id}>
            <div className="grow"><b>{it.name}</b>{it.baseUrl && <span className="faint" style={{ fontSize: 12 }}>{it.baseUrl}</span>}</div>
            <button className="icon-btn" aria-label={`Edit ${it.name}`} onClick={() => setForm({ item: it })}><Icon name="edit" size={16} /></button>
            <button className="icon-btn" aria-label={`Delete ${it.name}`} onClick={() => setDeleting(it)}><Icon name="trash" size={16} /></button>
          </div>
        ))}
      </div>
      {form && <NameForm title={`${form.item ? 'Edit' : 'Add'} ${label.toLowerCase()}`} initial={form.item} withUrl={withUrl} onSubmit={save} onClose={() => setForm(null)} />}
      {deleting && <ConfirmModal title={`Delete ${label.toLowerCase()}?`} message={kind === 'topics' ? `"${deleting.name}" will be removed from every problem that uses it.` : `"${deleting.name}" can only be deleted if it has no problems.`} busy={busy} onConfirm={del} onClose={() => setDeleting(null)} />}
    </div>
  );
}

export default function Admin() {
  const [tab, setTab] = useState('problems');
  const { data: meta, error, reload } = useApi('/meta');
  return (
    <div className="stack-lg">
      <div className="page-head"><div><h1>Admin</h1><p>Maintain the curated roadmap.</p></div></div>
      <div className="tabs" role="tablist">
        {[['problems', 'Problems'], ['topics', 'Topics'], ['platforms', 'Platforms']].map(([v, l]) => <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)}>{l}</button>)}
      </div>
      {error && !meta ? <ErrorState error={error} onRetry={reload} /> : !meta ? <Skeleton h={300} r={16} /> : (
        tab === 'problems' ? <ProblemsTab meta={meta} /> :
          tab === 'topics' ? <SimpleTab kind="topics" label="Topic" items={meta.topics} reloadMeta={reload} /> :
            <SimpleTab kind="platforms" label="Platform" items={meta.platforms} withUrl reloadMeta={reload} />
      )}
    </div>
  );
}
