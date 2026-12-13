import React from 'react';
import { Link, useNavigate } from 'react-router-dom';

export const Logo = ({ color, size = 46 }) => <span className={color ? 'logo-chip' : undefined}><img className="logo-img" src="/brand/ci-gusta.webp" alt="Ci Gusta" style={{ height: color ? undefined : size }} /></span>;

export function Back({ to, label = 'Retour', variant = '' }) {
  const nav = useNavigate();
  return <button type="button" className={'back ' + variant} onClick={() => nav(to)} aria-label={label}><span aria-hidden="true">←</span><span className="bl">{label}</span></button>;
}

export const STATUS = { new: 'Reçue', preparing: 'En préparation', ready: 'Prête', served: 'Servie' };
export const StatusPill = ({ status }) => <span className={'st ' + status}>{STATUS[status]}</span>;

export const hhmm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export { Link };
