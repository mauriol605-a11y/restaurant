import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { api, getStaff, setStaff } from '../api.js';

// « Mon compte » : mot de passe et double authentification. Disponible pour tous les postes.
export default function PasswordButton({ className = 'ws-quit', label = 'Mon compte', defaultOpen = false, open: openProp, onClose, hideTrigger = false }) {
  const [openState, setOpen] = useState(defaultOpen);
  const open = openProp ?? openState;
  const [f, setF] = useState({ current: '', password: '', again: '' });
  const [msg, setMsg] = useState({ err: '', ok: '' });
  const [totp, setTotp] = useState(!!getStaff()?.user?.totp);
  const [setup, setSetup] = useState(null); // { secret, qr }
  const [code, setCode] = useState('');
  const [offPw, setOffPw] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const close = () => { setOpen(false); onClose?.(); setF({ current: '', password: '', again: '' }); setMsg({ err: '', ok: '' }); setSetup(null); setCode(''); setOffPw(''); };
  const fail = (e) => setMsg({ err: e.message, ok: '' });
  const keepTotp = (v) => { setTotp(v); const s = getStaff(); if (s) setStaff({ ...s, user: { ...s.user, totp: v, need2fa: v ? false : s.user.need2fa } }); if (v && defaultOpen) setTimeout(() => window.location.reload(), 1200); };

  const submit = async (e) => {
    e.preventDefault();
    if (f.password !== f.again) return setMsg({ err: 'Les deux mots de passe ne sont pas identiques.', ok: '' });
    try {
      await api('/auth/password', { method: 'PATCH', body: { current: f.current, password: f.password }, auth: true });
      setMsg({ err: '', ok: 'Mot de passe modifié. Vos autres appareils ont été déconnectés.' });
      setF({ current: '', password: '', again: '' });
    } catch (e2) { fail(e2); }
  };
  const startSetup = async () => {
    try { const r = await api('/auth/2fa/setup', { method: 'POST', auth: true }); setSetup({ secret: r.secret, qr: await QRCode.toDataURL(r.otpauth, { margin: 1, width: 220 }) }); setMsg({ err: '', ok: '' }); } catch (e) { fail(e); }
  };
  const enable = async () => {
    try { await api('/auth/2fa/enable', { method: 'POST', body: { code }, auth: true }); keepTotp(true); setSetup(null); setCode(''); setMsg({ err: '', ok: 'Double authentification activée. Elle sera demandée à chaque connexion.' }); } catch (e) { fail(e); }
  };
  const disable = async () => {
    try { await api('/auth/2fa/disable', { method: 'POST', body: { password: offPw }, auth: true }); keepTotp(false); setOffPw(''); setMsg({ err: '', ok: 'Double authentification désactivée.' }); } catch (e) { fail(e); }
  };

  return (<>
    {!hideTrigger && <button className={className} onClick={() => setOpen(true)}>{label}</button>}
    {open && createPortal(<div className="modal" onClick={close}><div className="box pw-box" role="dialog" aria-label="Mon compte" onClick={e => e.stopPropagation()} style={{ maxHeight: '90vh', overflow: 'auto' }}>
      <h2 className="h" style={{ margin: 0, fontSize: 24 }}>Mon compte</h2>
      <form className="col" style={{ gap: 12 }} onSubmit={submit}>
        <b>Changer mon mot de passe</b>
        <label className="col" style={{ gap: 6 }}><span className="lbl">Mot de passe actuel</span><input className="in" type="password" autoComplete="current-password" value={f.current} onChange={set('current')} required /></label>
        <label className="col" style={{ gap: 6 }}><span className="lbl">Nouveau (10 caractères minimum)</span><input className="in" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} required minLength={10} /></label>
        <label className="col" style={{ gap: 6 }}><span className="lbl">Répétez le nouveau</span><input className="in" type="password" autoComplete="new-password" value={f.again} onChange={set('again')} required /></label>
        <button className="btn red">Enregistrer le mot de passe</button>
      </form>
      <div className="twofa">
        <b>Double authentification {totp ? '· activée ✓' : '· désactivée'}</b>
        {!totp && !setup && <><span className="mute" style={{ fontSize: 13.5 }}>Protège votre compte même si votre mot de passe est volé : un code à 6 chiffres, généré par une application (Google Authenticator, Authy, Microsoft Authenticator), est demandé à chaque connexion. Recommandé pour le gérant.</span><button className="btn soft sm" onClick={startSetup}>Activer la double authentification</button></>}
        {setup && <>
          <span style={{ fontSize: 13.5 }}>1. Scannez ce code avec l'application d'authentification.<br />2. Saisissez le code à 6 chiffres qu'elle affiche.</span>
          <img src={setup.qr} alt="QR code à scanner avec l'application d'authentification" style={{ width: 180, height: 180, alignSelf: 'center' }} />
          <span className="mute" style={{ fontSize: 12.5, overflowWrap: 'anywhere' }}>Ou saisie manuelle : {setup.secret}</span>
          <div className="row"><input className="in" value={code} onChange={e => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="Code à 6 chiffres" aria-label="Code à 6 chiffres" /><button className="btn red auto" onClick={enable}>Valider</button></div>
        </>}
        {totp && <div className="row"><input className="in" type="password" value={offPw} onChange={e => setOffPw(e.target.value)} placeholder="Mot de passe pour désactiver" aria-label="Mot de passe pour désactiver" /><button className="btn line sm auto" onClick={disable} disabled={!offPw}>Désactiver</button></div>}
      </div>
      {msg.err && <div className="err" role="alert">{msg.err}</div>}
      {msg.ok && <div className="ok" role="status">{msg.ok}</div>}
      <button type="button" className="btn line sm" onClick={close}>Fermer</button>
    </div></div>, document.body)}
  </>);
}
