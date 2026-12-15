import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getStaff, setStaff } from '../api.js';
import { Back, Logo } from '../components.jsx';
import { home } from '../roles.js';
import { BRAND } from '../brand.js';

// Connexion unique : le poste (cuisine, salle, gérant…) est défini par le compte, créé par le super admin.
export default function StaffLogin() {
  const nav = useNavigate();
  const s = getStaff();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [otp, setOtp] = useState('');
  const [needOtp, setNeedOtp] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await api('/auth/login', { method: 'POST', body: { email, password, otp: otp || undefined } }); setStaff({ user: r.user }); nav(home(r.user.role)); }
    catch (e2) { if (/code à 6 chiffres|double authentification/i.test(e2.message)) setNeedOtp(true); setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <div className="login">
      <div className="l"><img src="/img/cuisiniere.jpg" alt="" style={{ objectPosition: '50% 30%' }} />
        <div className="row" style={{ justifyContent: 'space-between' }}><span /><Logo color="#fff" /></div>
        <div style={{ maxWidth: 520 }}><h1 className="h" style={{ fontSize: 'clamp(34px,5.6vw,60px)', lineHeight: .98, margin: 0 }}>Chaque plat, à la bonne table.</h1><p style={{ fontSize: 17, opacity: .88, maxWidth: 400 }}>Suivez la cuisine et la salle en direct, du premier ticket à l'addition.</p></div></div>
      <div className="r"><form onSubmit={submit} className="col" style={{ width: '100%', maxWidth: 400, gap: 16 }}>
        <div><div className="lbl" style={{ color: 'var(--red)' }}>{BRAND.name}</div><h2 className="h" style={{ margin: '6px 0 0', fontSize: 40, lineHeight: 1 }}>Bon service !</h2><div className="mute" style={{ marginTop: 8 }}>Connectez-vous avec l'identifiant donné par votre administrateur.</div></div>
        {s && <button type="button" className="btn soft" onClick={() => nav(home(s.user.role))}>Continuer en tant que {s.user.name}</button>}
        <label className="col" style={{ gap: 6 }}><span className="lbl">Adresse e-mail</span><input className="in" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" required /></label>
        <label className="col" style={{ gap: 6 }}><span className="lbl">Mot de passe</span><input className="in" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required /></label>
        {needOtp && <label className="col" style={{ gap: 6 }}><span className="lbl">Code de double authentification</span><input className="in" value={otp} onChange={e => setOtp(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="6 chiffres" autoFocus /></label>}
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn red" disabled={busy || !password || !email}>{busy ? 'Connexion…' : 'Ouvrir mon poste'}</button>
        <div className="mute" style={{ fontSize: 13 }}>Mot de passe perdu ? Demandez à votre administrateur de le réinitialiser.</div>
      </form></div>
    </div>
  );
}
