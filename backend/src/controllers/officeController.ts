import { Response } from 'express';
import { db } from '../db/database';
import { AuthenticatedRequest } from '../middleware/auth';
import { createOfficeSchema, updateOfficeSchema, addOfficeCardsSchema } from '../validators/schemas';

export function listFloors(_req: AuthenticatedRequest, res: Response): void {
  const floors = db
    .prepare('SELECT id, floor_number AS floorNumber, label, description FROM floors ORDER BY floor_number ASC')
    .all();
  res.json({ floors });
}

export function listOffices(req: AuthenticatedRequest, res: Response): void {
  const conditions: string[] = ['o.deleted_at IS NULL'];
  const params: (string | number)[] = [];

  if (typeof req.query.floorNumber === 'string' && req.query.floorNumber.trim()) {
    const floor = Number(req.query.floorNumber);
    if (Number.isInteger(floor) && floor >= 1 && floor <= 19) {
      conditions.push('o.floor_number = ?');
      params.push(floor);
    }
  }

  if (typeof req.query.status === 'string' && (req.query.status === 'Active' || req.query.status === 'Inactive')) {
    conditions.push('o.status = ?');
    params.push(req.query.status);
  }

  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const q = `%${req.query.search.trim()}%`;
    conditions.push(
      '(LOWER(o.company_name) LIKE LOWER(?) OR LOWER(o.contact_person) LIKE LOWER(?) OR LOWER(o.suite_number) LIKE LOWER(?))'
    );
    params.push(q, q, q);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const sql = `
    SELECT
      o.id,
      o.floor_number AS floorNumber,
      o.company_name AS companyName,
      o.contact_person AS contactPerson,
      o.contact_phone AS contactPhone,
      o.suite_number AS suiteNumber,
      o.status,
      o.created_at AS createdAt,
      o.updated_at AS updatedAt,
      (SELECT COUNT(*) FROM visitor_cards vc
       WHERE vc.status = 'Available'
         AND vc.deleted_at IS NULL
         AND (vc.office_id = o.id OR EXISTS (SELECT 1 FROM visitor_card_offices vco WHERE vco.card_id = vc.id AND vco.office_id = o.id))) AS availableCardsCount,
      (SELECT COUNT(*) FROM visitor_cards vc
       WHERE vc.deleted_at IS NULL
         AND (vc.office_id = o.id OR EXISTS (SELECT 1 FROM visitor_card_offices vco WHERE vco.card_id = vc.id AND vco.office_id = o.id))) AS totalCardsCount
    FROM offices o
    ${whereClause}
    ORDER BY o.floor_number ASC, o.id ASC
  `;

  const offices = db.prepare(sql).all(...params);
  const registeredFloorRows = db
    .prepare('SELECT DISTINCT floor_number AS floorNumber FROM offices WHERE deleted_at IS NULL ORDER BY floor_number ASC')
    .all() as Array<{ floorNumber: number }>;
  const registeredFloors = registeredFloorRows.map((r) => r.floorNumber);

  res.json({ offices, registeredFloors });
}

