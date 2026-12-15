import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import AdminLayout from './AdminLayout.jsx';

// Plan de salle : le gérant ajoute, renomme, regroupe par zone (Salle, Terrasse, Glacier…) ou retire des tables.
export default function TablesAdmin() {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  useEffect(() => { api('/tables/config', { auth: true }).then(setList).catch(e => setErr(e.message)); }, []);
  const upd = (i, k, v) => { setOk(''); setList(l => l.map((t, j) => j === i ? { ...t, [k]: v } : t)); };
  const add = () => setList(l => [...l, { number: Math.max(0, ...l.map(t => t.number)) + 1, label: '', zone: l.at(-1)?.zone || 'Salle', seats: 4 }]);
  const addMany = () => { const n = Number(prompt('Combien de tables ajouter ?', '5')); if (n > 0 && n <= 100) setList(l => { const z = l.at(-1)?.zone || 'Salle'; let m = Math.max(0, ...l.map(t => t.number)); return [...l, ...Array.from({ length: n }, () => ({ number: ++m, label: '', zone: z, seats: 4 }))]; }); };
  const del = (i) => { setOk(''); setList(l => l.filter((_, j) => j !== i)); };
  const save = async () => {
    setErr(''); setOk('');
    try { setList(await api('/tables/config', { method: 'PUT', body: { tables: list.map(t => ({ ...t, number: Number(t.number), seats: Number(t.seats) })) }, auth: true })); setOk('Plan enregistré. Pensez à imprimer les QR codes des nouvelles tables.'); } catch (e) { setErr(e.message); }
  };
  const zones = [...new Set((list || []).map(t => t.zone))];
  return (
    <AdminLayout active="tables" title="Plan de salle" subtitle="Vos tables, regroupées par zone : Salle, Terrasse, Glacier…" action={<button className="btn red auto" onClick={save} disabled={!list}>Enregistrer</button>}>
      {err && <div className="err" role="alert">{err}</div>}
      {ok && <div className="ok" role="status">{ok}</div>}
      <div className="panel col" style={{ gap: 0, padding: 0 }}>
        <div className="trow thead"><span>N°</span><span>Nom affiché (facultatif)</span><span>Zone</span><span>Places</span><span /></div>
        {(list || []).map((t, i) => (
          <div key={i} className="trow">
            <input className="in" type="number" min="1" max="999" value={t.number} onChange={e => upd(i, 'number', e.target.value)} aria-label={`Numéro de la ligne ${i + 1}`} />
            <input className="in" value={t.label} maxLength={20} onChange={e => upd(i, 'label', e.target.value)} placeholder="ex. Terrasse 1" aria-label={`Nom de la table ${t.number}`} />
            <input className="in" list="zones" value={t.zone} maxLength={30} onChange={e => upd(i, 'zone', e.target.value)} aria-label={`Zone de la table ${t.number}`} />
            <input className="in" type="number" min="1" max="50" value={t.seats} onChange={e => upd(i, 'seats', e.target.value)} aria-label={`Places de la table ${t.number}`} />
            <button className="btn line sm" onClick={() => del(i)} aria-label={`Retirer la table ${t.number}`}>Retirer</button>
          </div>))}
        <datalist id="zones">{zones.map(z => <option key={z} value={z} />)}</datalist>
      </div>
      <div className="row"><button className="btn soft sm auto" onClick={add}>+ Une table</button><button className="btn soft sm auto" onClick={addMany}>+ Plusieurs tables</button></div>
      <div className="mute" style={{ fontSize: 14 }}>Une table ne peut pas être retirée tant qu'elle a des commandes en cours ou non encaissées. Les codes de table (QR) se règlent dans « QR codes des tables ».</div>
    </AdminLayout>
  );
}
