import { Response } from 'express';
import { db } from '../db/database';
import { AuthenticatedRequest, AuthUser } from '../middleware/auth';
import { checkInVisitorSchema } from '../validators/schemas';
import { getTimeBoundaries, KpiMetricKey } from './dashboardController';

const VISITOR_SELECT = `
  SELECT
    v.id,
    v.full_name AS fullName,
    v.phone,
    v.designation_company AS designationCompany,
    v.purpose_of_visit AS purposeOfVisit,
    v.floor_number AS floorNumber,
    v.office_id AS officeId,
    o.company_name AS officeName,
    o.suite_number AS suiteNumber,
    v.card_id AS cardId,
    c.card_number AS cardNumber,
    c.card_seq AS cardSeq,
    v.check_in_at AS checkInAt,
    v.check_out_at AS checkOutAt,
    v.status,
    v.added_by_user_id AS addedByUserId,
    COALESCE(u1.full_name, 'Deleted User') AS addedByName,
    u2.full_name AS checkedOutByName
  FROM visitors v
  JOIN offices o ON v.office_id = o.id
  JOIN visitor_cards c ON v.card_id = c.id
  LEFT JOIN users u1 ON v.added_by_user_id = u1.id
  LEFT JOIN users u2 ON v.checked_out_by_user_id = u2.id
`;

