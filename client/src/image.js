// Prépare une photo choisie par l'utilisateur : recadrage, réduction et JPEG léger, avant l'envoi.
import { api } from './api.js';

export function resizeToJpeg(file, { max = 900, square = false, quality = 0.82 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error('Choisissez une image (JPG, PNG ou WebP).'));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
      if (square) { const m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m; }
      const k = Math.min(1, max / Math.max(sw, sh)), w = Math.round(sw * k), h = Math.round(sh * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
      URL.revokeObjectURL(url);
      let q = quality, out = c.toDataURL('image/jpeg', q);
      while (out.length > 600000 && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible.')); };
    img.src = url;
  });
}

// Envoie la photo au serveur et renvoie son adresse.
export async function uploadImage(file, kind) {
  const data = await resizeToJpeg(file, kind === 'avatar' ? { max: 360, square: true, quality: 0.85 } : { max: 900, quality: 0.8 });
  return (await api('/upload', { method: 'POST', auth: true, body: { kind, data } })).url;
}
