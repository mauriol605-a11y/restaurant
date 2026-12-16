import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { api, getStaff, setStaff } from '../api.js';
import { Avatar, Icon } from '../components.jsx';
import { uploadImage } from '../image.js';
import { ROLE_LABEL } from '../roles.js';

// « Mon compte » : mot de passe et double authentification. Disponible pour tous les postes.
export default function PasswordButton({ className = 'ws-quit', label = 'Mon compte', defaultOpen = false, open: openProp, onClose, hideTrigger = false, onProfile }) {
  const [tab, setTab] = useState(defaultOpen ? 'secu' : 'profil');
  const [me, setMe] = useState(() => getStaff()?.user || {});
  const [nameDraft, setNameDraft] = useState(me.name || '');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [openState, setOpen] = useState(defaultOpen);
  const open = openProp ?? openState;
  const [f, setF] = useState({ current: '', password: '', again: '' });
  const [msg, setMsg] = useState({ err: '', ok: '' });
  const [totp, setTotp] = useState(!!getStaff()?.user?.totp);
  const [setup, setSetup] = useState(null); // { secret, qr }
  const [code, setCode] = useState('');
  const [offPw, setOffPw] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const close = () => { setOpen(false); onClose?.(); setF({ current: '', password: '', again: '' }); setMsg({ err: '', ok: '' }); setSetup(null); setCode(''); setOffPw(''); setTab('profil'); };
  const fail = (e) => setMsg({ err: e.message, ok: '' });
  const keepTotp = (v) => { setTotp(v); const s = getStaff(); if (s) setStaff({ ...s, user: { ...s.user, totp: v, need2fa: v ? false : s.user.need2fa } }); if (v && defaultOpen) setTimeout(() => window.location.reload(), 1200); };

  const submit = async (e) => {
    e.preventDefault();
    if (f.password !== f.again) return setMsg({ err: 'Les deux mots de passe ne sont pas identiques.', ok: '' });
    try {
      await api('/auth/password', { method: 'PATCH', body: { current: f.current, password: f.password }, auth: true });
      setMsg({ err: '', ok: 'Mot de passe modifié. Vos autres appareils ont été déconnectés.' });
      const s0 = getStaff(); if (s0?.user?.mustChange) { setStaff({ ...s0, user: { ...s0.user, mustChange: false } }); setTimeout(() => window.location.reload(), 1200); }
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

  const saveProfile = async (patch) => {
    const r = await api('/auth/profile', { method: 'PATCH', body: patch, auth: true });
    const s0 = getStaff(); if (s0) setStaff({ ...s0, user: { ...s0.user, name: r.name, avatar: r.avatar } });
    setMe(m => ({ ...m, name: r.name, avatar: r.avatar })); setNameDraft(r.name); onProfile?.(r);
  };
  const pickPhoto = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setPhotoBusy(true); setMsg({ err: '', ok: '' });
    try { const url = await uploadImage(file, 'avatar'); await saveProfile({ avatar: url }); setMsg({ err: '', ok: 'Photo de profil mise à jour.' }); } catch (e2) { fail(e2); } finally { setPhotoBusy(false); }
  };
  const removePhoto = async () => { try { await saveProfile({ avatar: '' }); setMsg({ err: '', ok: 'Photo retirée.' }); } catch (e2) { fail(e2); } };
  const saveName = async (e) => { e.preventDefault(); try { await saveProfile({ name: nameDraft }); setMsg({ err: '', ok: 'Nom enregistré.' }); } catch (e2) { fail(e2); } };
  const strength = (() => { const p = f.password; let n = 0; if (p.length >= 10) n++; if (p.length >= 14) n++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) n++; if (/\d/.test(p)) n++; if (/[^A-Za-z0-9]/.test(p)) n++; return p ? Math.min(4, n) : 0; })();

  return (<>
    {!hideTrigger && <button className={className} onClick={() => setOpen(true)}>{label}</button>}
    {open && createPortal(<div className="modal" onClick={close}><div className="box pw-box acct" role="dialog" aria-label="Mon compte" onClick={e => e.stopPropagation()}>
      <div className="acct-hero">
        <button type="button" className="acct-x" aria-label="Fermer" onClick={close}><Icon name="x" size={20} /></button>
        <label className={'acct-photo' + (photoBusy ? ' busy' : '')} title="Changer la photo">
          <Avatar user={me} size={96} />
          <span className="acct-cam"><Icon name="camera" size={18} /></span>
          <input type="file" accept="image/*" onChange={pickPhoto} aria-label="Changer ma photo de profil" />
        </label>
        <h2 className="h">{me.name}</h2>
        <div className="acct-meta"><span className="acct-role">{ROLE_LABEL[me.role] || me.role}</span><span><Icon name="mail" size={14} />{me.email}</span></div>
        {me.avatar && <button type="button" className="acct-rm" onClick={removePhoto}>Retirer la photo</button>}
      </div>
      <div className="acct-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'profil'} className={tab === 'profil' ? 'on' : ''} onClick={() => setTab('profil')}><Icon name="user" size={16} />Profil</button>
        <button role="tab" aria-selected={tab === 'secu'} className={tab === 'secu' ? 'on' : ''} onClick={() => setTab('secu')}><Icon name="lock" size={16} />Sécurité</button>
      </div>
      <div className="acct-body">
        {msg.err && <div className="err" role="alert">{msg.err}</div>}
        {msg.ok && <div className="ok" role="status">{msg.ok}</div>}
        {tab === 'profil' && <>
          <form className="acct-card" onSubmit={saveName}>
            <b>Mes informations</b>
            <label className="col" style={{ gap: 6 }}><span className="lbl">Nom affiché</span><input className="in" value={nameDraft} onChange={e => setNameDraft(e.target.value)} minLength={2} maxLength={60} required /></label>
            <label className="col" style={{ gap: 6 }}><span className="lbl">Adresse e-mail (identifiant)</span><input className="in" value={me.email || ''} disabled /></label>
            <button className="btn red" disabled={!nameDraft.trim() || nameDraft.trim() === me.name}>Enregistrer</button>
          </form>
          <div className="acct-card"><b>Photo de profil</b><span className="mute" style={{ fontSize: 13.5 }}>Votre photo apparaît dans le menu et dans la liste du personnel. Choisissez une photo de visage, bien éclairée : elle est recadrée en carré.</span>
            <label className="btn soft sm acct-up"><Icon name="image" size={16} />{photoBusy ? 'Envoi…' : 'Choisir une photo'}<input type="file" accept="image/*" onChange={pickPhoto} hidden /></label></div>
        </>}
        {tab === 'secu' && <>
          <form className="acct-card" onSubmit={submit}>
            <b>Changer mon mot de passe</b>
            <label className="col" style={{ gap: 6 }}><span className="lbl">Mot de passe actuel</span><input className="in" type="password" autoComplete="current-password" value={f.current} onChange={set('current')} required /></label>
            <label className="col" style={{ gap: 6 }}><span className="lbl">Nouveau (10 caractères minimum)</span><input className="in" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} required minLength={10} /></label>
            <div className={'pwm s' + strength} aria-hidden="true"><i /><i /><i /><i /><span>{['', 'Faible', 'Moyen', 'Bon', 'Solide'][strength]}</span></div>
            <label className="col" style={{ gap: 6 }}><span className="lbl">Répétez le nouveau</span><input className="in" type="password" autoComplete="new-password" value={f.again} onChange={set('again')} required /></label>
            <button className="btn red">Enregistrer le mot de passe</button>
          </form>
          <div className="acct-card twofa">
            <div className="row" style={{ justifyContent: 'space-between' }}><b>Double authentification</b><span className={'pchip ' + (totp ? 'on' : '')}><Icon name="shield" size={14} />{totp ? 'Activée' : 'Désactivée'}</span></div>
            {!totp && !setup && <><span className="mute" style={{ fontSize: 13.5 }}>Protège votre compte même si votre mot de passe est volé : un code à 6 chiffres, généré par une application (Google Authenticator, Authy, Microsoft Authenticator), est demandé à chaque connexion. Recommandé pour le gérant.</span><button className="btn soft sm" onClick={startSetup}>Activer la double authentification</button></>}
            {setup && <>
              <span style={{ fontSize: 13.5 }}>1. Scannez ce code avec l'application d'authentification.<br />2. Saisissez le code à 6 chiffres qu'elle affiche.</span>
              <img src={setup.qr} alt="QR code à scanner avec l'application d'authentification" style={{ width: 180, height: 180, alignSelf: 'center' }} />
              <span className="mute" style={{ fontSize: 12.5, overflowWrap: 'anywhere' }}>Ou saisie manuelle : {setup.secret}</span>
              <div className="row"><input className="in" value={code} onChange={e => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="Code à 6 chiffres" aria-label="Code à 6 chiffres" /><button className="btn red auto" onClick={enable}>Valider</button></div>
            </>}
            {totp && <div className="row"><input className="in" type="password" value={offPw} onChange={e => setOffPw(e.target.value)} placeholder="Mot de passe pour désactiver" aria-label="Mot de passe pour désactiver" /><button className="btn line sm auto" onClick={disable} disabled={!offPw}>Désactiver</button></div>}
          </div>
        </>}
      </div>
    </div></div>, document.body)}
  </>);
}
