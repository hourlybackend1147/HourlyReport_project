import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  findEmployeeById,
  findUserAccountByEmail,
  findUserAccountById,
  hasAnyAdminAccount,
  linkFirebaseUserToEmployeeAccount,
  upsertAdminUser,
} from '../db/queries.ts';
import { verifySessionToken } from '../server/security.ts';

export interface AuthenticatedPrincipal {
  accountId: number;
  uid: string | null;
  email: string;
  displayName: string;
  role: 'ADMIN' | 'EMPLOYEE';
  employeeId: number | null;
}

export interface AuthRequest extends Request {
  principal?: AuthenticatedPrincipal;
}

export function getAdminOwnerEmail(): string {
  return (process.env['ADMIN_OWNER_EMAIL'] || 'hourlybackend1147@gmail.com')
    .trim()
    .toLowerCase();
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
    return;
  }

  // 1. Check server-signed HMAC bearer token (Email/Password individual login)
  if (token.startsWith('cp1.')) {
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Unauthorized: Invalid or expired session token' });
      return;
    }

    try {
      const account = await findUserAccountById(payload.sub);
      if (!account || !account.isActive) {
        res.status(403).json({ error: 'Forbidden: Account is inactive or removed' });
        return;
      }

      if (account.role === 'EMPLOYEE') {
        if (!account.employeeId) {
          res.status(403).json({ error: 'Forbidden: Employee profile missing' });
          return;
        }
        const emp = await findEmployeeById(account.employeeId);
        if (!emp || !emp.isActive) {
          res.status(403).json({ error: 'Forbidden: Employee account deactivated' });
          return;
        }
      }

      req.principal = {
        accountId: account.id,
        uid: account.uid,
        email: account.email,
        displayName: account.displayName,
        role: account.role === 'ADMIN' ? 'ADMIN' : 'EMPLOYEE',
        employeeId: account.employeeId,
      };
      next();
      return;
    } catch (error) {
      console.error('Session verification error:', error);
      res.status(500).json({ error: 'Authentication verification failed' });
      return;
    }
  }

  // 2. Verify Firebase ID Token (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email ?? '').trim().toLowerCase();
    if (!email) {
      res.status(403).json({ error: 'Forbidden: Account has no verified email address' });
      return;
    }

    const displayName = decoded.name || email.split('@')[0];
    const ownerEmail = getAdminOwnerEmail();
    const existing = await findUserAccountByEmail(email);
    const anyAdminExists = await hasAnyAdminAccount();

    if (
      (existing && existing.role === 'ADMIN') ||
      email === ownerEmail ||
      !anyAdminExists
    ) {
      const adminAcc = await upsertAdminUser(decoded.uid, email, displayName);
      req.principal = {
        accountId: adminAcc.id,
        uid: adminAcc.uid,
        email: adminAcc.email,
        displayName: adminAcc.displayName,
        role: 'ADMIN',
        employeeId: adminAcc.employeeId,
      };
      next();
      return;
    }

    const linked = await linkFirebaseUserToEmployeeAccount(decoded.uid, email, displayName);
    if (!linked) {
      res.status(403).json({
        error:
          'Access denied: Your email is not registered as an employee. Contact your administrator.',
      });
      return;
    }

    if (!linked.employee.isActive || !linked.account.isActive) {
      res.status(403).json({
        error: 'Access denied: Your employee account has been deactivated.',
      });
      return;
    }

    req.principal = {
      accountId: linked.account.id,
      uid: linked.account.uid,
      email: linked.account.email,
      displayName: linked.employee.name,
      role: 'EMPLOYEE',
      employeeId: linked.employee.id,
    };
    next();
  } catch (error) {
    console.error('Firebase ID token verification failed:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid authentication token' });
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.principal) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (req.principal.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden: Administrator privileges required' });
    return;
  }
  next();
};
