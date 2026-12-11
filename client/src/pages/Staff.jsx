import React from 'react';
import { useNavigate } from 'react-router-dom';
import { getStaff, setStaff } from '../api.js';
import { Back, Logo } from '../components.jsx';
import { home, ROLE_LABEL } from '../roles.js';

export const mins = (d) => Math.max(0, Math.floor((Date.now() - new Date(d)) / 1000));
export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// Cadre sombre des postes « Cuisine » et « Salle ».
export function StaffShell({ bg = 'cuisine', title, tabs, children }) {
  const nav = useNavigate();
  const s = getStaff();
  const boss = s.user.role === 'gerant' || s.user.role === 'superadmin';
  const out = () => { setStaff(null); nav('/staff'); };
  return (
    <div className="staff">
      <img className="bgimg" src={`/img/${bg}.jpg`} alt="" /><div className="bgshade" />
      <div className="inner">
        <div className="bar glass">
          <div className="row wrap" style={{ gap: 12 }}>
            {boss && <Back to={home(s.user.role)} variant="dark" label="Tableau de bord" />}
            <Logo color="#fff" /><span style={{ color: '#BDB9AF', fontSize: 14, fontWeight: 600 }}>{title}</span>
          </div>
          {tabs}
          <div className="row"><span style={{ color: '#BDB9AF', fontSize: 14 }}>{s.user.name} · {ROLE_LABEL[s.user.role]}</span><button className="tab" onClick={out}>Quitter</button></div>
        </div>
        {children}
      </div>
    </div>
  );
}
