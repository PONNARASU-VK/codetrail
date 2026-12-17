import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import Icon from '../components/Icon.jsx';
import { LeetCodeCard, StatsView } from '../components/stats.jsx';
import { Avatar, ConfirmModal, ErrorState, Skeleton, useToast } from '../components/ui.jsx';
import { DashboardSkeleton } from './Dashboard.jsx';

export default function Profile() {
  const { user, patchUser, logout } = useAuth();
  const toast = useToast();
  const { data, error, reload } = useApi('/profile/me');
  const { data: meta } = useApi('/meta');
  const [bio, setBio] = useState('');
  const [avatar, setAvatar] = useState('avatar-1');
  const [settings, setSettings] = useState(null);
  const [lcInput, setLcInput] = useState('');
  const [lcError, setLcError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    if (!data) return;
    setBio(data.user.bio); setAvatar(data.user.avatarKey); setSettings(data.settings); setLcInput(data.settings.leetcodeUrl ?? '');
  }, [data]);

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data || !settings) return <div className="stack-lg"><Skeleton h={140} r={16} /><DashboardSkeleton /></div>;

  const patch = async (body, okMessage) => {
    setBusy(true);
    try { const r = await api('/profile/me', { method: 'PATCH', body }); setSettings(r.settings); toast(okMessage); return r; }
    catch (err) { toast(err.message, 'error'); } finally { setBusy(false); }
  };
  const saveProfile = async () => {
    const r = await patch({ bio, avatarKey: avatar }, 'Profile updated');
    if (r) patchUser({ bio: r.user.bio, avatarKey: r.user.avatarKey });
  };
  const saveLeetcode = async (e) => {
    e.preventDefault(); setBusy(true); setLcError('');
    try { const r = await api('/profile/me/leetcode', { method: 'PUT', body: { url: lcInput } }); setSettings((s) => ({ ...s, leetcodeUrl: r.leetcodeUrl })); setLcInput(r.leetcodeUrl); toast('LeetCode link saved'); }
    catch (err) { setLcError(err.message); } finally { setBusy(false); }
  };
  const removeLeetcode = async () => {
    setBusy(true);
    try { await api('/profile/me/leetcode', { method: 'DELETE' }); setSettings((s) => ({ ...s, leetcodeUrl: null, showLeetcodePublicly: false })); setLcInput(''); setConfirmRemove(false); toast('LeetCode link removed'); }
    catch (err) { toast(err.message, 'error'); } finally { setBusy(false); }
  };
  const dirty = bio !== data.user.bio || avatar !== data.user.avatarKey;

  return (
    <div className="stack-lg">
      <div className="card profile-head">
        <Avatar avatarKey={avatar} name={user.username} size={84} />
        <div className="info"><h1>{user.username}</h1><p className="muted">{bio || 'No bio yet.'}</p><p className="hint" style={{ marginTop: 4 }}>Account email (private): {data.user.email}</p></div>
        <Link className="btn ghost" to={`/u/${user.username}`}><Icon name="globe" size={16} /> View public page</Link>
      </div>

      <div className="grid two">
        <section className="card stack">
          <h2>Edit profile</h2>
          <div className="field"><label htmlFor="bio">Short bio</label><textarea id="bio" value={bio} maxLength={280} onChange={(e) => setBio(e.target.value)} placeholder="Tell other developers about yourself" /><span className="hint">{bio.length}/280</span></div>
          <div className="field"><span className="label" id="av-label">Avatar</span>
            <div className="avatar-picker" role="group" aria-labelledby="av-label">
              {(meta?.avatars ?? []).map((a) => <button key={a} type="button" aria-pressed={avatar === a} aria-label={`Choose ${a}`} onClick={() => setAvatar(a)}><Avatar avatarKey={a} name={user.username} size={38} /></button>)}
            </div></div>
          <div className="row"><button className="btn primary" disabled={busy || !dirty} onClick={saveProfile}>Save changes</button></div>

          <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
          <h2>Privacy</h2>
          <label className="switch"><input type="checkbox" checked={settings.isProfilePublic} disabled={busy} onChange={(e) => patch({ isProfilePublic: e.target.checked }, e.target.checked ? 'Profile is now public' : 'Profile is now private')} />
            <span><b>Public profile</b><br /><span className="hint">Shows your stats, badges and activity to everyone, and lists you on leaderboards. Your email is never shown.</span></span></label>
        </section>

        <section className="stack" style={{ alignContent: 'start' }}>
          <LeetCodeCard url={settings.leetcodeUrl}>
            <p className="hint">Only the link is saved. CodeTrail does not import your LeetCode stats.</p>
          </LeetCodeCard>
          <div className="card stack">
            <h2>{settings.leetcodeUrl ? 'Edit LeetCode link' : 'Add your LeetCode profile'}</h2>
            <form className="stack" onSubmit={saveLeetcode}>
              <div className="field"><label htmlFor="lc">Profile URL</label>
                <input id="lc" type="url" value={lcInput} onChange={(e) => setLcInput(e.target.value)} placeholder="https://leetcode.com/u/your-username" aria-invalid={!!lcError} />
                {lcError ? <span className="field-error" role="alert">{lcError}</span> : <span className="hint">Example: https://leetcode.com/u/your-username</span>}</div>
              <div className="row gap wrap">
                <button className="btn primary" disabled={busy || !lcInput.trim()}>{settings.leetcodeUrl ? 'Update link' : 'Save link'}</button>
                {settings.leetcodeUrl && <button type="button" className="btn danger" onClick={() => setConfirmRemove(true)}>Remove</button>}
              </div>
            </form>
            {settings.leetcodeUrl && (
              <label className="switch"><input type="checkbox" checked={settings.showLeetcodePublicly} disabled={busy} onChange={(e) => patch({ showLeetcodePublicly: e.target.checked }, e.target.checked ? 'LeetCode link is visible on your public profile' : 'LeetCode link hidden from your public profile')} />
                <span><b>Show on my public profile</b><br /><span className="hint">{settings.isProfilePublic ? 'Visitors will see a link to your LeetCode profile.' : 'Your profile is private, so nobody sees it yet.'}</span></span></label>
            )}
          </div>
        </section>
      </div>

      <StatsView stats={data.stats} />
      {user.role !== "admin" && <DeleteAccount logout={logout} />}
      {confirmRemove && <ConfirmModal title="Remove LeetCode link?" message="The link will be removed from your profile. You can add it again later." confirmLabel="Remove" busy={busy} onConfirm={removeLeetcode} onClose={() => setConfirmRemove(false)} />}
    </div>
  );
}

function DeleteAccount({logout}) {
 const [open,setOpen]=useState(false), [password,setPassword]=useState(''), [busy,setBusy]=useState(false), [error,setError]=useState('');
 async function remove(e){e.preventDefault();setBusy(true);setError('');try{await api('/auth/account',{method:'DELETE',body:{password}});await logout();window.location.replace('/login');}catch(err){setError(err.message);setBusy(false);}}
 return <section className="card stack"><h2>Delete account</h2><p className="muted">Permanently remove your account, progress and achievements. This cannot be undone.</p>{!open?<button className="btn danger" onClick={()=>setOpen(true)}>Delete account</button>:<form className="stack" onSubmit={remove}><label htmlFor="delete-password">Confirm with your current password</label><input id="delete-password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/>{error&&<p role="alert" className="field-error">{error}</p>}<div className="row gap"><button className="btn danger" disabled={busy}>Permanently delete my account</button><button type="button" className="btn ghost" disabled={busy} onClick={()=>{setOpen(false);setPassword('');setError('');}}>Cancel</button></div></form>}</section>;
}
