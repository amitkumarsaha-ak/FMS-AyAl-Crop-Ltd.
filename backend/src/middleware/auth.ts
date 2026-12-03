import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { db } from '../db/database';

export type UserRole = 'Admin' | 'Front Desk Officer' | 'Corporate User';

export interface AuthUser {
  id: number;
  fullName: string;
  username: string;
  email: string;
  role: UserRole;
  officeId: number | null;
  officeName: string | null;
  officeIds: number[];
  officeNames: string[];
  status: 'Active' | 'Disabled';
}

export function getUserAssignedOffices(
  userId: number,
  fallbackOfficeId?: number | null
): { officeIds: number[]; officeNames: string[] } {
  const rows = db
    .prepare(
      `SELECT o.id, o.company_name AS companyName, o.floor_number AS floorNumber
       FROM user_offices uo
       JOIN offices o ON o.id = uo.office_id
       WHERE uo.user_id = ? AND o.deleted_at IS NULL
       ORDER BY o.floor_number ASC, o.id ASC`
    )
    .all(userId) as Array<{ id: number; companyName: string; floorNumber: number }>;

  if (rows.length > 0) {
    return {
      officeIds: rows.map((r) => r.id),
      officeNames: rows.map((r) => `Floor ${r.floorNumber} — ${r.companyName}`),
    };
  }

  if (fallbackOfficeId) {
    const fallback = db
      .prepare(
        `SELECT id, company_name AS companyName, floor_number AS floorNumber
         FROM offices WHERE id = ? AND deleted_at IS NULL`
      )
      .get(fallbackOfficeId) as { id: number; companyName: string; floorNumber: number } | undefined;
    if (fallback) {
      return {
        officeIds: [fallback.id],
        officeNames: [`Floor ${fallback.floorNumber} — ${fallback.companyName}`],
      };
    }
  }

  return { officeIds: [], officeNames: [] };
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

interface JwtPayload {
  userId: number;
  role: UserRole;
}

export function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Authentication required' });
    return;
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    const row = db
      .prepare(
        `SELECT u.id, u.full_name, u.username, u.email, u.role, u.office_id, o.company_name AS office_name, u.status
         FROM users u
         LEFT JOIN offices o ON u.office_id = o.id
         WHERE u.id = ?`
      )
      .get(decoded.userId) as
      | {
          id: number;
          full_name: string;
          username: string;
          email: string;
          role: UserRole;
          office_id: number | null;
          office_name: string | null;
          status: 'Active' | 'Disabled';
        }
      | undefined;

    if (!row) {
      res.status(401).json({ message: 'User account not found' });
      return;
    }
    if (row.status !== 'Active') {
      res.status(403).json({ message: 'Account is disabled. Contact your administrator.' });
      return;
    }

    const assigned = getUserAssignedOffices(row.id, row.office_id);

    req.user = {
      id: row.id,
      fullName: row.full_name,
      username: row.username,
      email: row.email,
      role: row.role,
      officeId: assigned.officeIds[0] ?? row.office_id ?? null,
      officeName: assigned.officeNames[0] ?? row.office_name ?? null,
      officeIds: assigned.officeIds,
      officeNames: assigned.officeNames,
      status: row.status,
    };
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired session token' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ message: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        message: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}
