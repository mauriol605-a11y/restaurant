import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useLive } from '../useLive.js';
import { Icon, Avatar } from '../components.jsx';
import { ROLE_LABEL } from '../roles.js';
import AdminLayout from './AdminLayout.jsx';

const MEDAL = ['🥇', '🥈', '🥉'];

// Tableau d'honneur : podium, utilisé aussi sur les tableaux de bord du personnel.
export function Podium({ top = [], year }) {
  if (!top.length) return <div className="mute">Pas encore assez de données de présence pour établir un classement.</div>;
  const order = [top[1], top[0], top[2]].filter(Boolean);
  return <div className="podium" role="list" aria-label={`Tableau d'honneur ${year || ''}`}>
    {order.map(r => <div key={r.id} role="listitem" className={'pod p' + r.rank}>
      <span className="medal" aria-hidden="true">{MEDAL[r.rank - 1]}</span>
      <Avatar user={r} size={r.rank === 1 ? 76 : 60} />
      <b>{r.name}</b><small>{ROLE_LABEL[r.role] || r.role}</small>
      <span className="pscore">{r.score}<i>/100</i></span>
      <span className="pstep" aria-hidden="true">{r.rank}</span>
    </div>)}
  </div>;
}

export default function Performance() {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [d, setD] = useState(null);
  const [honor, setHonor] = useState([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(() => {
    api(`/performance?year=${year}`, { auth: true }).then(setD).catch(e => setErr(e.message));
    api('/honor', { auth: true }).then(setHonor).catch(() => {});
  }, [year]);
  useEffect(() => { load(); }, [load]);
  useLive({ staff: true }, { 'presence:updated': load, 'honor:updated': load });
  const publish = async () => {
    if (!confirm(`Publier le tableau d'honneur ${year} ? Il sera visible par tout le personnel.`)) return;
    try { await api(`/honor/${year}`, { method: 'POST', auth: true }); setMsg(`Tableau d'honneur ${year} publié.`); load(); } catch (e) { setErr(e.message); }
  };
  const years = Array.from({ length: 4 }, (_, i) => thisYear - i);
  return (
    <AdminLayout title="Performance et tableau d'honneur" subtitle="Ponctualité, assiduité et activité de chaque employé, calculées automatiquement à partir des pointages vérifiés."
      action={<button className="act-btn primary" onClick={publish}><Icon name="shield" size={18} />Publier le tableau d'honneur {year}</button>}>
      {err && <div className="err" role="alert">{err}</div>}
      {msg && <div className="ok" role="status">{msg}</div>}
      <div className="seg" role="group" aria-label="Année" style={{ alignSelf: 'flex-start' }}>{years.map(y => <button key={y} className={y === year ? 'on' : ''} aria-pressed={y === year} onClick={() => setYear(y)}>{y}</button>)}</div>
      {d && <>
        <section className="dcard"><h2><Icon name="shield" size={18} />Classement {d.year}{d.saved ? ' · publié' : ' · provisoire'}</h2><Podium top={d.top} year={d.year} />
          <div className="chips">{['cuisine', 'salle'].map(r => d.best[r] && <span key={r} className="chip-st"><b>{d.best[r].name}</b>meilleur(e) {ROLE_LABEL[r].toLowerCase()}</span>)}</div></section>
        <section className="dcard"><h2><Icon name="list" size={18} />Détail par employé</h2>
          <div className="ptable-w"><table className="ptable"><thead><tr><th>#</th><th>Employé</th><th>Score</th><th>Ponctualité</th><th>Assiduité</th><th>Activité</th><th>Jours</th><th>Heures</th><th>Vérifiés</th></tr></thead>
            <tbody>{d.rows.map(r => <tr key={r.id}><td>{r.rank || '–'}</td><td><span className="who"><Avatar user={r} size={30} /><span><b>{r.name}</b><small>{ROLE_LABEL[r.role]}</small></span></span></td>
              <td><div className="sbar"><i style={{ width: (r.score || 0) + '%' }} /><b>{r.score ?? '–'}</b></div></td>
              <td>{r.punctuality != null ? r.punctuality + ' %' : '–'}{r.late > 0 && <small> {r.late} retard(s)</small>}</td><td>{r.attendance != null ? r.attendance + ' %' : '–'}</td>
              <td>{r.activity != null ? `${r.activity} %` : '–'}<small> {r.count} {r.role === 'cuisine' ? 'plats prêts' : 'services'}</small></td><td>{r.daysPresent}</td><td>{r.hours} h</td><td>{r.verified}</td></tr>)}</tbody></table></div>
          <span className="mute" style={{ fontSize: 13 }}>Score = ponctualité 40 % + assiduité 30 % + activité 30 % (comparée aux collègues du même poste). Sans horaire planifié, seule l'activité compte.</span>
        </section>
      </>}
      {honor.length > 0 && <section className="dcard"><h2><Icon name="calendar" size={18} />Tableaux d'honneur publiés</h2>
        {honor.map(h => <div key={h.year} className="honor-y"><b>{h.year}</b><Podium top={h.top} year={h.year} /><small className="mute">Publié le {new Date(h.savedAt).toLocaleDateString('fr-FR')} par {h.savedBy}</small></div>)}</section>}
    </AdminLayout>
  );
}
