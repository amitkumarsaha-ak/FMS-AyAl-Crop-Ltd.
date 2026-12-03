import { initializeSchema, seedInitialDataIfEmpty } from './database';

initializeSchema();
seedInitialDataIfEmpty();
console.log('Database initialized and seeded successfully.');
