import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useLive } from '../useLive.js';
import { Icon, Avatar } from '../components.jsx';
import { ROLE_LABEL } from '../roles.js';
import { Link } from 'react-router-dom';
import AdminLayout from './AdminLayout.jsx';
import FaceModal from './FaceModal.jsx';
import { getGeo } from '../face.js';

const hm = (d) => d ? new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
const dur = (m) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
const ymd = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const shiftDay = (s, n) => ymd(new Date(new Date(s + 'T12:00').getTime() + n * 864e5));
const label = (s) => new Date(s + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const STATUS = { present: ['Présent', 'ok'], parti: ['Parti', 'gone'], attendu: ['Attendu', 'wait'], absent: ['Absent', 'no'] };

export default function Presence() {
  const [day, setDay] = useState(() => ymd(new Date()));
  const [data, setData] = useState(null);
  const [week, setWeek] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [enroll, setEnroll] = useState(null); // personne dont on enregistre le visage
  const [consent, setConsent] = useState(false);
  const [photos, setPhotos] = useState(null);
  const [site, setSite] = useState(undefined);
  const [radius, setRadius] = useState(150);
  const [siteMsg, setSiteMsg] = useState('');
  useEffect(() => { api('/attendance/site', { auth: true }).then(v => { setSite(v); if (v?.radius) setRadius(v.radius); }).catch(() => setSite(null)); }, []);
  const setHere = async () => {
    setSiteMsg('Recherche de votre position…');
    const g = await getGeo(15000);
    if (!g) return setSiteMsg('Position refusée : autorisez la localisation dans le navigateur.');
    try { setSite(await api('/attendance/site', { method: 'PUT', auth: true, body: { lat: g.lat, lng: g.lng, radius: Number(radius), customerCheck: !!site?.customerCheck } })); setSiteMsg('Lieu de travail enregistré : seuls les pointages faits ici seront « vérifiés ».'); } catch (e) { setSiteMsg(e.message); }
  };
  const toggleCustomers = async (v) => { try { setSite(await api('/attendance/site', { method: 'PUT', auth: true, body: { lat: site.lat, lng: site.lng, radius: site.radius, customerCheck: v } })); setSiteMsg(v ? 'Contrôle de position des clients activé.' : 'Contrôle de position des clients désactivé.'); } catch (e) { setSiteMsg(e.message); } };
  const clearSite = async () => { try { await api('/attendance/site', { method: 'PUT', auth: true, body: { lat: null } }); setSite(null); setSiteMsg('Lieu de travail retiré.'); } catch (e) { setSiteMsg(e.message); } };
  const saveFace = async (payload) => {
    try { await api(`/face/enroll/${enroll.id}`, { method: 'POST', auth: true, body: { ...payload, consent: true } }); setEnroll(null); setConsent(false); load(); }
    catch (e) { setEnroll(null); setConsent(false); setErr(e.message); }
  };
  const eraseFace = async (p) => { if (!confirm(`Effacer le visage enregistré de ${p.name} ?`)) return; try { await api(`/face/${p.id}`, { method: 'DELETE', auth: true }); load(); } catch (e) { setErr(e.message); } };
  const showPhotos = async (p) => { try { setPhotos({ name: p.name, list: await api(`/attendance/photos?userId=${p.id}&date=${day}`, { auth: true }) }); } catch (e) { setErr(e.message); } };
  const load = useCallback(() => {
    api(`/attendance?date=${day}`, { auth: true }).then(setData).catch(e => setErr(e.message));
    api(`/attendance/week?to=${day}`, { auth: true }).then(setWeek).catch(() => {});
  }, [day]);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);
  useLive({ staff: true }, { 'presence:updated': load, connect: load });
  const isToday = day === ymd(new Date());
  const toggle = async (p) => {
    const act = p.status === 'present' ? 'le départ' : 'l\'arrivée';
    if (!confirm(`Enregistrer ${act} de ${p.name} maintenant ?`)) return;
    setBusy(p.id);
    try { await api(`/attendance/${p.id}/punch`, { method: 'POST', auth: true }); load(); } catch (e) { setErr(e.message); } finally { setBusy(''); }
  };
  const people = data?.people || [];
  const total = people.reduce((s, p) => s + p.minutes, 0);
  const stats = [
    ['Présents maintenant', data ? data.present : '–', 't', 'check'],
    ['Horaires prévus', data ? data.planned : '–', 'b', 'calendar'],
    ['Retards / absences', data ? data.late : '–', 'p', 'alert'],
    ['Heures du jour', data ? dur(total) : '–', 'o', 'clock']
  ];
  return (
    <AdminLayout active="presence" title="Présence du personnel" subtitle="Qui est là, à quelle heure chacun est arrivé et reparti. Chaque employé pointe depuis son menu.">
      {err && <div className="err" role="alert">{err}</div>}
      <div className="fbanner"><Icon name="shield" size={22} /><div><b>Pointage par reconnaissance faciale</b><span>Enregistrez le visage de chaque employé devant lui. Ensuite, il pointe en se plaçant devant l'écran de la borne : le visage est comparé, et un petit contrôle (clignement ou mouvement de tête) bloque les photos.</span></div><Link to="/pointage" className="act-btn primary"><Icon name="user" size={18} />Ouvrir la borne</Link></div>
      <div className="sitecard"><div><b><Icon name="list" size={18} />Lieu de travail</b><span>{site ? `Défini · rayon ${site.radius} m. Depuis un téléphone, le pointage n'est accepté que sur place.` : 'Non défini : les pointages par téléphone ne sont pas contrôlés (la borne reste sûre). Placez-vous au restaurant puis définissez le lieu.'}</span>{site && <label className="sitechk"><input type="checkbox" checked={!!site.customerCheck} onChange={e => toggleCustomers(e.target.checked)} /><span>Anti-fraude clients : une commande passée hors du restaurant est bloquée ou confirmée par un serveur</span></label>}{siteMsg && <span role="status" className="sitemsg">{siteMsg}</span>}</div><label className="col" style={{ gap: 4 }}><span className="lbl">Rayon (m)</span><input className="in" type="number" min="30" max="2000" value={radius} onChange={e => setRadius(e.target.value)} style={{ width: 96 }} /></label><button className="btn soft sm" onClick={setHere}>Définir ici</button>{site && <button className="tlink danger" onClick={clearSite}>Retirer</button>}</div>
      <div className="pday">
        <button className="ico-btn" aria-label="Jour précédent" onClick={() => setDay(shiftDay(day, -1))}><Icon name="left" size={20} /></button>
        <div className="pday-l"><b>{isToday ? "Aujourd'hui" : label(day)}</b>{isToday && <span className="mute">{label(day)}</span>}</div>
        <button className="ico-btn" aria-label="Jour suivant" disabled={isToday} onClick={() => setDay(shiftDay(day, 1))}><Icon name="right" size={20} /></button>
        {!isToday && <button className="act-btn" onClick={() => setDay(ymd(new Date()))}>Aujourd'hui</button>}
      </div>
      <div className="jstats">{stats.map(([l, v, t, ic]) => <div key={l} className="jstat"><span className={'kp-ic ' + t}><Icon name={ic} size={20} /></span><div><span className="lbl">{l}</span><b className="h">{v}</b></div></div>)}</div>
      <div className="panel jpanel">
        {!data && !err && <div className="mute jempty">Chargement…</div>}
        {data && !people.length && <div className="mute jempty">Aucun employé. Créez les comptes dans « Comptes du personnel ».</div>}
        {people.map(p => { const [txt, cls] = STATUS[p.status]; return (
          <div key={p.id} className="pline">
            <Avatar user={p} size={44} className={'pav ' + cls} />
            <div className="pmain">
              <b>{p.name}</b>
              <span className="mute">{ROLE_LABEL[p.role] || p.role}{p.shifts.length > 0 && ` · prévu ${p.shifts.map(s => `${s.start}–${s.end}`).join(', ')}`}</span>
            </div>
            <div className="ptimes">
              {p.firstIn ? <span>Arrivé <b>{hm(p.firstIn)}</b>{p.lastOut && p.status !== 'present' ? <> · parti <b>{hm(p.lastOut)}</b></> : null}</span> : <span className="mute">{p.lastLoginAt ? `Dernière connexion ${new Date(p.lastLoginAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${hm(p.lastLoginAt)}` : 'Jamais connecté'}</span>}
              {p.minutes > 0 && <small className="mute">{dur(p.minutes)} travaillées{p.manual ? ' · saisie manuelle' : ''}</small>}
            </div>
            <span className={'pst ' + cls}>{txt}{p.late && p.status !== 'present' ? ' · en retard' : ''}{p.late && p.status === 'present' ? ' · arrivé en retard' : ''}</span>
            {p.firstIn && <div className="pverif">{p.verified ? <span className="vchip ok"><Icon name="shield" size={14} />Vérifié · visage {p.place === 'borne' ? 'à la borne' : 'sur le lieu de travail'}</span> : p.viaFace ? <span className="vchip">Visage reconnu · lieu non contrôlé</span> : <span className="vchip warn">Non vérifié par le visage</span>}{p.onTime && <span className="vchip ok"><Icon name="check" size={14} />À l'heure</span>}</div>}
            <div className="pface"><span className={'pchip ' + (p.face ? 'on' : '')}><Icon name="shield" size={14} />{p.face ? 'Visage enregistré' : 'Visage non enregistré'}</span>{p.viaFace && <span className="pchip on">Pointé par le visage</span>}<button className="tlink" onClick={() => { setConsent(false); setEnroll(p); }}>{p.face ? 'Refaire le visage' : 'Enregistrer le visage'}</button>{p.face && <button className="tlink danger" onClick={() => eraseFace(p)}>Effacer</button>}{p.photos > 0 && <button className="tlink" onClick={() => showPhotos(p)}>Voir les photos ({p.photos})</button>}</div>
            {isToday && <button className="btn sm line pbtn" disabled={busy === p.id} onClick={() => toggle(p)}>{p.status === 'present' ? 'Marquer le départ' : 'Marquer présent'}</button>}
          </div>); })}
      </div>
      {week && <>
        <h2 className="jdh">Heures sur 7 jours</h2>
        <div className="panel" style={{ overflowX: 'auto' }}>
          <table className="tbl-staff">
            <thead><tr><th>Employé</th>{week.days.map(d => <th key={d}>{new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })}</th>)}<th>Total</th></tr></thead>
            <tbody>{week.people.map(p => <tr key={p.id}><td>{p.name}</td>{p.minutes.map((m, i) => <td key={i} className={m ? '' : 'mute'}>{m ? dur(m) : '–'}</td>)}<td><b>{dur(p.minutes.reduce((a, b) => a + b, 0))}</b></td></tr>)}</tbody>
          </table>
        </div>
      </>}
      {enroll && <FaceModal title={`Visage de ${enroll.name}`} mode="enroll" hold={!consent} onResult={saveFace} onClose={() => { setEnroll(null); setConsent(false); }}>
        <label className="consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>{enroll.name} a été informé(e) et accepte que son visage soit utilisé pour contrôler ses pointages. Seul un gabarit chiffré en nombres est conservé, pas sa photo. Elle ou il peut demander l'effacement à tout moment.</span></label>
        {consent ? <div className="mute" style={{ fontSize: 14 }}>Placez {enroll.name} devant la caméra, seul(e) dans l'image, dans un endroit bien éclairé.</div> : <div className="warnbox">Cochez la case pour commencer.</div>}
      </FaceModal>}
      {photos && <div className="modal" onClick={() => setPhotos(null)}><div className="box pw-box" role="dialog" aria-label="Photos de pointage" onClick={e => e.stopPropagation()}>
        <h2 className="h" style={{ margin: 0, fontSize: 22 }}>Preuves de pointage · {photos.name}</h2>
        {!photos.list.length && <div className="mute">Aucune photo ce jour-là.</div>}
        <div className="pph">{photos.list.map(x => <figure key={x.id}>{x.thumb ? <img src={x.thumb} alt={`${photos.name}, pointage de ${hm(x.start)}`} /> : <div className="nophoto">Pas de photo</div>}<figcaption>{hm(x.start)}{x.end ? ` → ${hm(x.end)}` : ''}<small>{x.method === 'visage' ? `Visage${x.score != null ? ` · distance ${x.score}` : ''}` : x.method === 'manuel' ? `Saisi par ${x.by}` : 'Pointage simple'}</small></figcaption></figure>)}</div>
        <button className="btn line sm" onClick={() => setPhotos(null)}>Fermer</button>
      </div></div>}
    </AdminLayout>
  );
}
