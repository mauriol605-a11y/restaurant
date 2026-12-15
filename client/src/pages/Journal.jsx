import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import AdminLayout from './AdminLayout.jsx';
import { ROLE_LABEL } from '../roles.js';
import { getStaff } from '../api.js';

const BAD = /échec|verrouill/;
export default function Journal() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('actions');
  const [errors, setErrors] = useState(null);
  const root = getStaff()?.user?.role === 'superadmin';
  useEffect(() => { if (tab === 'erreurs' && !errors) api('/errors', { auth: true }).then(setErrors).catch(e => setErr(e.message)); }, [tab]); // eslint-disable-line
  useEffect(() => { api('/audit?limit=300', { auth: true }).then(setRows).catch(e => setErr(e.message)); }, []);
  const list = (rows || []).filter(r => !q || `${r.actor} ${r.action} ${r.detail}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <AdminLayout active="journal" title="Journal des actions" subtitle="Qui a fait quoi, et quand : connexions, annulations, encaissements, changements de carte et de comptes (conservé 180 jours).">
      {err && <div className="err" role="alert">{err}</div>}
      {root && <div className="row" style={{ gap: 8 }}>{[['actions', 'Actions'], ['erreurs', 'Erreurs du site']].map(([k, l]) => <button key={k} className={'opt' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}</div>}
      {tab === 'erreurs' ? <div className="panel" style={{ padding: 0 }}>
        {!errors && !err && <div className="mute" style={{ padding: 20 }}>Chargement…</div>}
        {errors && !errors.length && <div className="mute" style={{ padding: 20 }}>Aucune erreur enregistrée. 🎉</div>}
        {(errors || []).map(e => <div key={e._id} className="jrow"><span className="mute jt">{new Date(e.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span><span className="jact bad">{e.where}</span><span className="grow jd">{e.message}<div className="mute" style={{ fontSize: 12 }}>{e.extra}</div></span></div>)}
      </div> : <>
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
      </div></>}
    </AdminLayout>
  );
}


