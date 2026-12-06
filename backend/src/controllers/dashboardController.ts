import { Response } from 'express';
import { db } from '../db/database';
import { AuthenticatedRequest } from '../middleware/auth';

export type KpiMetricKey =
  | 'today_checkin'
  | 'today_checkout'
  | 'currently_inside'
  | 'today_total'
  | 'weekly'
  | 'monthly'
  | 'all_time';

export function getTimeBoundaries() {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const startOfWeek = new Date(startOfToday);
  // Monday as start of corporate week (or Sunday if today is Sunday -> go back 6 days)
  const day = startOfToday.getDay();
  const diffToMonday = day === 0 ? 6 : day - 1;
  startOfWeek.setDate(startOfToday.getDate() - diffToMonday);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

  return {
    startOfTodayIso: startOfToday.toISOString(),
    startOfWeekIso: startOfWeek.toISOString(),
    startOfMonthIso: startOfMonth.toISOString(),
  };
}

export function getDashboardStats(req: AuthenticatedRequest, res: Response): void {
  const { startOfTodayIso, startOfWeekIso, startOfMonthIso } = getTimeBoundaries();
  const isHost = req.user?.role === 'Corporate User';
  const hostOfficeIds = req.user?.officeIds ?? (req.user?.officeId ? [req.user.officeId] : []);
  const hostFilter = isHost
    ? hostOfficeIds.length > 0
      ? `office_id IN (${hostOfficeIds.map(() => '?').join(', ')})`
      : '1 = 0'
    : '1 = 1';
  const hostParams = isHost && hostOfficeIds.length > 0 ? hostOfficeIds : [];

  const todayCheckIn = (
    db
      .prepare(`SELECT COUNT(*) as count FROM visitors WHERE (${hostFilter}) AND check_in_at >= ?`)
      .get(...hostParams, startOfTodayIso) as { count: number }
  ).count;

  const todayCheckOut = (
    db
      .prepare(
        `SELECT COUNT(*) as count FROM visitors WHERE (${hostFilter}) AND status = 'Checked-Out' AND check_out_at >= ?`
      )
      .get(...hostParams, startOfTodayIso) as { count: number }
  ).count;

  const currentlyInside = (
    db
      .prepare(`SELECT COUNT(*) as count FROM visitors WHERE (${hostFilter}) AND status = 'Checked-In'`)
      .get(...hostParams) as { count: number }
  ).count;

  const todayTotal = (
    db
      .prepare(
        `SELECT COUNT(*) as count FROM visitors WHERE (${hostFilter}) AND (check_in_at >= ? OR (check_out_at IS NOT NULL AND check_out_at >= ?))`
      )
      .get(...hostParams, startOfTodayIso, startOfTodayIso) as { count: number }
  ).count;

  const weeklyVisitors = (
    db
      .prepare(`SELECT COUNT(*) as count FROM visitors WHERE (${hostFilter}) AND check_in_at >= ?`)
      .get(...hostParams, startOfWeekIso) as { count: number }
  ).count;

  const monthlyVisitors = (
    db
      .prepare(`SELECT COUNT(*) as count FROM visitors WHERE (${hostFilter}) AND check_in_at >= ?`)
      .get(...hostParams, startOfMonthIso) as { count: number }
  ).count;

  const allTimeTotal = (
    db
      .prepare(`SELECT COUNT(*) as count FROM visitors WHERE (${hostFilter})`)
      .get(...hostParams) as { count: number }
  ).count;

  const availableCards = (
    db
      .prepare(
        `SELECT COUNT(*) as count FROM visitor_cards vc
         WHERE vc.status = 'Available'
           AND vc.deleted_at IS NULL
           AND (
             EXISTS (SELECT 1 FROM offices o WHERE o.id = vc.office_id AND o.deleted_at IS NULL)
             OR EXISTS (SELECT 1 FROM visitor_card_offices vco JOIN offices o ON o.id = vco.office_id WHERE vco.card_id = vc.id AND o.deleted_at IS NULL)
           )`
      )
      .get() as { count: number }
  ).count;

  const totalCards = (
    db
      .prepare(
        `SELECT COUNT(*) as count FROM visitor_cards vc
         WHERE vc.deleted_at IS NULL
           AND (
             EXISTS (SELECT 1 FROM offices o WHERE o.id = vc.office_id AND o.deleted_at IS NULL)
             OR EXISTS (SELECT 1 FROM visitor_card_offices vco JOIN offices o ON o.id = vco.office_id WHERE vco.card_id = vc.id AND o.deleted_at IS NULL)
           )`
      )
      .get() as { count: number }
  ).count;

  const activeOffices = (
    db
      .prepare("SELECT COUNT(*) as count FROM offices WHERE status = 'Active' AND deleted_at IS NULL")
      .get() as { count: number }
  ).count;

  const floorsRows = db
    .prepare('SELECT floor_number as floorNumber, label FROM floors ORDER BY floor_number DESC')
    .all() as Array<{ floorNumber: number; label: string }>;

  const activeOfficeRows = db
    .prepare(
      `SELECT id, floor_number as floorNumber, company_name as companyName, suite_number as suiteNumber
       FROM offices
       WHERE status = 'Active' AND deleted_at IS NULL
       ORDER BY floor_number DESC, company_name ASC`
    )
    .all() as Array<{ id: number; floorNumber: number; companyName: string; suiteNumber: string }>;

  const insideByFloorRows = db
    .prepare(
      `SELECT floor_number as floorNumber, COUNT(*) as count
       FROM visitors
       WHERE (${hostFilter}) AND status = 'Checked-In'
       GROUP BY floor_number`
    )
    .all(...hostParams) as Array<{ floorNumber: number; count: number }>;

  const insideByFloorMap = new Map<number, number>();
  for (const row of insideByFloorRows) {
    insideByFloorMap.set(row.floorNumber, row.count);
  }

  const visibleActiveOffices = isHost
    ? activeOfficeRows.filter((o) => hostOfficeIds.includes(o.id))
    : activeOfficeRows;

  const officesByFloorMap = new Map<number, string[]>();
  for (const office of visibleActiveOffices) {
    const list = officesByFloorMap.get(office.floorNumber) ?? [];
    list.push(office.companyName);
    officesByFloorMap.set(office.floorNumber, list);
  }

  const floorStack = floorsRows.map((f) => {
    const officeNames = officesByFloorMap.get(f.floorNumber) ?? [];
    return {
      floorNumber: f.floorNumber,
      label: f.label,
      activeOfficesCount: officeNames.length,
      insideVisitorsCount: insideByFloorMap.get(f.floorNumber) ?? 0,
      officeNames,
    };
  });

  const visitedTodayRows = db
    .prepare(
      `SELECT DISTINCT office_id as officeId
       FROM visitors
       WHERE (${hostFilter}) AND check_in_at >= ?`
    )
    .all(...hostParams, startOfTodayIso) as Array<{ officeId: number }>;
  const visitedTodaySet = new Set(visitedTodayRows.map((r) => r.officeId));

  const officesWithCardsRows = db
    .prepare(
      `SELECT DISTINCT office_id as officeId FROM (
         SELECT office_id FROM visitor_cards WHERE office_id IS NOT NULL AND deleted_at IS NULL
         UNION
         SELECT vco.office_id FROM visitor_card_offices vco
         JOIN visitor_cards vc ON vc.id = vco.card_id
         WHERE vc.deleted_at IS NULL
       )`
    )
    .all() as Array<{ officeId: number }>;
  const officesWithCardsSet = new Set(officesWithCardsRows.map((r) => r.officeId));

  const noVisitorsToday = visibleActiveOffices
    .filter((o) => !visitedTodaySet.has(o.id))
    .map(({ id, companyName, floorNumber, suiteNumber }) => ({
      id,
      companyName,
      floorNumber,
      suiteNumber,
    }));

  const noCardsAssigned = visibleActiveOffices
    .filter((o) => !officesWithCardsSet.has(o.id))
    .map(({ id, companyName, floorNumber, suiteNumber }) => ({
      id,
      companyName,
      floorNumber,
      suiteNumber,
    }));

  res.json({
    kpis: {
      todayCheckIn,
      todayCheckOut,
      currentlyInside,
      todayTotal,
      weeklyVisitors,
      monthlyVisitors,
      allTimeTotal,
    },
    building: {
      totalFloors: floorsRows.length || 19,
      activeOffices,
      availableCards,
      totalCards,
    },
    floorStack,
    quietOffices: {
      noVisitorsToday,
      noCardsAssigned,
    },
  });
}
