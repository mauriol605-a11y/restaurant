import React, { useEffect } from 'react';
import { BRAND } from './brand.js';
import { t, useLang, getLang, setLang } from './i18n.js';
import { Link, useNavigate } from 'react-router-dom';

export const LogoMark = ({ size = 40 }) => <svg viewBox="15 0 34 63" width={size * 0.54} height={size} aria-hidden="true" focusable="false" style={{ overflow: 'visible' }}><defs><linearGradient id="cg-cone" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F6C56E"/><stop offset="1" stopColor="#D2822A"/></linearGradient><linearGradient id="cg-straw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FBB6CB"/><stop offset="1" stopColor="#E8648F"/></linearGradient><linearGradient id="cg-van" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFFBF0"/><stop offset="1" stopColor="#F1D9A8"/></linearGradient><clipPath id="cg-clip"><path d="M21.5 33h21L32 61.5z"/></clipPath></defs><g><path d="M21.5 33h21L32 61.5z" fill="url(#cg-cone)"/><g clipPath="url(#cg-clip)" stroke="#B5671A" strokeWidth="1.3" strokeLinecap="round" opacity=".75"><path d="M18 36l22 22M24 33l22 22M30 33l16 16M18 46l10 10M44 36L26 58M38 33L22 49M46 40L32 54"/></g><path d="M20 31.5c0-6 5.3-10.5 12-10.5s12 4.5 12 10.5c0 1.2-.7 2.2-1.8 2.5-1.2-1.1-2.8-1.4-4.1-.4-1.4-1.3-3.4-1.3-4.7 0-1.3-1.3-3.3-1.3-4.7 0-1.3-1-2.9-.7-4.1.4-1.1-.3-1.6-1.3-1.6-2.5z" fill="url(#cg-straw)" stroke="#D9507F" strokeWidth="0.8"/><ellipse cx="25.5" cy="27" rx="3.2" ry="1.7" fill="#fff" opacity=".55" transform="rotate(-25 25.5 27)"/><circle cx="32" cy="18.5" r="9.5" fill="url(#cg-van)" stroke="#D9B87A" strokeWidth="1"/><ellipse cx="27.6" cy="15" rx="3" ry="1.6" fill="#fff" opacity=".8" transform="rotate(-30 27.6 15)"/><circle cx="32" cy="8.6" r="3.3" fill="#C8283C"/><circle cx="31" cy="7.6" r="1" fill="#fff" opacity=".6"/><path d="M32.4 5.5c.4-2 1.9-3.3 4.2-3.8" stroke="#4F7A2B" strokeWidth="1.5" fill="none" strokeLinecap="round"/></g></svg>;
export const Logo = ({ color, size = 46 }) => <span className={'logo' + (color ? ' logo-chip' : '')} role="img" aria-label={BRAND.name}><LogoMark size={Math.round(size * 1.05)} /><b className="h logo-t" style={{ fontSize: Math.round(size * 0.5) }}>{BRAND.name}</b></span>;

export function Back({ to, label = 'Retour', variant = '' }) {
  useLang();
  label = t(label);
  const nav = useNavigate();
  return <button type="button" className={'back ' + variant} onClick={() => nav(to)} aria-label={label}><Icon name="left" size={18} /><span className="bl">{label}</span></button>;
}

export const STATUS = { pending: 'À confirmer', new: 'Reçue', preparing: 'En préparation', ready: 'Prête', served: 'Servie', cancelled: 'Annulée' };
export const StatusPill = ({ status }) => { useLang(); return <span className={'st ' + status}>{t(STATUS[status])}</span>; };

// Choix de la langue (français / anglais) pour les clients.
export function LangSwitch({ className = '' }) {
  const l = useLang();
  return <div className={'langsw ' + className} role="group" aria-label="Langue / Language">{[['fr', 'FR', 'Français'], ['en', 'EN', 'English']].map(([k, s, n]) => <button key={k} type="button" lang={k} aria-pressed={l === k} aria-label={`${s} ${n}`} onClick={() => setLang(k)} className={l === k ? 'on' : ''}>{s}</button>)}</div>;
}

export const hhmm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export { Link };

const P = {
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
  receipt: <><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" /><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" /><path d="M12 17.5v-11" /></>,
  trash: <><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>,
  plus: <><path d="M5 12h14" /><path d="M12 5v14" /></>,
  minus: <path d="M5 12h14" />,
  right: <path d="m9 18 6-6-6-6" />,
  left: <><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></>,
  arrow: <><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></>,
  check: <path d="M20 6 9 17l-4-4" />,
  bag: <><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" /></>,
  user: <><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>,
  phone: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />,
  utensils: <><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" /><path d="M7 2v20" /><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" /></>,
  clock: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
  book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></>,
  chart: <><path d="M3 3v18h18" /><path d="m7 15 4-4 3 3 5-6" /></>,
  list: <><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" /></>,
  qr: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3M21 14v.01M14 21h3M21 17v4" /></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  help: <><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" /><path d="M12 17h.01" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  flame: <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3 0 1.4 1 2.5 2.5 2.5z" />,
  volume: <><path d="M11 5 6 9H2v6h4l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></>,
  mute: <><path d="M11 5 6 9H2v6h4l5 4z" /><path d="m22 9-6 6M16 9l6 6" /></>,
  play: <path d="M7 4.5v15l13-7.5z" fill="currentColor" />,
  expand: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  shrink: <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />,
  camera: <><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="4" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-8 9" /></>,
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  alert: <><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4" /><path d="M12 17h.01" /></>
};
export const Icon = ({ name, size = 22, stroke = 2.2 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ flex: 'none' }}>{P[name]}</svg>;

// Deux vrais gros boutons : appeler un serveur, demander l'addition.
export function CallButtons({ sent, onCall, onReset }) {
  useLang();
  useEffect(() => { if (!sent) return; const t = setTimeout(onReset, 30000); return () => clearTimeout(t); }, [sent]); // eslint-disable-line
  const B = ({ type, icon, cls, title, sub, done }) => {
    const on = sent === type;
    return (
      <button type="button" className={'call ' + cls + (on ? ' done' : '')} onClick={() => !on && onCall(type)} disabled={on} aria-live="polite">
        <span className="ico"><Icon name={on ? 'check' : icon} size={26} /></span>
        <span className="tx"><b>{t(on ? done : title)}</b><small>{t(on ? 'Merci de patienter un instant' : sub)}</small></span>
        {!on && <span className="go"><Icon name="right" size={22} /></span>}
      </button>
    );
  };
  return (
    <div className="calls">
      <B type="bill" icon="receipt" cls="bill" title="Demander l'addition" sub="Touchez ici : un serveur vous l'apporte" done="Addition demandée" />
      <B type="waiter" icon="bell" cls="waiter" title="Appeler un serveur" sub="Touchez ici : il vient à votre table" done="Serveur appelé" />
    </div>
  );
}


// Pastille d'un membre du personnel : sa photo, ou son initiale.
export function Avatar({ user, size = 36, className = '' }) {
  const st = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  return user?.avatar
    ? <img className={'av av-img ' + className} style={st} src={user.avatar} alt="" aria-hidden="true" />
    : <span className={'av ' + className} style={st} aria-hidden="true">{(user?.name || '?').trim().charAt(0).toUpperCase()}</span>;
}
