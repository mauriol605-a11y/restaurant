// Temps réel partagé entre plusieurs serveurs (REALTIME_SHARED=true) : chaque événement est aussi déposé dans une
// collection MongoDB plafonnée ; les autres serveurs la lisent en continu et le rediffusent à leurs écrans.
// Fonctionne avec un MongoDB simple (pas besoin de jeu de réplicas). Les événements sont conservés quelques Mo seulement.
import crypto from 'node:crypto';

export async function startRelay(io, db, { name = 'realtime_events', onError = (e) => console.error('temps réel partagé :', e.message) } = {}) {
  const me = crypto.randomUUID();
  const col = db.collection(name);
  try { await db.createCollection(name, { capped: true, size: 4 * 1024 * 1024 }); }
  catch (e) { if (e.codeName !== 'NamespaceExists' && e.code !== 48) throw e; }
  // un curseur « tailable » a besoin d'au moins un document
  if (!(await col.estimatedDocumentCount())) await col.insertOne({ src: me, room: '_', event: '_init', payload: null });
  let last = (await col.find().sort({ $natural: -1 }).limit(1).next())?._id;
  let closed = false, cursor = null;

  (async () => {
    while (!closed) {
      try {
        cursor = col.find({ _id: { $gt: last } }, { tailable: true, awaitData: true, noCursorTimeout: true }).maxAwaitTimeMS(2000);
        for await (const d of cursor) {
          last = d._id;
          if (d.src === me || d.event === '_init') continue;
          io.to(d.room).emit(d.event, d.payload);
        }
      } catch (e) { if (!closed) onError(e); }
      if (!closed) await new Promise(r => setTimeout(r, 1000));
    }
  })();

  return {
    publish(room, event, payload) {
      let p; try { p = JSON.parse(JSON.stringify(payload ?? null)); } catch { return; }
      col.insertOne({ src: me, room, event, payload: p }).catch(onError);
    },
    close() { closed = true; cursor?.close().catch(() => {}); }
  };
}
