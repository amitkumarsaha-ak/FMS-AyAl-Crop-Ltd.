import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db/database';
import { AuthenticatedRequest, getUserAssignedOffices } from '../middleware/auth';
import { createUserSchema, updateUserSchema, resetPasswordSchema } from '../validators/schemas';

interface UserRow {
  id: number;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  role: string;
  officeId: number | null;
  officeName: string | null;
  status: string;
  createdAt: string;
}

const USER_SELECT = `
  SELECT
    u.id,
    u.full_name AS fullName,
    u.username,
    u.email,
    u.phone,
    u.role,
    u.office_id AS officeId,
    o.company_name AS officeName,
    u.status,
    u.created_at AS createdAt
  FROM users u
  LEFT JOIN offices o ON u.office_id = o.id
`;

function enrichUserWithOffices(row: UserRow) {
  const assigned = getUserAssignedOffices(row.id, row.officeId);
  return {
    ...row,
    officeId: assigned.officeIds[0] ?? row.officeId ?? null,
    officeName: assigned.officeNames[0] ?? row.officeName ?? null,
    officeIds: assigned.officeIds,
    officeNames: assigned.officeNames,
  };
}

function validateAndDedupeOfficeIds(ids: number[]): number[] | null {
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) return [];
  const placeholders = uniqueIds.map(() => '?').join(', ');
  const found = db
    .prepare(`SELECT id FROM offices WHERE id IN (${placeholders}) AND deleted_at IS NULL`)
    .all(...uniqueIds) as Array<{ id: number }>;
  if (found.length !== uniqueIds.length) {
    return null;
  }
  return uniqueIds;
}

export function listUsers(_req: AuthenticatedRequest, res: Response): void {
  const rows = db.prepare(`${USER_SELECT} ORDER BY u.id ASC`).all() as unknown as UserRow[];
  const users = rows.map(enrichUserWithOffices);
  res.json({ users });
}

export function createUser(req: AuthenticatedRequest, res: Response): void {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid user data' });
    return;
  }

  const data = parsed.data;
  const effectiveUsername = data.username?.trim() || data.email.trim().toLowerCase();
  const duplicate = db
    .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)')
    .get(effectiveUsername, data.email);

  if (duplicate) {
    res.status(409).json({ message: 'A user with that email or username already exists' });
    return;
  }

  let validatedOfficeIds: number[] = [];
  if (data.role === 'Corporate User') {
    const requestedIds =
      data.officeIds && data.officeIds.length > 0
        ? data.officeIds
        : data.officeId
        ? [data.officeId]
        : [];
    if (requestedIds.length === 0) {
      res.status(400).json({ message: 'Please select at least one company/floor for the Corporate User account' });
      return;
    }
    const valid = validateAndDedupeOfficeIds(requestedIds);
    if (!valid) {
      res.status(404).json({ message: 'One or more selected companies/offices were not found' });
      return;
    }
    validatedOfficeIds = valid;
  }

  const passwordHash = bcrypt.hashSync(data.password, 10);
  const primaryOfficeId = validatedOfficeIds[0] ?? null;

  db.exec('BEGIN');
  let newUserId: number;
  try {
    const result = db
      .prepare(
        `INSERT INTO users (full_name, username, email, phone, password_hash, role, office_id, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')`
      )
      .run(
        data.fullName,
        effectiveUsername,
        data.email,
        data.phone,
        passwordHash,
        data.role,
        primaryOfficeId
      );

    newUserId = Number(result.lastInsertRowid);
    if (validatedOfficeIds.length > 0) {
      const insertLink = db.prepare(
        'INSERT OR IGNORE INTO user_offices (user_id, office_id) VALUES (?, ?)'
      );
      for (const oid of validatedOfficeIds) {
        insertLink.run(newUserId, oid);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ message: 'Failed to create user', error: String(err) });
    return;
  }

  const row = db.prepare(`${USER_SELECT} WHERE u.id = ?`).get(newUserId) as unknown as UserRow;
  res.status(201).json({ user: enrichUserWithOffices(row), message: 'User account created successfully' });
}

