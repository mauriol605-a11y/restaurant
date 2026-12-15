import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { ROLE_LABEL } from '../roles.js';
import AdminLayout from './AdminLayout.jsx';

const genPassword = () => { const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const a = new Uint32Array(12); crypto.getRandomValues(a); return Array.from(a, n => c[n % c.length]).join(''); };
const EMPTY = { name: '', email: '', role: 'cuisine', password: '' };

// Espace super admin : création des comptes (identifiant + mot de passe) de chaque poste.
export default function Accounts() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(null);
  const [created, setCreated] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api('/users', { auth: true }).then(setUsers).catch(e => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const create = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await api('/users', { method: 'POST', body: form, auth: true }); setCreated({ ...form }); setForm(null); load(); } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  const patch = async (u, body, okMsg) => { setErr(''); try { await api(`/users/${u.id}`, { method: 'PATCH', body, auth: true }); if (okMsg) setCreated({ ...u, password: body.password, reset: true }); load(); } catch (e) { setErr(e.message); } };
  const reset = (u) => { const password = genPassword(); patch(u, { password }, true); };
  const del = async (u) => { if (!confirm(`Supprimer le compte de ${u.name} ?`)) return; try { await api(`/users/${u.id}`, { method: 'DELETE', auth: true }); load(); } catch (e) { setErr(e.message); } };
  const copy = (t) => navigator.clipboard?.writeText(t);

  return (
    <AdminLayout active="admin" title="Comptes du personnel" subtitle="Créez l'identifiant de chaque poste : cuisine, salle, gérant. Chaque personne se connecte ensuite avec son e-mail et son mot de passe." image="cuisiniere" action={<button className="btn red auto" onClick={() => { setForm({ ...EMPTY, password: genPassword() }); setCreated(null); }}>+ Nouveau compte</button>}>
      {err && <div className="err" role="alert">{err}</div>}
      {created && (
        <div className="ok" role="status" style={{ padding: 18 }}>
          <b>{created.reset ? 'Mot de passe réinitialisé' : 'Compte créé'} pour {created.name}.</b> Transmettez ces identifiants à la personne : le mot de passe ne sera plus affiché.
          <div className="panel" style={{ marginTop: 12, color: 'var(--ink)' }}>
            <div className="row wrap"><span className="lbl">E-mail</span><b className="grow">{created.email}</b></div>
            <div className="row wrap" style={{ marginTop: 8 }}><span className="lbl">Mot de passe</span><b className="grow" style={{ fontFamily: 'monospace', fontSize: 18 }}>{created.password}</b><button className="btn sm soft" onClick={() => copy(`E-mail : ${created.email}\nMot de passe : ${created.password}`)}>Copier</button></div>
          </div>
        </div>)}
      {form && (
        <form className="panel col" onSubmit={create}>
          <div className="row"><span className="h grow" style={{ fontSize: 20 }}>Nouveau compte</span><button type="button" className="back" onClick={() => setForm(null)}><span aria-hidden="true">←</span>Retour</button></div>
          <div className="row wrap" style={{ alignItems: 'flex-end' }}>
            <label className="col" style={{ gap: 6, flex: '1 1 220px' }}><span className="lbl">Nom</span><input className="in" value={form.name} onChange={set('name')} placeholder="Ex. Koffi Adjovi" required /></label>
            <label className="col" style={{ gap: 6, flex: '1 1 240px' }}><span className="lbl">Adresse e-mail (identifiant)</span><input className="in" type="email" value={form.email} onChange={set('email')} placeholder="cuisine@monrestaurant.bj" required /></label>
          </div>
          <div className="row wrap" style={{ alignItems: 'flex-end' }}>
            <label className="col" style={{ gap: 6, flex: '1 1 200px' }}><span className="lbl">Poste</span><select className="in" value={form.role} onChange={set('role')}><option value="cuisine">Cuisine</option><option value="salle">Salle (serveur)</option><option value="gerant">Gérant</option><option value="borne">Borne de pointage (écran à l'entrée)</option></select></label>
            <label className="col" style={{ gap: 6, flex: '1 1 260px' }}><span className="lbl">Mot de passe (10 caractères minimum)</span><div className="row"><input className="in" value={form.password} onChange={set('password')} minLength={8} required style={{ fontFamily: 'monospace' }} /><button type="button" className="btn sm soft" onClick={() => setForm({ ...form, password: genPassword() })}>Générer</button></div></label>
          </div>
          <button className="btn red" disabled={busy}>{busy ? 'Création…' : 'Créer le compte'}</button>
        </form>)}
      <div className="panel" style={{ padding: 0 }}>
        {users.map(u => (
          <div key={u.id} className="dishrow">
            <span className="h" style={{ width: 44, height: 44, borderRadius: 14, background: 'var(--sand)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{u.name.slice(0, 1).toUpperCase()}</span>
            <div className="grow" style={{ minWidth: 160 }}><b>{u.name}</b><div className="mute" style={{ fontSize: 13.5, overflowWrap: 'anywhere' }}>{u.email}</div></div>
            <span className="pill">{ROLE_LABEL[u.role]}</span>
            {u.role !== 'superadmin' && <>
              {u.totp && <button className="btn sm line auto" title="À utiliser si la personne a perdu son téléphone" onClick={() => confirm(`Réinitialiser la double authentification de ${u.name} ?`) && patch(u, { reset2fa: true })}>2FA ✓ · Réinitialiser</button>}
              {u.locked && <button className="btn sm red auto" onClick={() => patch(u, { unlock: true })}>Verrouillé · Débloquer</button>}
              <span style={{ fontSize: 13, fontWeight: 700, color: u.active ? 'var(--green)' : 'var(--mute)' }}>{u.active ? 'Actif' : 'Désactivé'}</span>
              <button className={'sw' + (u.active ? ' on' : '')} role="switch" aria-checked={u.active} aria-label={`Compte de ${u.name} actif`} onClick={() => patch(u, { active: !u.active })} />
              <button className="btn sm soft" onClick={() => reset(u)}>Nouveau mot de passe</button>
              <button className="btn sm line" onClick={() => del(u)}>Supprimer</button>
            </>}
          </div>))}
        {!users.length && <div className="mute" style={{ padding: 20 }}>Chargement…</div>}
      </div>
    </AdminLayout>
  );
}