export function createOffice(req: AuthenticatedRequest, res: Response): void {
  const parsed = createOfficeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid office data' });
    return;
  }

  const data = parsed.data;
  const existingFloor = db
    .prepare('SELECT id FROM offices WHERE floor_number = ? AND deleted_at IS NULL LIMIT 1')
    .get(data.floorNumber);
  if (existingFloor) {
    res.status(409).json({
      message: `Floor ${data.floorNumber} is already registered. Delete its existing companies first to re-register.`,
    });
    return;
  }

  const names =
    data.companyNames && data.companyNames.length > 0
      ? data.companyNames
      : data.companyName
      ? [data.companyName]
      : [];

  const insertOffice = db.prepare(
    `INSERT INTO offices (floor_number, company_name, contact_person, contact_phone, suite_number, status)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  const createdIds: number[] = [];
  db.exec('BEGIN');
  try {
    for (const name of names) {
      const result = insertOffice.run(
        data.floorNumber,
        name,
        data.contactPerson,
        data.contactPhone,
        data.suiteNumber ?? '',
        data.status ?? 'Active'
      );
      createdIds.push(Number(result.lastInsertRowid));
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const placeholders = createdIds.map(() => '?').join(', ');
  const createdOffices = db
    .prepare(
      `SELECT id, floor_number AS floorNumber, company_name AS companyName, contact_person AS contactPerson,
              contact_phone AS contactPhone, suite_number AS suiteNumber, status, created_at AS createdAt,
              0 AS availableCardsCount, 0 AS totalCardsCount
       FROM offices WHERE id IN (${placeholders}) ORDER BY id ASC`
    )
    .all(...createdIds);

  res.status(201).json({
    office: createdOffices[0],
    offices: createdOffices,
    message:
      createdOffices.length > 1
        ? `${createdOffices.length} companies registered on Floor ${data.floorNumber}`
        : 'Office registered successfully',
  });
}

export function updateOffice(req: AuthenticatedRequest, res: Response): void {
  const officeId = Number(req.params.id);
  if (!Number.isInteger(officeId) || officeId <= 0) {
    res.status(400).json({ message: 'Invalid office ID' });
    return;
  }

  const existing = db.prepare('SELECT id FROM offices WHERE id = ? AND deleted_at IS NULL').get(officeId);
  if (!existing) {
    res.status(404).json({ message: 'Office not found' });
    return;
  }

  const parsed = updateOfficeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid office data' });
    return;
  }

  const data = parsed.data;
  const updates: string[] = [];
  const params: (string | number)[] = [];

  if (data.floorNumber !== undefined) {
    updates.push('floor_number = ?');
    params.push(data.floorNumber);
  }
  if (data.companyName !== undefined) {
    updates.push('company_name = ?');
    params.push(data.companyName);
  }
  if (data.contactPerson !== undefined) {
    updates.push('contact_person = ?');
    params.push(data.contactPerson);
  }
  if (data.contactPhone !== undefined) {
    updates.push('contact_phone = ?');
    params.push(data.contactPhone);
  }
  if (data.suiteNumber !== undefined) {
    updates.push('suite_number = ?');
    params.push(data.suiteNumber);
  }
  if (data.status !== undefined) {
    updates.push('status = ?');
    params.push(data.status);
  }

  if (updates.length === 0) {
    res.status(400).json({ message: 'No fields provided to update' });
    return;
  }

  updates.push("updated_at = datetime('now')");
  params.push(officeId);

  db.prepare(`UPDATE offices SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  const office = db
    .prepare(
      `SELECT id, floor_number AS floorNumber, company_name AS companyName, contact_person AS contactPerson,
              contact_phone AS contactPhone, suite_number AS suiteNumber, status, updated_at AS updatedAt
       FROM offices WHERE id = ?`
    )
    .get(officeId);

  res.json({ office, message: 'Office updated successfully' });
}

