import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Provider } from './store.jsx';
import Landing from './pages/Landing.jsx';
import Identify from './pages/Identify.jsx';
import Menu from './pages/Menu.jsx';
import Cart from './pages/Cart.jsx';
import Track from './pages/Track.jsx';
import Bill from './pages/Bill.jsx';
import StaffLogin from './pages/StaffLogin.jsx';
import Kitchen from './pages/Kitchen.jsx';
import Floor from './pages/Floor.jsx';
import Admin from './pages/Admin.jsx';
import { getStaff } from './api.js';

function Guard({ roles, children }) {
  const s = getStaff();
  if (!s) return <Navigate to="/staff" replace />;
  if (roles && !roles.includes(s.user.role)) return <Navigate to={home(s.user.role)} replace />;
  return children;
}
export const home = (role) => (role === 'cuisine' ? '/staff/cuisine' : role === 'salle' ? '/staff/salle' : '/staff/gerant');

export default function App() {
  return (
    <Provider>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/t/:table" element={<Identify />} />
        <Route path="/identification" element={<Identify />} />
        <Route path="/carte" element={<Menu />} />
        <Route path="/panier" element={<Cart />} />
        <Route path="/suivi/:id" element={<Track />} />
        <Route path="/addition" element={<Bill />} />
        <Route path="/staff" element={<StaffLogin />} />
        <Route path="/staff/cuisine" element={<Guard roles={['cuisine', 'gerant']}><Kitchen /></Guard>} />
        <Route path="/staff/salle" element={<Guard roles={['salle', 'gerant']}><Floor /></Guard>} />
        <Route path="/staff/gerant" element={<Guard roles={['gerant']}><Admin /></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Provider>
  );
}
