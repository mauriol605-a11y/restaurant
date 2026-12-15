import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Icon } from '../components.jsx';

// Pointage de l'employé connecté : « Je suis arrivé » / « Je pars ».
export default function PunchButton({ className = 'punch', onDone }) {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/attendance/me', { auth: true }).then(setSt).catch(() => {}); }, []);
  if (!st) return null;
  const go = async () => {
    if (st.present && !confirm('Enregistrer votre départ ?')) return;
    setBusy(true);
    try { setSt(await api('/attendance/punch', { method: 'POST', auth: true })); onDone?.(); } catch { /* ignoré */ } finally { setBusy(false); }
  };
  return <button className={className + (st.present ? ' on' : '')} onClick={go} disabled={busy}>
    <Icon name={st.present ? 'logout' : 'check'} size={18} />
    <span>{st.present ? `Présent depuis ${new Date(st.since).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · Pointer mon départ` : 'Pointer mon arrivée'}</span>
  </button>;
}
