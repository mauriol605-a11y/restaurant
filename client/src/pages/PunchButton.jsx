import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Icon } from '../components.jsx';
import FaceModal from './FaceModal.jsx';
import { getGeo } from '../face.js';

// Pointage de l'employé connecté : « Pointer mon arrivée » / « Pointer mon départ ».
// Si son visage est enregistré, la caméra vérifie que c'est bien lui (et pas quelqu'un qui pointe à sa place).
export default function PunchButton({ className = 'punch', onDone }) {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState(false);
  const [done, setDone] = useState('');
  useEffect(() => { api('/attendance/me', { auth: true }).then(setSt).catch(() => {}); }, []);
  if (!st) return null;
  const plain = async () => {
    if (st.present && !confirm('Enregistrer votre départ ?')) return;
    setBusy(true);
    try { setSt(await api('/attendance/punch', { method: 'POST', auth: true })); onDone?.(); }
    catch (e) { if (e.needFace) setScan(true); else alert(e.message); }
    finally { setBusy(false); }
  };
  const verified = async (payload) => {
    try {
      const r = await api('/attendance/face/self', { method: 'POST', body: { ...payload, geo: await getGeo() }, auth: true });
      setSt(s => ({ ...s, present: r.kind === 'arrivée' ? true : r.kind === 'départ' ? false : s.present, since: r.since || s.since }));
      setDone(r.kind === 'déjà' ? 'Déjà pointé à l\'instant' : `${r.kind === 'arrivée' ? 'Arrivée' : 'Départ'} enregistré à ${new Date(r.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`);
      setTimeout(() => { setScan(false); setDone(''); onDone?.(); }, 2200);
    } catch (e) { setDone(e.message); setTimeout(() => setDone(''), 3000); }
  };
  const go = () => (st.face ? setScan(true) : plain());
  return <>
    <button className={className + (st.present ? ' on' : '')} onClick={go} disabled={busy}>
      <Icon name={st.present ? 'logout' : 'check'} size={18} />
      <span>{st.present ? `Présent depuis ${new Date(st.since).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · Pointer mon départ` : 'Pointer mon arrivée'}{st.face ? ' (visage)' : ''}</span>
    </button>
    {scan && <FaceModal title={st.present ? 'Pointer mon départ' : 'Pointer mon arrivée'} mode="verify" onResult={verified} onClose={() => { setScan(false); setDone(''); }}>
      <p className="mute" style={{ margin: 0, fontSize: 14 }}>Regardez la caméra. La reconnaissance vérifie que c'est bien vous.</p>
      {done && <div className={/enregistré|Déjà/.test(done) ? 'ok' : 'err'} role="status">{done}</div>}
    </FaceModal>}
  </>;
}
