import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';

const dbFilePath = process.env.DB_PATH
  ? path.resolve(process.cwd(), process.env.DB_PATH)
  : path.resolve(process.cwd(), 'data', 'ayal_fms.db');

fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });

export const db = new DatabaseSync(dbFilePath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initializeSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('Admin', 'Front Desk Officer', 'Corporate User')),
      office_id INTEGER NULL REFERENCES offices(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Disabled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS floors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      floor_number INTEGER NOT NULL UNIQUE CHECK (floor_number BETWEEN 1 AND 19),
      label TEXT NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS offices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      floor_number INTEGER NOT NULL REFERENCES floors(floor_number) ON DELETE RESTRICT,
      company_name TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      suite_number TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
      deleted_at TEXT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS visitor_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      card_number TEXT NOT NULL UNIQUE,
      card_seq INTEGER NULL,
      office_id INTEGER NULL REFERENCES offices(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'In-Use', 'Lost')),
      deleted_at TEXT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS visitors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      designation_company TEXT NOT NULL,
      purpose_of_visit TEXT NOT NULL,
      floor_number INTEGER NOT NULL REFERENCES floors(floor_number) ON DELETE RESTRICT,
      office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE RESTRICT,
      card_id INTEGER NOT NULL REFERENCES visitor_cards(id) ON DELETE RESTRICT,
      check_in_at TEXT NOT NULL,
      check_out_at TEXT NULL,
      status TEXT NOT NULL DEFAULT 'Checked-In' CHECK (status IN ('Checked-In', 'Checked-Out')),
      added_by_user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      checked_out_by_user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_visitors_status ON visitors(status);
    CREATE INDEX IF NOT EXISTS idx_visitors_check_in_at ON visitors(check_in_at);
    CREATE INDEX IF NOT EXISTS idx_visitors_office_id ON visitors(office_id);
    CREATE INDEX IF NOT EXISTS idx_offices_floor_number ON offices(floor_number);
  `);

  // Migrate existing visitor_cards table if office_id, card_seq, or deleted_at columns are missing
  const cardCols = db.prepare('PRAGMA table_info(visitor_cards)').all() as Array<{ name: string }>;
  if (!cardCols.some((c) => c.name === 'office_id')) {
    db.exec('ALTER TABLE visitor_cards ADD COLUMN office_id INTEGER NULL REFERENCES offices(id) ON DELETE CASCADE');
  }
  if (!cardCols.some((c) => c.name === 'card_seq')) {
    db.exec('ALTER TABLE visitor_cards ADD COLUMN card_seq INTEGER NULL');
  }
  if (!cardCols.some((c) => c.name === 'deleted_at')) {
    db.exec('ALTER TABLE visitor_cards ADD COLUMN deleted_at TEXT NULL');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_visitor_cards_office_id ON visitor_cards(office_id)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_visitor_cards_deleted_at ON visitor_cards(deleted_at)');

  // Backfill per-company card_seq starting from 1 (01) for any legacy cards missing card_seq
  const missingSeqCount = (
    db.prepare('SELECT COUNT(*) as count FROM visitor_cards WHERE card_seq IS NULL AND deleted_at IS NULL').get() as {
      count: number;
    }
  ).count;
  if (missingSeqCount > 0) {
    const cardsToBackfill = db
      .prepare(
        `SELECT id, office_id AS officeId
         FROM visitor_cards
         WHERE deleted_at IS NULL
         ORDER BY COALESCE(office_id, 0) ASC, CAST(card_number AS INTEGER) ASC, id ASC`
      )
      .all() as Array<{ id: number; officeId: number | null }>;

    const seqByOffice = new Map<number, number>();
    const updateSeq = db.prepare('UPDATE visitor_cards SET card_seq = ? WHERE id = ? AND card_seq IS NULL');
    // Track existing max seq per office first
    const existingMaxRows = db
      .prepare(
        `SELECT COALESCE(office_id, 0) AS officeKey, COALESCE(MAX(card_seq), 0) AS maxSeq
         FROM visitor_cards
         WHERE deleted_at IS NULL AND card_seq IS NOT NULL
         GROUP BY COALESCE(office_id, 0)`
      )
      .all() as Array<{ officeKey: number; maxSeq: number }>;
    for (const r of existingMaxRows) {
      seqByOffice.set(r.officeKey, r.maxSeq);
    }

    db.exec('BEGIN');
    try {
      for (const card of cardsToBackfill) {
        const key = card.officeId ?? 0;
        const next = (seqByOffice.get(key) ?? 0) + 1;
        const result = updateSeq.run(next, card.id);
        if (result.changes > 0) {
          seqByOffice.set(key, next);
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  // Migrate existing offices table if deleted_at column is missing
  const officeCols = db.prepare('PRAGMA table_info(offices)').all() as Array<{ name: string }>;
  if (!officeCols.some((c) => c.name === 'deleted_at')) {
    db.exec('ALTER TABLE offices ADD COLUMN deleted_at TEXT NULL');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_offices_deleted_at ON offices(deleted_at)');

  // Join table allowing a single visitor card to be shared across multiple offices/floors of a company
  db.exec(`
    CREATE TABLE IF NOT EXISTS visitor_card_offices (
      card_id INTEGER NOT NULL REFERENCES visitor_cards(id) ON DELETE CASCADE,
      office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE CASCADE,
      PRIMARY KEY (card_id, office_id)
    );
    CREATE INDEX IF NOT EXISTS idx_vco_office_id ON visitor_card_offices(office_id);
  `);

  // Backfill existing card-office links into visitor_card_offices
  db.exec(`
    INSERT OR IGNORE INTO visitor_card_offices (card_id, office_id)
    SELECT id, office_id FROM visitor_cards WHERE office_id IS NOT NULL
  `);

  // Migrate users table to support Host role and office_id if needed
  const usersTableSqlRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get() as { sql?: string } | undefined;
  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const hasOfficeIdCol = userCols.some((c) => c.name === 'office_id');
  const hasCorporateUserConstraint = Boolean(usersTableSqlRow?.sql?.includes("'Corporate User'"));

  if (!hasOfficeIdCol || !hasCorporateUserConstraint) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      db.exec('BEGIN;');
      db.exec(`
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          full_name TEXT NOT NULL,
          username TEXT NOT NULL UNIQUE,
          email TEXT NOT NULL UNIQUE,
          phone TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('Admin', 'Front Desk Officer', 'Corporate User')),
          office_id INTEGER NULL REFERENCES offices(id) ON DELETE SET NULL,
          status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Disabled')),
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);
      const officeSelect = hasOfficeIdCol ? 'office_id' : 'NULL';
      db.exec(`
        INSERT INTO users_new (id, full_name, username, email, phone, password_hash, role, office_id, status, created_at, updated_at)
        SELECT id, full_name, username, email, phone, password_hash, CASE WHEN role = 'Host' THEN 'Corporate User' ELSE role END, ${officeSelect}, status, created_at, updated_at FROM users;
      `);
      db.exec('DROP TABLE users;');
      db.exec('ALTER TABLE users_new RENAME TO users;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Migrate visitors table so deleting a user sets added_by_user_id to NULL instead of failing
  const visitorsTableSqlRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'visitors'")
    .get() as { sql?: string } | undefined;
  if (visitorsTableSqlRow?.sql?.includes('added_by_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT')) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      db.exec('BEGIN;');
      db.exec(`
        CREATE TABLE visitors_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          full_name TEXT NOT NULL,
          phone TEXT NOT NULL,
          designation_company TEXT NOT NULL,
          purpose_of_visit TEXT NOT NULL,
          floor_number INTEGER NOT NULL REFERENCES floors(floor_number) ON DELETE RESTRICT,
          office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE RESTRICT,
          card_id INTEGER NOT NULL REFERENCES visitor_cards(id) ON DELETE RESTRICT,
          check_in_at TEXT NOT NULL,
          check_out_at TEXT NULL,
          status TEXT NOT NULL DEFAULT 'Checked-In' CHECK (status IN ('Checked-In', 'Checked-Out')),
          added_by_user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
          checked_out_by_user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);
      db.exec(`
        INSERT INTO visitors_new (id, full_name, phone, designation_company, purpose_of_visit, floor_number, office_id, card_id, check_in_at, check_out_at, status, added_by_user_id, checked_out_by_user_id, created_at)
        SELECT id, full_name, phone, designation_company, purpose_of_visit, floor_number, office_id, card_id, check_in_at, check_out_at, status, added_by_user_id, checked_out_by_user_id, created_at FROM visitors;
      `);
      db.exec('DROP TABLE visitors;');
      db.exec('ALTER TABLE visitors_new RENAME TO visitors;');
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_visitors_status ON visitors(status);
        CREATE INDEX IF NOT EXISTS idx_visitors_check_in_at ON visitors(check_in_at);
        CREATE INDEX IF NOT EXISTS idx_visitors_office_id ON visitors(office_id);
      `);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Join table allowing a Host user to be assigned to multiple offices/floors
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_offices (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, office_id)
    );
    CREATE INDEX IF NOT EXISTS idx_user_offices_office_id ON user_offices(office_id);
  `);

  db.exec(`
    INSERT OR IGNORE INTO user_offices (user_id, office_id)
    SELECT id, office_id FROM users WHERE office_id IS NOT NULL
  `);
}

export function seedInitialDataIfEmpty(): void {
  const floorCount = db.prepare('SELECT COUNT(*) as count FROM floors').get() as { count: number };
  if (floorCount.count === 0) {
    const floorDescriptions: Record<number, string> = {
      1: 'Main Lobby & Reception',
      2: 'Operations & Logistics',
      3: 'Supply Chain & Procurement',
      4: 'Agritech & Research',
      5: 'Finance & Accounting',
      6: 'Human Resources',
      7: 'Corporate Legal & Compliance',
      10: 'IT & Digital Systems',
      12: 'Regional Sales & Marketing',
      15: 'Strategic Partnerships',
      18: 'Boardrooms & Conference Center',
      19: 'Executive Suite & AYAL HQ',
    };
    const insertFloor = db.prepare(
      'INSERT INTO floors (floor_number, label, description) VALUES (?, ?, ?)'
    );
    for (let f = 1; f <= 19; f++) {
      insertFloor.run(f, `Floor ${f}`, floorDescriptions[f] ?? 'Commercial Tenant Suites');
    }
  }

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (userCount.count === 0) {
    const adminHash = bcrypt.hashSync('Admin@123', 10);
    const deskHash = bcrypt.hashSync('FrontDesk@123', 10);
    const insertUser = db.prepare(
      `INSERT INTO users (full_name, username, email, phone, password_hash, role, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    insertUser.run(
      'System Administrator',
      'admin',
      'admin@ayalcorp.com',
      '+880-1700-000001',
      adminHash,
      'Admin',
      'Active'
    );
    insertUser.run(
      'Ayesha Siddiqua',
      'frontdesk',
      'frontdesk@ayalcorp.com',
      '+880-1700-000002',
      deskHash,
      'Front Desk Officer',
      'Active'
    );
  }
}
