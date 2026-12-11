import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, setStaff } from '../api.js';
import { Logo } from './Landing.jsx';
import { home } from '../App.jsx';

const ROLES = [['cuisine', 'Cuisine', 'cuisine@chezmarcel.fr'], ['salle', 'Salle', 'salle@chezmarcel.fr'], ['gerant', 'Gérant', 'gerant@chezmarcel.fr']];

export default function StaffLogin() {
  const nav = useNavigate();
  const [role, setRole] = useState('cuisine');
  const [email, setEmail] = useState(ROLES[0][2]);
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = (r) => { setRole(r[0]); setEmail(r[2]); };
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await api('/auth/login', { method: 'POST', body: { email, password } }); setStaff(r); nav(home(r.user.role)); }
    catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <div className="login">
      <div className="l"><img src="/img/maitre.jpg" alt="" style={{ objectPosition: '50% 20%' }} />
        <Link to="/"><Logo color="#fff" /></Link>
        <div style={{ maxWidth: 520 }}><h1 className="h" style={{ fontSize: 'clamp(40px,6vw,64px)', lineHeight: .98, margin: 0 }}>Chaque plat, à la bonne table.</h1><p style={{ fontSize: 17, opacity: .85, maxWidth: 400 }}>Suivez la cuisine et la salle en direct, du premier ticket à l'addition.</p></div></div>
      <div className="r"><form onSubmit={submit} className="col" style={{ width: '100%', maxWidth: 400, gap: 16 }}>
        <div><div className="lbl" style={{ color: 'var(--red)' }}>Chez Marcel</div><h2 className="h" style={{ margin: '6px 0 0', fontSize: 42, lineHeight: 1 }}>Bon service !</h2><div className="mute" style={{ marginTop: 8 }}>Connectez-vous pour ouvrir votre poste.</div></div>
        <div className="row" style={{ gap: 8 }}>{ROLES.map(r => <button type="button" key={r[0]} onClick={() => pick(r)} className="btn sm" style={{ background: role === r[0] ? 'var(--ink)' : 'var(--sand)', color: role === r[0] ? '#fff' : 'var(--ink)' }}>{r[1]}</button>)}</div>
        <label className="col" style={{ gap: 6 }}><span className="lbl">Adresse e-mail</span><input className="in" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" /></label>
        <label className="col" style={{ gap: 6 }}><span className="lbl">Mot de passe</span><input className="in" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></label>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn red" disabled={busy || !password}>{busy ? 'Connexion…' : 'Ouvrir mon poste'}</button>
        <div className="mute" style={{ fontSize: 12.5 }}>Démo : mot de passe <b>motdepasse</b> pour les trois comptes.</div>
      </form></div>
    </div>
  );
}
