import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import AdminLayout from './AdminLayout.jsx';
import { ROLE_LABEL } from '../roles.js';

const BAD = /échec|verrouill/;
export default function Journal() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { api('/audit?limit=300', { auth: true }).then(setRows).catch(e => setErr(e.message)); }, []);
  const list = (rows || []).filter(r => !q || `${r.actor} ${r.action} ${r.detail}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <AdminLayout active="journal" title="Journal des actions" subtitle="Qui a fait quoi, et quand : connexions, annulations, encaissements, changements de carte et de comptes (conservé 180 jours).">
      {err && <div className="err" role="alert">{err}</div>}
      <input className="in" placeholder="Rechercher (nom, action, table…)" value={q} onChange={e => setQ(e.target.value)} aria-label="Rechercher dans le journal" />
      <div className="panel" style={{ padding: 0 }}>
        {!rows && !err && <div className="mute" style={{ padding: 20 }}>Chargement…</div>}
        {list.map(r => (
          <div key={r._id} className="jrow">
            <span className="mute jt">{new Date(r.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
            <span className={'jact' + (BAD.test(r.action) ? ' bad' : '')}>{r.action}</span>
            <span className="grow jd">{r.detail}</span>
            <span className="mute jw">{r.actor}{r.role && ROLE_LABEL[r.role] && ROLE_LABEL[r.role] !== r.actor ? ` · ${ROLE_LABEL[r.role]}` : ''}</span>
          </div>))}
        {rows && !list.length && <div className="mute" style={{ padding: 20 }}>Aucune entrée.</div>}
      </div>
    </AdminLayout>
  );
}

