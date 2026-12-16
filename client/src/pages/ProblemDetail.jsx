import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import Icon from '../components/Icon.jsx';
import { AchievementModal, ConfirmModal, DifficultyBadge, ErrorState, Skeleton, StatusPill, useToast } from '../components/ui.jsx';

const LANGUAGES = ['Python', 'Java', 'C++', 'C', 'JavaScript', 'TypeScript', 'C#', 'Go', 'Rust', 'Kotlin', 'Swift'];
const EMPTY = { status: 'solved', language: '', techniqueIds: [], approach: '', notes: '', timeComplexity: '', spaceComplexity: '', solvedDate: '' };

export default function ProblemDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useApi(`/problems/${id}`);
  const { data: meta } = useApi('/meta');
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [badges, setBadges] = useState([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Fill the form with the saved record (or empty defaults) whenever the problem loads
  useEffect(() => {
    if (!data) return;
    const p = data.progress;
    setForm(p ? { ...EMPTY, ...p, techniqueIds: p.techniqueIds ?? [] } : EMPTY);
    setFormError(null);
  }, [data]);

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <div className="stack"><Skeleton h={40} w="50%" /><Skeleton h={320} r={16} /></div>;
  const { problem, progress } = data;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const toggleTech = (tid) => setForm((f) => ({ ...f, techniqueIds: f.techniqueIds.includes(tid) ? f.techniqueIds.filter((x) => x !== tid) : [...f.techniqueIds, tid] }));

  const save = async (e) => {
    e.preventDefault(); setSaving(true); setFormError(null);
    try {
      const r = await api(`/progress/${id}`, { method: 'PUT', body: { ...form, solvedDate: form.solvedDate || undefined } });
      toast(r.xpGained > 0 ? `Saved. +${r.xpGained} XP` : 'Progress saved');
      if (r.newAchievements.length) setBadges(r.newAchievements);
      reload();
    } catch (err) { setFormError(err); } finally { setSaving(false); }
  };

  const remove = async () => {
    setSaving(true);
    try { await api(`/progress/${id}`, { method: 'DELETE' }); toast('Progress record removed'); setConfirmDelete(false); reload(); }
    catch (err) { toast(err.message, 'error'); } finally { setSaving(false); }
  };

  return (
    <div className="stack-lg">
      <div><Link to="/roadmap" className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="left" size={16} /> Back to Problems</Link></div>
      <div className="problem-layout">
        <section className="card stack">
          <div className="row wrap gap-sm"><DifficultyBadge level={problem.difficulty} /><span className="tag">{problem.platform}</span><StatusPill status={progress?.status} /></div>
          <h1 style={{ overflowWrap: 'anywhere' }}>{problem.title}</h1>
          {problem.summary && <p className="muted">{problem.summary}</p>}
          <div className="chips">{problem.topics.map((t) => <Link key={t.id} className="tag" to={`/roadmap?topic=${t.id}`}>{t.name}</Link>)}</div>
          <a className="btn primary" href={problem.url} target="_blank" rel="noopener noreferrer">Open on {problem.platform} <Icon name="external" size={16} /></a>
          <p className="hint">Solve the problem on {problem.platform}, then come back here to record it.</p>
        </section>

        <section className="card">
          <h2>{progress ? 'Your progress' : 'Track this problem'}</h2>
          {!user ? (
            <div className="stack"><p className="muted">Log in to save your status, notes and approach.</p><Link className="btn primary" to="/login" state={{ from: `/problems/${id}` }}>Log in</Link></div>
          ) : (
            <form className="stack" onSubmit={save}>
              <div className="field"><span className="label" id="status-label">Status</span>
                <div className="segmented" role="group" aria-labelledby="status-label" style={{ flexWrap: 'wrap' }}>
                  {[['solved', 'Solved'], ['attempted', 'Attempted'], ['revisit', 'Revisit']].map(([v, l]) => (
                    <button type="button" key={v} aria-pressed={form.status === v} onClick={() => setForm((f) => ({ ...f, status: v }))}>{l}</button>
                  ))}
                </div></div>
              <div className="form-grid">
                <div className="field"><label htmlFor="language">Language</label>
                  <input id="language" list="langs" value={form.language} onChange={set('language')} maxLength={30} placeholder="e.g. Python" />
                  <datalist id="langs">{LANGUAGES.map((l) => <option key={l} value={l} />)}</datalist></div>
                <div className="field"><label htmlFor="solvedDate">Solved date</label><input id="solvedDate" type="date" value={form.solvedDate} onChange={set('solvedDate')} />
                  {formError?.field === 'solvedDate' && <span className="field-error">{formError.message}</span>}</div>
                <div className="field"><label htmlFor="tc">Time complexity</label><input id="tc" value={form.timeComplexity} onChange={set('timeComplexity')} maxLength={40} placeholder="O(n log n)" /></div>
                <div className="field"><label htmlFor="sc">Space complexity</label><input id="sc" value={form.spaceComplexity} onChange={set('spaceComplexity')} maxLength={40} placeholder="O(1)" /></div>
                <div className="field full"><span className="label" id="tech-label">Techniques used</span>
                  <div className="chips" role="group" aria-labelledby="tech-label">
                    {(meta?.techniques ?? []).map((t) => <button type="button" key={t.id} className="chip" aria-pressed={form.techniqueIds.includes(t.id)} onClick={() => toggleTech(t.id)}>{t.name}</button>)}
                  </div></div>
                <div className="field full"><label htmlFor="approach">Approach</label><textarea id="approach" value={form.approach} onChange={set('approach')} maxLength={5000} placeholder="How did you solve it?" /></div>
                <div className="field full"><label htmlFor="notes">Personal notes</label><textarea id="notes" value={form.notes} onChange={set('notes')} maxLength={5000} placeholder="Mistakes, edge cases, things to remember…" /></div>
              </div>
              {formError && formError.field !== 'solvedDate' && <div className="field-error" role="alert">{formError.message}</div>}
              <div className="row gap wrap">
                <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : progress ? 'Update progress' : 'Save progress'}</button>
                {progress && <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}><Icon name="trash" size={16} /> Remove</button>}
              </div>
            </form>
          )}
        </section>
      </div>
      {badges.length > 0 && <AchievementModal achievements={badges} onClose={() => setBadges([])} />}
      {confirmDelete && <ConfirmModal title="Remove this record?" message="Your notes for this problem will be deleted. If it was solved, its XP and streak credit are taken back too." confirmLabel="Remove" busy={saving} onConfirm={remove} onClose={() => setConfirmDelete(false)} />}
    </div>
  );
}