export function deleteOffice(req: AuthenticatedRequest, res: Response): void {
  const officeId = Number(req.params.id);
  if (!Number.isInteger(officeId) || officeId <= 0) {
    res.status(400).json({ message: 'Invalid office ID' });
    return;
  }

  const existing = db
    .prepare('SELECT id, company_name AS companyName FROM offices WHERE id = ? AND deleted_at IS NULL')
    .get(officeId) as { id: number; companyName: string } | undefined;

  if (!existing) {
    res.status(404).json({ message: 'Office not found' });
    return;
  }

  // Soft-delete so all historical and active visitor records remain intact
  db.prepare("UPDATE offices SET deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(officeId);

  res.json({
    message: `Company "${existing.companyName}" deleted from directory. Visitor data has been preserved.`,
  });
}

export function addOfficeCards(req: AuthenticatedRequest, res: Response): void {
  const officeId = Number(req.params.id);
  if (!Number.isInteger(officeId) || officeId <= 0) {
    res.status(400).json({ message: 'Invalid office ID' });
    return;
  }

  const existing = db
    .prepare('SELECT id, company_name AS companyName FROM offices WHERE id = ? AND deleted_at IS NULL')
    .get(officeId) as { id: number; companyName: string } | undefined;

  if (!existing) {
    res.status(404).json({ message: 'Office not found' });
    return;
  }

  const parsed = addOfficeCardsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid card count' });
    return;
  }

  const { count, officeIds } = parsed.data;
  const targetOfficeIds = Array.from(new Set(officeIds && officeIds.length > 0 ? officeIds : [officeId]));

  const targetPlaceholders = targetOfficeIds.map(() => '?').join(', ');
  const targetOffices = db
    .prepare(
      `SELECT id, company_name AS companyName FROM offices WHERE id IN (${targetPlaceholders}) AND deleted_at IS NULL`
    )
    .all(...targetOfficeIds) as Array<{ id: number; companyName: string }>;

  if (targetOffices.length !== targetOfficeIds.length) {
    res.status(404).json({ message: 'One or more selected offices were not found' });
    return;
  }

  // Check how many cards are already added for the target company/offices and continue sequence from there (starting at 01)
  const existingSeqRow = db
    .prepare(
      `SELECT COALESCE(MAX(vc.card_seq), 0) AS maxSeq, COUNT(*) AS existingCount
       FROM visitor_cards vc
       WHERE vc.deleted_at IS NULL
         AND (
           vc.office_id IN (${targetPlaceholders})
           OR EXISTS (
             SELECT 1 FROM visitor_card_offices vco
             WHERE vco.card_id = vc.id AND vco.office_id IN (${targetPlaceholders})
           )
         )`
    )
    .get(...targetOfficeIds, ...targetOfficeIds) as { maxSeq: number; existingCount: number };
  let nextSeq = Math.max(Number(existingSeqRow.maxSeq), Number(existingSeqRow.existingCount)) + 1;

  const maxRow = db
    .prepare('SELECT COALESCE(MAX(CAST(card_number AS INTEGER)), 100) AS maxNum FROM visitor_cards')
    .get() as { maxNum: number };
  let nextNum = Number(maxRow.maxNum) + 1;

  const insertCard = db.prepare(
    "INSERT INTO visitor_cards (card_number, card_seq, office_id, status) VALUES (?, ?, ?, 'Available')"
  );
  const insertCardOffice = db.prepare(
    'INSERT OR IGNORE INTO visitor_card_offices (card_id, office_id) VALUES (?, ?)'
  );

  const createdIds: number[] = [];
  db.exec('BEGIN');
  try {
    for (let i = 0; i < count; i++) {
      const result = insertCard.run(String(nextNum++), nextSeq++, targetOfficeIds[0]);
      const newCardId = Number(result.lastInsertRowid);
      createdIds.push(newCardId);
      for (const oid of targetOfficeIds) {
        insertCardOffice.run(newCardId, oid);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const placeholders = createdIds.map(() => '?').join(', ');
  const cards = db
    .prepare(
      `SELECT id, card_number AS cardNumber, card_seq AS cardSeq, office_id AS officeId, status, updated_at AS updatedAt
       FROM visitor_cards WHERE id IN (${placeholders}) ORDER BY card_seq ASC, id ASC`
    )
    .all(...createdIds);

  const companySummary =
    targetOffices.length === 1
      ? targetOffices[0].companyName
      : `${targetOffices.length} selected offices`;

  res.status(201).json({
    cards,
    message: `${count} visitor card${count > 1 ? 's' : ''} added for ${companySummary}`,
  });
}

export function deleteOfficeCard(req: AuthenticatedRequest, res: Response): void {
  const cardId = Number(req.params.id);
  if (!Number.isInteger(cardId) || cardId <= 0) {
    res.status(400).json({ message: 'Invalid card ID' });
    return;
  }

  const card = db
    .prepare('SELECT id, card_number AS cardNumber, card_seq AS cardSeq, status, deleted_at AS deletedAt FROM visitor_cards WHERE id = ?')
    .get(cardId) as
    | { id: number; cardNumber: string; cardSeq: number | null; status: string; deletedAt: string | null }
    | undefined;

  if (!card || card.deletedAt !== null) {
    res.status(404).json({ message: 'Visitor card not found' });
    return;
  }

  if (card.status === 'In-Use') {
    res.status(409).json({ message: 'Cannot delete a visitor card that is currently In-Use.' });
    return;
  }

  const hasVisitorHistory = db
    .prepare('SELECT 1 FROM visitors WHERE card_id = ? LIMIT 1')
    .get(cardId);

  if (hasVisitorHistory) {
    // Soft-delete to preserve historical Checked-Out visitor logs (ON DELETE RESTRICT)
    db.prepare("UPDATE visitor_cards SET deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(cardId);
  } else {
    db.prepare('DELETE FROM visitor_cards WHERE id = ?').run(cardId);
  }

  res.json({ message: 'Visitor card deleted successfully' });
}
