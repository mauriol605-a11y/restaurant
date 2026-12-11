import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import { Back, Logo } from '../components.jsx';
import { DEMO_TABLE } from '../brand.js';

export default function Demo() {
  const [qr, setQr] = useState('');
  const url = `${window.location.origin}/t/${DEMO_TABLE}`;
  useEffect(() => { QRCode.toDataURL(url, { margin: 1, width: 480 }).then(setQr); }, [url]);
  return (
    <div className="light" style={{ background: 'var(--sand)' }}>
      <div className="row" style={{ padding: '16px 18px', justifyContent: 'space-between' }}><Back to="/presentation" label="Présentation" /><Logo /></div>
      <div className="in-sec" style={{ padding: '16px 18px 60px' }}>
        <div className="eyebrow">Démonstration</div>
        <h1 className="h big" style={{ fontSize: 'clamp(32px,5.4vw,56px)' }}>Essayez tablo en 1 minute.</h1>
        <p className="lead">Jouez le client, puis regardez la commande arriver côté restaurant.</p>
        <div className="grid g2">
          <div className="panel col" style={{ alignItems: 'center', textAlign: 'center', padding: 28 }}>
            <span className="num">1</span>
            <div className="h" style={{ fontSize: 26 }}>Je suis un client</div>
            <p className="mute" style={{ margin: 0 }}>Scannez ce QR code avec votre téléphone (table {DEMO_TABLE}), ou ouvrez-le ici.</p>
            {qr && <div className="qrbox" style={{ border: '1px solid var(--line)' }}><img src={qr} alt={`QR code de la table ${DEMO_TABLE}`} /><b>Table {DEMO_TABLE}</b></div>}
            {/localhost|127\.0\.0\.1/.test(url) && <div className="err" style={{ textAlign: 'left' }}>Ce QR pointe vers « localhost » : il ne s'ouvre que sur cet ordinateur. Ouvrez le site avec l'adresse réseau pour le scanner depuis un téléphone.</div>}
            <Link to={`/t/${DEMO_TABLE}`} className="btn red">Ouvrir comme client →</Link>
            <Link to="/" className="btn line">Utiliser le scanner</Link>
          </div>
          <div className="panel col" style={{ padding: 28 }}>
            <span className="num">2</span>
            <div className="h" style={{ fontSize: 26 }}>Je suis le restaurant</div>
            <p className="mute" style={{ margin: 0 }}>Chaque poste a son propre identifiant, créé par le super admin. Connectez-vous pour voir la commande arriver en direct.</p>
            <ul className="checks" style={{ margin: '8px 0' }}>
              <li><span><b>Cuisine :</b> reçoit et prépare les tickets</span></li>
              <li><span><b>Salle :</b> sert les plats, répond aux appels</span></li>
              <li><span><b>Gérant :</b> suit les chiffres, gère la carte</span></li>
              <li><span><b>Super admin :</b> crée les comptes de chaque poste</span></li>
            </ul>
            <Link to="/staff" className="btn">Ouvrir l'espace restaurant →</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
