import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api, getStaff, logout } from '../api.js';
import { Logo, Icon } from '../components.jsx';
import FaceScanner from './FaceScanner.jsx';

const wait = (ms) => new Promise(r => setTimeout(r, ms));
const hm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

// Borne de pointage : l'employé se place devant l'écran, le visage est reconnu, l'arrivée ou le départ est enregistré.
export default function Kiosk() {
  const nav = useNavigate();
  const s = getStaff();
  const [res, setRes] = useState(null);
  const [recent, setRecent] = useState([]);
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  if (!s || !['borne', 'gerant', 'superadmin'].includes(s.user.role)) return <Navigate to="/staff" replace />;
  const boss = s.user.role !== 'borne';

  const handle = async (payload) => {
    let r;
    try {
      const x = await api('/attendance/face', { method: 'POST', body: payload, auth: true });
      r = { ok: true, ...x };
      if (x.kind !== 'déjà') setRecent(a => [{ name: x.name, kind: x.kind, at: x.at }, ...a].slice(0, 6));
    } catch (e) { r = { ok: false, error: e.message }; }
    setRes(r);
    await wait(r.ok ? 4500 : 3500);
    setRes(null);
  };
  return (
    <div className="kiosk">
      <header className="k-top">
        <Logo size={40} />
        <div className="k-clock"><b>{now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</b><span>{now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
        <div className="k-act">
          {boss && <button className="ico-btn dark" title="Retour" aria-label="Retour" onClick={() => nav(-1)}><Icon name="left" size={20} /></button>}
          <button className="ico-btn dark" title="Se déconnecter" aria-label="Se déconnecter" onClick={() => logout().then(() => nav('/staff'))}><Icon name="logout" size={20} /></button>
        </div>
      </header>
      <main className="k-main">
        <h1 className="h">Pointage du personnel</h1>
        <p>Placez-vous devant l'écran et regardez la caméra. Votre arrivée ou votre départ est enregistré après la reconnaissance du visage.</p>
        <div className="k-stage">
          <FaceScanner mode="verify" loop onResult={handle} paused={!!res} />
          {res && <div className={'k-res ' + (res.ok ? (res.kind === 'départ' ? 'out' : 'in') : 'no')} role="status">
            {res.ok ? <>
              <Icon name={res.kind === 'départ' ? 'logout' : 'check'} size={56} stroke={3} />
              <b>{res.kind === 'déjà' ? `${res.name}, c'est déjà noté` : `${res.kind === 'départ' ? 'Au revoir' : 'Bonjour'} ${res.name}`}</b>
              <span>{res.kind === 'déjà' ? 'Pointage enregistré à l\'instant' : `${res.kind === 'départ' ? 'Départ' : 'Arrivée'} enregistré à ${hm(res.at)}`}</span>
            </> : <><Icon name="alert" size={56} stroke={3} /><b>{res.error}</b><span>Réessayez ou prévenez le gérant.</span></>}
          </div>}
        </div>
        {recent.length > 0 && <ul className="k-recent" aria-label="Derniers pointages">{recent.map((r, i) => <li key={i}><b>{r.name}</b><span>{r.kind === 'départ' ? 'Départ' : 'Arrivée'} · {hm(r.at)}</span></li>)}</ul>}
      </main>
    </div>
  );
}
