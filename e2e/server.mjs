// Serveur de test pour les tests d'interface : base en mémoire, site compilé servi sur le port 4200.
import { MongoMemoryServer } from 'mongodb-memory-server';
const mongo = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongo.getUri('e2e');
process.env.PORT = process.env.PORT || '4200';
process.env.JWT_SECRET = 'e2e-secret-e2e-secret-e2e-secret-123';
process.env.FORCE_PASSWORD_CHANGE = 'false';
process.env.SUPERADMIN_EMAIL = 'root@e2e.test';
process.env.SUPERADMIN_PASSWORD = 'phrase-secrete-e2e';
process.env.RATE_LIMIT_OFF = 'true';
await import('../server/src/index.js');
const stop = async () => { await mongo.stop(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
