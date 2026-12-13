import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';

export const Logo = ({ color, size = 46 }) => <span className={color ? 'logo-chip' : undefined}><img className="logo-img" src="/brand/ci-gusta.webp" alt="Ci Gusta" style={{ height: color ? undefined : size }} /></span>;

export function Back({ to, label = 'Retour', variant = '' }) {
  const nav = useNavigate();
  return <button type="button" className={'back ' + variant} onClick={() => nav(to)} aria-label={label}><Icon name="left" size={18} /><span className="bl">{label}</span></button>;
}

export const STATUS = { new: 'Reçue', preparing: 'En préparation', ready: 'Prête', served: 'Servie' };
export const StatusPill = ({ status }) => <span className={'st ' + status}>{STATUS[status]}</span>;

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
  alert: <><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4" /><path d="M12 17h.01" /></>
};
export const Icon = ({ name, size = 22, stroke = 2.2 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ flex: 'none' }}>{P[name]}</svg>;

// Deux vrais gros boutons : appeler un serveur, demander l'addition.
export function CallButtons({ sent, onCall, onReset }) {
  useEffect(() => { if (!sent) return; const t = setTimeout(onReset, 30000); return () => clearTimeout(t); }, [sent]); // eslint-disable-line
  const B = ({ type, icon, cls, title, sub, done }) => {
    const on = sent === type;
    return (
      <button type="button" className={'call ' + cls + (on ? ' done' : '')} onClick={() => !on && onCall(type)} disabled={on} aria-live="polite">
        <span className="ico"><Icon name={on ? 'check' : icon} size={26} /></span>
        <span className="tx"><b>{on ? done : title}</b><small>{on ? 'Merci de patienter un instant' : sub}</small></span>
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

