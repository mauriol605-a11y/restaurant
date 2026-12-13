import React, { useEffect } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useStore } from '../store.jsx';

// /t/:table : le QR de la table ouvre directement la carte.
export default function Table() {
  const { table } = useParams();
  const { customer, setCustomer } = useStore();
  const t = Number(table);
  const ok = Number.isInteger(t) && t >= 1 && t <= 99;
  useEffect(() => { if (ok && String(t) !== customer.table) setCustomer({ ...customer, table: String(t) }); }, []); // eslint-disable-line
  return <Navigate to={ok ? '/carte' : '/'} replace />;
}
