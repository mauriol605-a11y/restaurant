import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import StaffFrame from './pages/StaffFrame.jsx';
import { Provider } from './store.jsx';
import { useLang } from './i18n.js';
import { getStaff } from './api.js';
import { home } from './roles.js';
import Identify from './pages/Identify.jsx';
import Menu from './pages/Menu.jsx';
import Cart from './pages/Cart.jsx';
import Espace from './pages/Espace.jsx';
import Track from './pages/Track.jsx';
import Bill from './pages/Bill.jsx';
import StaffLogin from './pages/StaffLogin.jsx';
import Kitchen from './pages/Kitchen.jsx';
import Floor from './pages/Floor.jsx';
import Overview from './pages/Overview.jsx';
import CarteAdmin from './pages/CarteAdmin.jsx';
import Reports from './pages/Reports.jsx';
import Privacy from './pages/Privacy.jsx';
import Journal from './pages/Journal.jsx';
import Qr from './pages/Qr.jsx';
import Accounts from './pages/Accounts.jsx';
import Receipt from './pages/Receipt.jsx';
import TablesAdmin from './pages/TablesAdmin.jsx';
import Shifts from './pages/Shifts.jsx';
import Presence from './pages/Presence.jsx';
import Help from './pages/Help.jsx';
import Kiosk from './pages/Kiosk.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Performance from './pages/Performance.jsx';

function Guard({ roles, children }) {
  const s = getStaff();
  if (!s) return <Navigate to="/staff" replace />;
  if (s.user.role !== 'superadmin' && roles && !roles.includes(s.user.role)) return <Navigate to={home(s.user.role)} replace />;
  return children;
}

export default function App() {
  useLang();
  return (
    <Provider>
      <Routes>
        <Route path="/" element={<Identify />} />
        <Route path="/t/:table" element={<Identify />} />
        <Route path="/confidentialite" element={<Privacy />} />
        <Route path="/identification" element={<Identify />} />
        <Route path="/carte" element={<Menu />} />
        <Route path="/panier" element={<Cart />} />
        <Route path="/espace" element={<Espace />} />
        <Route path="/suivi/:id" element={<Track />} />
        <Route path="/recu/:id" element={<Receipt />} />
        <Route path="/addition" element={<Bill />} />
        <Route path="/staff" element={<StaffLogin />} />
        <Route path="/pointage" element={<Kiosk />} />
        <Route element={<StaffFrame />}>
          <Route path="/staff/cuisine" element={<Guard roles={['cuisine', 'gerant']}><Kitchen /></Guard>} />
          <Route path="/staff/salle" element={<Guard roles={['salle', 'gerant']}><Floor /></Guard>} />
          <Route path="/staff/gerant" element={<Guard roles={['gerant']}><Overview /></Guard>} />
          <Route path="/staff/gerant/carte" element={<Guard roles={['gerant']}><CarteAdmin /></Guard>} />
          <Route path="/staff/gerant/rapports" element={<Guard roles={['gerant']}><Reports /></Guard>} />
          <Route path="/staff/gerant/journal" element={<Guard roles={['gerant']}><Journal /></Guard>} />
          <Route path="/staff/gerant/qr" element={<Guard roles={['gerant']}><Qr /></Guard>} />
          <Route path="/staff/gerant/tables" element={<Guard roles={['gerant']}><TablesAdmin /></Guard>} />
          <Route path="/staff/gerant/horaires" element={<Guard roles={['gerant']}><Shifts /></Guard>} />
          <Route path="/staff/gerant/performance" element={<Guard roles={['gerant']}><Performance /></Guard>} />
          <Route path="/staff/gerant/presence" element={<Guard roles={['gerant']}><Presence /></Guard>} />
          <Route path="/staff/aide" element={<Guard roles={['cuisine', 'salle', 'gerant']}><Help /></Guard>} />
          <Route path="/staff/admin" element={<Guard roles={['superadmin']}><Dashboard kind="systeme" /></Guard>} />
          <Route path="/staff/admin/comptes" element={<Guard roles={['superadmin']}><Accounts /></Guard>} />
          <Route path="/staff/tableau/cuisine" element={<Guard roles={['cuisine', 'gerant']}><Dashboard kind="cuisine" /></Guard>} />
          <Route path="/staff/tableau/salle" element={<Guard roles={['salle', 'gerant']}><Dashboard kind="salle" /></Guard>} />
        </Route>
        <Route path="/presentation" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Provider>
  );
}
