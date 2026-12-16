// Reconnaissance faciale dans le navigateur (bibliothèque chargée seulement sur les écrans de pointage).
// Le visage n'est jamais envoyé : seul un gabarit de 128 nombres part vers le serveur (plus une petite vignette de preuve).
let lib = null, loading = null;
export function loadFace() {
  if (lib) return Promise.resolve(lib);
  loading = loading || (async () => {
    const faceapi = await import('@vladmandic/face-api');
    await faceapi.tf.ready();
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri('/models'),
      faceapi.nets.faceRecognitionNet.loadFromUri('/models')
    ]);
    lib = faceapi; return faceapi;
  })().catch(e => { loading = null; throw e; });
  return loading;
}

export const cameraSupported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

// Une détection : boîte, gabarit, points de repère → mesures utiles.
export async function detect(video) {
  const f = await loadFace();
  const r = await f.detectSingleFace(video, new f.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.55 })).withFaceLandmarks(true).withFaceDescriptor();
  if (!r) return null;
  const pts = r.landmarks.positions;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const ear = (i) => (dist(pts[i + 1], pts[i + 5]) + dist(pts[i + 2], pts[i + 4])) / (2 * dist(pts[i], pts[i + 3]) || 1);
  const jawL = pts[0], jawR = pts[16], nose = pts[30];
  const yaw = (nose.x - jawL.x) / ((jawR.x - jawL.x) || 1); // ~0,5 de face ; s'écarte quand la tête tourne
  const box = r.detection.box, vw = video.videoWidth || 640, vh = video.videoHeight || 480;
  const cx = (box.x + box.width / 2) / vw, cy = (box.y + box.height / 2) / vh;
  return {
    descriptor: Array.from(r.descriptor), score: r.detection.score, box,
    ear: (ear(36) + ear(42)) / 2, yaw,
    size: box.width / vw, centered: Math.abs(cx - 0.5) < 0.2 && Math.abs(cy - 0.5) < 0.25
  };
}

// Petite vignette JPEG du visage (≈ 4 Ko) gardée comme preuve par le gérant.
export function snapshot(video, box) {
  try {
    const c = document.createElement('canvas'); c.width = 112; c.height = 112;
    const pad = box.width * 0.35, sx = Math.max(0, box.x - pad), sy = Math.max(0, box.y - pad * 1.2), sw = box.width + pad * 2;
    c.getContext('2d').drawImage(video, sx, sy, sw, sw, 0, 0, 112, 112);
    return c.toDataURL('image/jpeg', 0.55);
  } catch { return undefined; }
}

// Position de l'appareil (pour vérifier qu'on pointe bien sur le lieu de travail). Renvoie null si refusée.
export function getGeo(timeout = 8000) {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }), () => resolve(null), { enableHighAccuracy: true, timeout, maximumAge: 20000 });
  });
}
