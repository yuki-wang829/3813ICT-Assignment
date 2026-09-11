import { connectDatabase } from './src/database.js';
import { createApp } from './src/app.js';

try {
  const { client, db } = await connectDatabase();
  const server = createApp(db).listen(Number(process.env.PORT || 3000), '127.0.0.1', () => {
    console.log(`YuxinChat server running with MongoDB on http://localhost:${server.address().port}`);
  });
  server.on('error', async error => {
    console.error(`Server failed: ${error.code}. Check whether the port is already in use.`);
    await client.close();
    process.exitCode = 1;
  });
  const stop = () => server.close(async () => { await client.close(); process.exit(0); });
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  console.error(`MongoDB startup failed (${error.name}). Start MongoDB and check MONGODB_URI/MONGODB_DB.`);
  process.exitCode = 1;
}