export function updateUser(req: AuthenticatedRequest, res: Response): void {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    res.status(400).json({ message: 'Invalid user ID' });
    return;
  }

  const existing = db
    .prepare('SELECT id, role, office_id FROM users WHERE id = ?')
    .get(userId) as { id: number; role: string; office_id: number | null } | undefined;
  if (!existing) {
    res.status(404).json({ message: 'User not found' });
    return;
  }

  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid user update' });
    return;
  }

  const data = parsed.data;
  if (req.user?.id === userId && data.status === 'Disabled') {
    res.status(400).json({ message: 'You cannot disable your own active administrator account' });
    return;
  }

  const nextRole = data.role ?? existing.role;
  const updates: string[] = [];
  const params: (string | number | null)[] = [];

  if (data.fullName !== undefined) {
    updates.push('full_name = ?');
    params.push(data.fullName);
  }
  if (data.email !== undefined) {
    const emailConflict = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?')
      .get(data.email, userId);
    if (emailConflict) {
      res.status(409).json({ message: 'Email is already in use by another account' });
      return;
    }
    updates.push('email = ?');
    params.push(data.email);
  }
  if (data.phone !== undefined) {
    updates.push('phone = ?');
    params.push(data.phone);
  }
  if (data.role !== undefined) {
    updates.push('role = ?');
    params.push(data.role);
  }
  let nextOfficeIds: number[] | null = null;
  if (nextRole === 'Corporate User') {
    const requestedIds =
      data.officeIds !== undefined
        ? data.officeIds
        : data.officeId !== undefined
        ? data.officeId
          ? [data.officeId]
          : []
        : null;

    if (requestedIds !== null) {
      if (requestedIds.length === 0) {
        res.status(400).json({ message: 'Please select at least one company/floor for the Corporate User account' });
        return;
      }
      const valid = validateAndDedupeOfficeIds(requestedIds);
      if (!valid) {
        res.status(404).json({ message: 'One or more selected companies/offices were not found' });
        return;
      }
      nextOfficeIds = valid;
      updates.push('office_id = ?');
      params.push(valid[0]);
    } else {
      const currentAssigned = getUserAssignedOffices(userId, existing.office_id);
      if (currentAssigned.officeIds.length === 0) {
        res.status(400).json({ message: 'Please select at least one company/floor for the Corporate User account' });
        return;
      }
    }
  } else if (data.role !== undefined || data.officeId !== undefined || data.officeIds !== undefined) {
    nextOfficeIds = [];
    updates.push('office_id = ?');
    params.push(null);
  }
  if (data.status !== undefined) {
    updates.push('status = ?');
    params.push(data.status);
  }

  if (updates.length === 0 && nextOfficeIds === null) {
    res.status(400).json({ message: 'No fields provided to update' });
    return;
  }

  updates.push("updated_at = datetime('now')");
  params.push(userId);

  db.exec('BEGIN');
  try {
    db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    if (nextOfficeIds !== null) {
      db.prepare('DELETE FROM user_offices WHERE user_id = ?').run(userId);
      const insertLink = db.prepare(
        'INSERT OR IGNORE INTO user_offices (user_id, office_id) VALUES (?, ?)'
      );
      for (const oid of nextOfficeIds) {
        insertLink.run(userId, oid);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ message: 'Failed to update user', error: String(err) });
    return;
  }

  const row = db.prepare(`${USER_SELECT} WHERE u.id = ?`).get(userId) as unknown as UserRow;

  res.json({ user: enrichUserWithOffices(row), message: 'User updated successfully' });
}

export function resetUserPassword(req: AuthenticatedRequest, res: Response): void {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    res.status(400).json({ message: 'Invalid user ID' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
  if (!existing) {
    res.status(404).json({ message: 'User not found' });
    return;
  }

  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid password' });
    return;
  }

  const hash = bcrypt.hashSync(parsed.data.newPassword, 10);
  db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
    hash,
    userId
  );

  res.json({ message: 'Password reset successfully' });
}

export function deleteUser(req: AuthenticatedRequest, res: Response): void {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    res.status(400).json({ message: 'Invalid user ID' });
    return;
  }

  if (req.user?.id === userId) {
    res.status(400).json({ message: 'You cannot delete your own active administrator account' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
  if (!existing) {
    res.status(404).json({ message: 'User not found' });
    return;
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  res.json({ message: 'User account deleted permanently' });
}
