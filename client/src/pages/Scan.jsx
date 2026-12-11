import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import jsQR from 'jsqr';
import { BRAND } from '../brand.js';

// Extrait un numéro de table d'un QR (« https://site/t/12 », « /t/12 » ou « 12 »).
export function tableFromQr(text) {
  const m = String(text).match(/\/t\/(\d{1,3})(?:\b|$)/) || String(text).trim().match(/^(\d{1,3})$/);
  return m ? Number(m[1]) : null;
}

export default function Scan() {
  const nav = useNavigate();
  const video = useRef(null);
  const [state, setState] = useState('start'); // start | on | off
  const [msg, setMsg] = useState('');
  const [table, setTable] = useState('');
  const [manual, setManual] = useState(false);

  useEffect(() => {
    let stream, timer, stopped = false;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setState('off'); setMsg('La caméra n\'est pas disponible sur cet appareil.'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (stopped) return stream.getTracks().forEach(t => t.stop());
        video.current.srcObject = stream; await video.current.play(); setState('on');
        timer = setInterval(() => {
          const v = video.current;
          if (!v || v.videoWidth === 0) return;
          canvas.width = v.videoWidth; canvas.height = v.videoHeight;
          ctx.drawImage(v, 0, 0);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(img.data, img.width, img.height);
          if (code) {
            const t = tableFromQr(code.data);
            if (t) { clearInterval(timer); nav(`/t/${t}`); } else setMsg('Ce QR code n\'est pas celui d\'une table.');
          }
        }, 300);
      } catch {
        setState('off'); setMsg('Caméra non autorisée. Vous pouvez saisir le numéro de votre table.');
      }
    })();
    return () => { stopped = true; clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); };
  }, [nav]);

  const go = (e) => { e.preventDefault(); const t = Number(table); if (Number.isInteger(t) && t > 0) nav(`/t/${t}`); else setMsg('Entrez un numéro de table valide.'); };

  return (
    <div className="scan">
      {state !== 'off' && <video ref={video} playsInline muted />}
      {state === 'off' && <img src="/img/resto.jpg" alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
      <div className="shade" />
      <div className="head">
        <span className="h" style={{ fontSize: 22 }}>{BRAND.name}</span>
        <Link to="/staff" className="pill" style={{ background: 'rgba(255,255,255,.2)', color: '#fff' }}>Espace restaurant</Link>
      </div>
      <div className="frame" aria-hidden="true"><i /></div>
      <div className="panel">
        <div>
          <h1 className="h" style={{ margin: 0, fontSize: 30, lineHeight: 1.04 }}>Scannez le QR code de votre table</h1>
          <div className="mute" style={{ fontSize: 15, marginTop: 6 }}>{state === 'on' ? 'Placez le QR code dans le cadre. La carte s\'ouvre toute seule.' : 'Votre carte s\'ouvre avec votre numéro de table.'}</div>
        </div>
        {msg && <div className="err" role="alert">{msg}</div>}
        {manual || state === 'off' ? (
          <form className="row" onSubmit={go}>
            <input className="in" inputMode="numeric" placeholder="N° de table" value={table} onChange={e => setTable(e.target.value)} aria-label="Numéro de table" autoFocus style={{ textAlign: 'center', fontWeight: 800, fontSize: 20 }} />
            <button className="btn red auto" style={{ flex: 'none' }}>Ouvrir</button>
          </form>
        ) : <button className="btn line" onClick={() => setManual(true)}>Saisir le numéro de table</button>}
        <Link to="/presentation" className="mute" style={{ textAlign: 'center', fontSize: 13.5, textDecoration: 'underline' }}>Vous êtes restaurateur ? Découvrir tablo</Link>
      </div>
    </div>
  );
}