function buildVisitorQuery(
  query: Record<string, unknown>,
  user?: AuthUser
): { sql: string; params: (string | number)[] } {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (user?.role === 'Corporate User') {
    const allowedOfficeIds = user.officeIds ?? (user.officeId ? [user.officeId] : []);
    if (allowedOfficeIds.length > 0) {
      const placeholders = allowedOfficeIds.map(() => '?').join(', ');
      conditions.push(`v.office_id IN (${placeholders})`);
      params.push(...allowedOfficeIds);
    } else {
      conditions.push('1 = 0');
    }
  }

  const metric = typeof query.metric === 'string' ? (query.metric as KpiMetricKey) : undefined;
  const { startOfTodayIso, startOfWeekIso, startOfMonthIso } = getTimeBoundaries();

  if (metric === 'today_checkin') {
    conditions.push('v.check_in_at >= ?');
    params.push(startOfTodayIso);
  } else if (metric === 'today_checkout') {
    conditions.push("v.status = 'Checked-Out' AND v.check_out_at >= ?");
    params.push(startOfTodayIso);
  } else if (metric === 'currently_inside') {
    conditions.push("v.status = 'Checked-In'");
  } else if (metric === 'today_total') {
    conditions.push('(v.check_in_at >= ? OR (v.check_out_at IS NOT NULL AND v.check_out_at >= ?))');
    params.push(startOfTodayIso, startOfTodayIso);
  } else if (metric === 'weekly') {
    conditions.push('v.check_in_at >= ?');
    params.push(startOfWeekIso);
  } else if (metric === 'monthly') {
    conditions.push('v.check_in_at >= ?');
    params.push(startOfMonthIso);
  }

  if (typeof query.startDate === 'string' && query.startDate.trim()) {
    const start = new Date(`${query.startDate.trim()}T00:00:00.000Z`);
    if (!Number.isNaN(start.getTime())) {
      conditions.push('v.check_in_at >= ?');
      params.push(start.toISOString());
    }
  }

  if (typeof query.endDate === 'string' && query.endDate.trim()) {
    const end = new Date(`${query.endDate.trim()}T23:59:59.999Z`);
    if (!Number.isNaN(end.getTime())) {
      conditions.push('v.check_in_at <= ?');
      params.push(end.toISOString());
    }
  }

  if (typeof query.name === 'string' && query.name.trim()) {
    conditions.push('LOWER(v.full_name) LIKE LOWER(?)');
    params.push(`%${query.name.trim()}%`);
  }

  if (typeof query.phone === 'string' && query.phone.trim()) {
    conditions.push('LOWER(v.phone) LIKE LOWER(?)');
    params.push(`%${query.phone.trim()}%`);
  }

  if (typeof query.office === 'string' && query.office.trim()) {
    conditions.push('(LOWER(o.company_name) LIKE LOWER(?) OR LOWER(v.designation_company) LIKE LOWER(?))');
    const term = `%${query.office.trim()}%`;
    params.push(term, term);
  }

  if (typeof query.addedBy === 'string' && query.addedBy.trim()) {
    conditions.push('LOWER(u1.full_name) LIKE LOWER(?)');
    params.push(`%${query.addedBy.trim()}%`);
  }

  if (typeof query.status === 'string' && (query.status === 'Checked-In' || query.status === 'Checked-Out')) {
    conditions.push('v.status = ?');
    params.push(query.status);
  }

  if (typeof query.floorNumber === 'string' && query.floorNumber.trim()) {
    const floor = Number(query.floorNumber);
    if (Number.isInteger(floor) && floor >= 1 && floor <= 19) {
      conditions.push('v.floor_number = ?');
      params.push(floor);
    }
  }

  if (typeof query.search === 'string' && query.search.trim()) {
    const q = `%${query.search.trim()}%`;
    conditions.push(
      '(LOWER(v.full_name) LIKE LOWER(?) OR LOWER(v.phone) LIKE LOWER(?) OR LOWER(o.company_name) LIKE LOWER(?) OR LOWER(c.card_number) LIKE LOWER(?))'
    );
    params.push(q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `${VISITOR_SELECT} ${whereClause} ORDER BY v.check_in_at DESC`;
  return { sql, params };
}

export function listVisitors(req: AuthenticatedRequest, res: Response): void {
  const { sql, params } = buildVisitorQuery(req.query as Record<string, unknown>, req.user);
  const visitors = db.prepare(sql).all(...params);
  res.json({ visitors });
}

function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportVisitorsCsv(req: AuthenticatedRequest, res: Response): void {
  const { sql, params } = buildVisitorQuery(req.query as Record<string, unknown>, req.user);
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  const headers = [
    'ID',
    'Visitor Name',
    'Phone',
    'Designation / Company',
    'Purpose of Visit',
    'Floor',
    'Office / Tenant',
    'Suite',
    'Visitor Card',
    'Check-In Date & Time',
    'Check-Out Date & Time',
    'Status',
    'Added By',
    'Checked Out By',
  ];

  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.fullName,
        r.phone,
        r.designationCompany,
        r.purposeOfVisit,
        `Floor ${r.floorNumber}`,
        r.officeName,
        r.suiteNumber,
        `#${r.cardNumber}`,
        r.checkInAt,
        r.checkOutAt ?? '',
        r.status,
        r.addedByName,
        r.checkedOutByName ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const filename = `ayal-fms-visitors-${new Date().toISOString().slice(0, 10)}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send('\uFEFF' + lines.join('\r\n'));
}

export function listCards(req: AuthenticatedRequest, res: Response): void {
  const conditions: string[] = ['vc.deleted_at IS NULL', '(vc.office_id IS NULL OR o.deleted_at IS NULL)'];
  const params: (string | number)[] = [];

  if (typeof req.query.status === 'string' && req.query.status.trim()) {
    conditions.push('vc.status = ?');
    params.push(req.query.status.trim());
  }

  if (typeof req.query.officeId === 'string' && req.query.officeId.trim()) {
    const officeId = Number(req.query.officeId);
    if (Number.isInteger(officeId) && officeId > 0) {
      conditions.push(
        '(vc.office_id = ? OR EXISTS (SELECT 1 FROM visitor_card_offices vco WHERE vco.card_id = vc.id AND vco.office_id = ?))'
      );
      params.push(officeId, officeId);
    }
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const sql = `
    SELECT vc.id, vc.card_number AS cardNumber, vc.card_seq AS cardSeq, vc.office_id AS officeId, vc.status, vc.updated_at AS updatedAt
    FROM visitor_cards vc
    LEFT JOIN offices o ON vc.office_id = o.id
    ${whereClause}
    ORDER BY COALESCE(vc.card_seq, CAST(vc.card_number AS INTEGER)) ASC, vc.id ASC
  `;
  const cards = db.prepare(sql).all(...params);
  res.json({ cards });
}

export function checkInVisitor(req: AuthenticatedRequest, res: Response): void {
  const parsed = checkInVisitorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid visitor data' });
    return;
  }

  const data = parsed.data;
  const office = db
    .prepare('SELECT id, floor_number, status, deleted_at FROM offices WHERE id = ?')
    .get(data.officeId) as { id: number; floor_number: number; status: string; deleted_at: string | null } | undefined;

  if (!office || office.deleted_at !== null || office.status !== 'Active') {
    res.status(400).json({ message: 'Selected company is not active or does not exist' });
    return;
  }

  const effectiveFloor = data.floorNumber ?? office.floor_number;

  const card = db
    .prepare('SELECT id, card_number, office_id, status FROM visitor_cards WHERE id = ? AND deleted_at IS NULL')
    .get(data.cardId) as
    | { id: number; card_number: string; office_id: number | null; status: string }
    | undefined;

  if (!card) {
    res.status(404).json({ message: 'Selected visitor card not found' });
    return;
  }
  const hasSharedLink = db
    .prepare('SELECT 1 FROM visitor_card_offices WHERE card_id = ? AND office_id = ? LIMIT 1')
    .get(card.id, data.officeId);
  if (card.office_id !== null && card.office_id !== data.officeId && !hasSharedLink) {
    res.status(400).json({
      message: `Visitor Card #${card.card_number} does not belong to the selected company.`,
    });
    return;
  }
  if (card.status !== 'Available') {
    res.status(409).json({
      message: `Visitor Card #${card.card_number} is currently ${card.status}. Please select an Available card.`,
    });
    return;
  }

  const extraNames = (data.additionalNames ?? []).map((n) => n.trim()).filter(Boolean);
  const combinedFullName =
    extraNames.length > 0 ? `${data.fullName}, ${extraNames.join(', ')}` : data.fullName;

  const checkInAt = new Date().toISOString();
  try {
    db.exec('BEGIN IMMEDIATE');
    const insertResult = db
      .prepare(
        `INSERT INTO visitors
         (full_name, phone, designation_company, purpose_of_visit, floor_number, office_id, card_id, check_in_at, status, added_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Checked-In', ?)`
      )
      .run(
        combinedFullName,
        data.phone,
        data.designationCompany || '—',
        data.purposeOfVisit || '—',
        effectiveFloor,
        data.officeId,
        data.cardId,
        checkInAt,
        req.user!.id
      );

    db.prepare(
      "UPDATE visitor_cards SET status = 'In-Use', updated_at = datetime('now') WHERE id = ?"
    ).run(data.cardId);

    db.exec('COMMIT');

    const created = db
      .prepare(`${VISITOR_SELECT} WHERE v.id = ?`)
      .get(Number(insertResult.lastInsertRowid));
    res.status(201).json({ visitor: created, message: 'Visitor checked in successfully' });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ message: 'Failed to check in visitor', error: String(err) });
  }
}

