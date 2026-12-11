import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getStaff, setStaff } from '../api.js';
import { Logo } from './Landing.jsx';

export const mins = (d) => Math.max(0, Math.floor((Date.now() - new Date(d)) / 1000));
export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function StaffShell({ bg = 'cuisine', title, current, tabs, children }) {
  const nav = useNavigate();
  const s = getStaff();
  const out = () => { setStaff(null); nav('/staff'); };
  return (
    <div className="staff">
      <img className="bgimg" src={`/img/${bg}.jpg`} alt="" /><div className="bgshade" />
      <div className="inner">
        <div className="bar glass">
          <div className="row" style={{ gap: 18 }}><Logo color="#fff" /><span style={{ color: '#BDB9AF', fontSize: 14, fontWeight: 600 }}>{title}</span></div>
          {tabs}
          <div className="row">
            {s.user.role === 'gerant' && <>
              <Link to="/staff/cuisine" className={'tab' + (current === 'cuisine' ? ' on' : '')}>Cuisine</Link>
              <Link to="/staff/salle" className={'tab' + (current === 'salle' ? ' on' : '')}>Salle</Link>
              <Link to="/staff/gerant" className="tab">Gérant</Link></>}
            <span className="mute" style={{ color: '#BDB9AF', fontSize: 14 }}>{s.user.name}</span>
            <button className="tab" onClick={out}>Quitter</button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
