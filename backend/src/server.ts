import app from './app';
import { env } from './config/env';
import { initializeSchema, seedInitialDataIfEmpty } from './db/database';

initializeSchema();
seedInitialDataIfEmpty();

app.listen(env.port, () => {
  console.log(`AYAL FMS API server running on http://localhost:${env.port}`);
});
