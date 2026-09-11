import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDatabase } from '../src/database.js';
import { migrateJson } from '../src/migration.js';
const { client, db } = await connectDatabase();
try {
  const directory = process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : fileURLToPath(new URL('../data', import.meta.url));
  console.log('Import result:', await migrateJson(db, directory));
} finally {
  await client.close();
}
