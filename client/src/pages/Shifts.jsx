import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import AdminLayout from './AdminLayout.jsx';
import { ROLE_LABEL } from '../roles.js';

const ymd = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const monday = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const hours = (s) => { const [a, b] = [s.start, s.end].map(t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))); return (b - a) / 60; };

// Planning de la semaine : qui travaille quand, et le total d'heures par personne.
export default function Shifts() {
  const [week, setWeek] = useState(monday(new Date()));
  const [users, setUsers] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [form, setForm] = useState(null);
  const [err, setErr] = useState('');
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(week); d.setDate(d.getDate() + i); return d; });
  const from = ymd(days[0]), to = ymd(days[6]);
  const load = useCallback(() => { api(`/shifts?from=${from}&to=${to}`, { auth: true }).then(setShifts).catch(e => setErr(e.message)); }, [from, to]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api('/staff-list', { auth: true }).then(setUsers).catch(() => {}); }, []);
  const add = async (e) => {
    e.preventDefault(); setErr('');
    try { await api('/shifts', { method: 'POST', body: form, auth: true }); setForm(null); load(); } catch (e2) { setErr(e2.message); }
  };
  const del = async (s) => { if (!confirm(`Supprimer l'horaire de ${s.userName} le ${s.date} ?`)) return; try { await api(`/shifts/${s._id}`, { method: 'DELETE', auth: true }); load(); } catch (e) { setErr(e.message); } };
  const total = {};
  for (const s of shifts) total[s.userName] = (total[s.userName] || 0) + hours(s);
  const move = (n) => { const d = new Date(week); d.setDate(d.getDate() + n * 7); setWeek(d); };
  return (
    <AdminLayout active="horaires" title="Horaires du personnel" subtitle="Le planning de la semaine. Chaque employé voit le sien dans « Aide »." action={<button className="btn white auto" onClick={() => window.print()}>Imprimer</button>}>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="panel row wrap" style={{ gap: 10 }}>
        <button className="btn line sm auto" onClick={() => move(-1)}>← Semaine précédente</button>
        <b className="grow" style={{ textAlign: 'center' }}>Du {days[0].toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} au {days[6].toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</b>
        <button className="btn line sm auto" onClick={() => move(1)}>Semaine suivante →</button>
      </div>
      <div className="week">
        {days.map(d => { const k = ymd(d); const list = shifts.filter(s => s.date === k); return (
          <section key={k} className="wday panel" aria-label={d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })}>
            <div className="h" style={{ fontSize: 16, textTransform: 'capitalize' }}>{d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })}</div>
            {!list.length && <div className="mute" style={{ fontSize: 13 }}>Personne</div>}
            {list.map(s => <div key={s._id} className="shift"><b>{s.userName}</b><span>{s.start}–{s.end}</span><small>{ROLE_LABEL[s.role]}{s.note ? ' · ' + s.note : ''}</small><button className="x no-print" onClick={() => del(s)} aria-label={`Supprimer l'horaire de ${s.userName}`}>×</button></div>)}
            <button className="btn soft sm no-print" onClick={() => setForm({ userId: users[0]?.id || '', date: k, start: '10:00', end: '18:00', note: '' })}>+ Ajouter</button>
          </section>); })}
      </div>
      {form && <form className="panel col" onSubmit={add} style={{ maxWidth: 460 }}>
        <b className="h" style={{ fontSize: 20 }}>Nouvel horaire</b>
        <label className="col" style={{ gap: 6 }}><span className="lbl">Employé</span><select className="in" value={form.userId} onChange={e => setForm({ ...form, userId: e.target.value })} required>{users.map(u => <option key={u.id} value={u.id}>{u.name} ({ROLE_LABEL[u.role]})</option>)}</select></label>
        <div className="row"><label className="col grow" style={{ gap: 6 }}><span className="lbl">Jour</span><input className="in" type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} required /></label>
          <label className="col grow" style={{ gap: 6 }}><span className="lbl">De</span><input className="in" type="time" value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} required /></label>
          <label className="col grow" style={{ gap: 6 }}><span className="lbl">À</span><input className="in" type="time" value={form.end} onChange={e => setForm({ ...form, end: e.target.value })} required /></label></div>
        <label className="col" style={{ gap: 6 }}><span className="lbl">Note (facultatif)</span><input className="in" value={form.note} maxLength={100} onChange={e => setForm({ ...form, note: e.target.value })} placeholder="ex. service du soir" /></label>
        <div className="row"><button className="btn red">Ajouter</button><button type="button" className="btn line" onClick={() => setForm(null)}>Annuler</button></div>
      </form>}
      <div className="panel">
        <b className="h" style={{ fontSize: 20 }}>Heures de la semaine</b>
        {!Object.keys(total).length && <div className="mute" style={{ marginTop: 8 }}>Aucun horaire cette semaine.</div>}
        <div className="col" style={{ gap: 8, marginTop: 10 }}>{Object.entries(total).map(([n, h]) => <div key={n} className="row"><span className="grow">{n}</span><b>{Math.round(h * 10) / 10} h</b></div>)}</div>
      </div>
    </AdminLayout>
  );
}
