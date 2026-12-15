import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import FaceScanner from './FaceScanner.jsx';

// Fenêtre avec la caméra (pointage d'un employé connecté, enregistrement d'un visage).
export default function FaceModal({ title, mode, onResult, onClose, children, hold = false }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose?.(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return createPortal(
    <div className="modal" onClick={onClose}>
      <div className="box pw-box fm" role="dialog" aria-label={title} onClick={e => e.stopPropagation()}>
        <h2 className="h" style={{ margin: 0, fontSize: 22 }}>{title}</h2>
        {children}
        {!hold && <FaceScanner mode={mode} onResult={onResult} onCancel={onClose} />}
        <button type="button" className="btn line sm" onClick={onClose}>Fermer</button>
      </div>
    </div>, document.body);
}
