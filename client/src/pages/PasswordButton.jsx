import React, { useState } from 'react';
import { api, getStaff, setStaff } from '../api.js';

// « Mon mot de passe » : disponible pour tous les postes. Les autres appareils sont déconnectés.
export default function PasswordButton({ className = 'ws-quit', label = 'Mon mot de passe' }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ current: '', password: '', again: '' });
  const [msg, setMsg] = useState({ err: '', ok: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const close = () => { setOpen(false); setF({ current: '', password: '', again: '' }); setMsg({ err: '', ok: '' }); };
  const submit = async (e) => {
    e.preventDefault();
    if (f.password !== f.again) return setMsg({ err: 'Les deux mots de passe ne sont pas identiques.', ok: '' });
    try {
      const r = await api('/auth/password', { method: 'PATCH', body: { current: f.current, password: f.password }, auth: true });
      setStaff({ ...getStaff(), token: r.token });
      setMsg({ err: '', ok: 'Mot de passe modifié. Vos autres appareils ont été déconnectés.' });
      setF({ current: '', password: '', again: '' });
    } catch (e2) { setMsg({ err: e2.message, ok: '' }); }
  };
  return (<>
    <button className={className} onClick={() => setOpen(true)}>{label}</button>
    {open && <div className="modal" onClick={close}><form className="box pw-box" role="dialog" aria-label="Changer mon mot de passe" onClick={e => e.stopPropagation()} onSubmit={submit}>
      <h2 className="h" style={{ margin: 0, fontSize: 24 }}>Changer mon mot de passe</h2>
      <label className="col" style={{ gap: 6 }}><span className="lbl">Mot de passe actuel</span><input className="in" type="password" autoComplete="current-password" value={f.current} onChange={set('current')} required /></label>
      <label className="col" style={{ gap: 6 }}><span className="lbl">Nouveau (10 caractères minimum)</span><input className="in" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} required minLength={10} /></label>
      <label className="col" style={{ gap: 6 }}><span className="lbl">Répétez le nouveau</span><input className="in" type="password" autoComplete="new-password" value={f.again} onChange={set('again')} required /></label>
      {msg.err && <div className="err" role="alert">{msg.err}</div>}
      {msg.ok && <div className="ok" role="status">{msg.ok}</div>}
      <div className="row"><button className="btn red grow">Enregistrer</button><button type="button" className="btn line sm auto" onClick={close}>Fermer</button></div>
    </form></div>}
  </>);
}