export function checkOutVisitor(req: AuthenticatedRequest, res: Response): void {
  const visitorId = Number(req.params.id);
  if (!Number.isInteger(visitorId) || visitorId <= 0) {
    res.status(400).json({ message: 'Invalid visitor ID' });
    return;
  }

  const visitor = db
    .prepare('SELECT id, card_id, status FROM visitors WHERE id = ?')
    .get(visitorId) as { id: number; card_id: number; status: string } | undefined;

  if (!visitor) {
    res.status(404).json({ message: 'Visitor record not found' });
    return;
  }
  if (visitor.status === 'Checked-Out') {
    res.status(409).json({ message: 'Visitor is already checked out' });
    return;
  }

  const checkOutAt = new Date().toISOString();
  try {
    db.exec('BEGIN IMMEDIATE');
    db.prepare(
      `UPDATE visitors
       SET status = 'Checked-Out', check_out_at = ?, checked_out_by_user_id = ?
       WHERE id = ?`
    ).run(checkOutAt, req.user!.id, visitorId);

    db.prepare(
      "UPDATE visitor_cards SET status = 'Available', updated_at = datetime('now') WHERE id = ?"
    ).run(visitor.card_id);

    db.exec('COMMIT');

    const updated = db.prepare(`${VISITOR_SELECT} WHERE v.id = ?`).get(visitorId);
    res.json({ visitor: updated, message: 'Visitor checked out and card released' });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ message: 'Failed to check out visitor', error: String(err) });
  }
}

export function deleteVisitor(req: AuthenticatedRequest, res: Response): void {
  const visitorId = Number(req.params.id);
  if (!Number.isInteger(visitorId) || visitorId <= 0) {
    res.status(400).json({ message: 'Invalid visitor ID' });
    return;
  }

  const visitor = db
    .prepare('SELECT id, card_id, status FROM visitors WHERE id = ?')
    .get(visitorId) as { id: number; card_id: number; status: string } | undefined;

  if (!visitor) {
    res.status(404).json({ message: 'Visitor record not found' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    if (visitor.status === 'Checked-In') {
      db.prepare(
        "UPDATE visitor_cards SET status = 'Available', updated_at = datetime('now') WHERE id = ?"
      ).run(visitor.card_id);
    }
    db.prepare('DELETE FROM visitors WHERE id = ?').run(visitorId);
    db.exec('COMMIT');
    res.json({ message: 'Visitor log deleted successfully' });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ message: 'Failed to delete visitor log', error: String(err) });
  }
}
