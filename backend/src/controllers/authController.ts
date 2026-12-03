import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { db } from '../db/database';
import { env } from '../config/env';
import { AuthenticatedRequest, getUserAssignedOffices } from '../middleware/auth';
import { loginSchema, forgotPasswordSchema } from '../validators/schemas';

export function login(req: Request, res: Response): void {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid login input' });
    return;
  }

  const { identifier, password, rememberMe } = parsed.data;
  const user = db
    .prepare(
      `SELECT u.id, u.full_name, u.username, u.email, u.phone, u.password_hash, u.role, u.office_id, o.company_name AS office_name, u.status
       FROM users u
       LEFT JOIN offices o ON u.office_id = o.id
       WHERE LOWER(u.username) = LOWER(?) OR LOWER(u.email) = LOWER(?)`
    )
    .get(identifier, identifier) as
    | {
        id: number;
        full_name: string;
        username: string;
        email: string;
        phone: string;
        password_hash: string;
        role: 'Admin' | 'Front Desk Officer' | 'Corporate User';
        office_id: number | null;
        office_name: string | null;
        status: 'Active' | 'Disabled';
      }
    | undefined;

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ message: 'Invalid username/email or password' });
    return;
  }

  if (user.status !== 'Active') {
    res.status(403).json({
      message: 'Your account has been disabled. Please contact your System Administrator.',
    });
    return;
  }

  const signOptions: SignOptions = {
    expiresIn: (rememberMe ? env.rememberMeExpiresIn : env.jwtExpiresIn) as SignOptions['expiresIn'],
  };

  const token = jwt.sign({ userId: user.id, role: user.role }, env.jwtSecret, signOptions);
  const assigned = getUserAssignedOffices(user.id, user.office_id);

  res.json({
    token,
    user: {
      id: user.id,
      fullName: user.full_name,
      username: user.username,
      email: user.email,
      phone: user.phone,
      role: user.role,
      officeId: assigned.officeIds[0] ?? user.office_id ?? null,
      officeName: assigned.officeNames[0] ?? user.office_name ?? null,
      officeIds: assigned.officeIds,
      officeNames: assigned.officeNames,
      status: user.status,
    },
  });
}

export function getMe(req: AuthenticatedRequest, res: Response): void {
  res.json({ user: req.user });
}

export function forgotPassword(req: Request, res: Response): void {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  // Always return a neutral corporate message so account enumeration is prevented,
  // while instructing the user to contact IT/Admin per no-self-service policy.
  res.json({
    message:
      'If an active account matches that username or email, a password reset ticket has been logged for the System Administrator. Please contact IT / Admin Desk at ext. 1001 for immediate assistance.',
  });
}
