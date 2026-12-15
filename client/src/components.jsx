import React, { useEffect } from 'react';
import { t, useLang, getLang, setLang } from './i18n.js';
import { Link, useNavigate } from 'react-router-dom';

export const Logo = ({ color, size = 46 }) => <span className={color ? 'logo-chip' : undefined}><img className="logo-img" src="/brand/ci-gusta.webp" alt="Ci Gusta" style={{ height: color ? undefined : size }} /></span>;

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

