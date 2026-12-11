import mongoose from 'mongoose';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
let memory = null;

// Se connecte à MONGODB_URI. Sans MongoDB installé, démarre une base locale
// embarquée (données conservées dans server/data) pour que tout marche tout de suite.
export async function connectDb(uri = process.env.MONGODB_URI) {
  if (!uri) {
    try {
      await mongoose.connect('mongodb://127.0.0.1:27017/restaurant', { serverSelectionTimeoutMS: 1500 });
      console.log('MongoDB local détecté (127.0.0.1:27017)');
      return mongoose.connection;
    } catch {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      const dbPath = path.join(here, '..', 'data', 'db');
      fs.mkdirSync(dbPath, { recursive: true });
      memory = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger', launchTimeout: 90000 } });
      uri = memory.getUri('restaurant');
      console.log('Aucun MongoDB installé : base MongoDB embarquée (server/data/db)');
    }
  }
  await mongoose.connect(uri);
  return mongoose.connection;
}

export async function disconnectDb() {
  await mongoose.disconnect();
  if (memory) { await memory.stop(); memory = null; }
}
