import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users, userRoles, roles, rolePermissions, permissions } from '../db/schema.ts';
import { ensureSeeded } from '../db/seed.ts';

export interface DbUserContext {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  status: string;
  roles: string[];
  permissions: string[];
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUserContext;
}

// Primary bootstrap admin emails (owner + optional env override)
const BOOTSTRAP_SUPER_ADMIN_EMAILS = new Set(
  ['namtola4444@gmail.com', process.env['SUPER_ADMIN_EMAIL'] || '']
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
);

export async function syncUserContext(firebaseUser: DecodedIdToken): Promise<DbUserContext> {
  await ensureSeeded();
  const email = (firebaseUser.email || '').trim().toLowerCase();
  const fullName = firebaseUser.name || email.split('@')[0] || 'Customer';
  const avatarUrl = firebaseUser.picture || '';

  const isBootstrapOwner = BOOTSTRAP_SUPER_ADMIN_EMAILS.has(email);

  const [upserted] = await db
    .insert(users)
    .values({
      uid: firebaseUser.uid,
      email,
      fullName,
      avatarUrl,
      status: 'ACTIVE',
      lastLoginAt: new Date(),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email,
        ...(isBootstrapOwner ? { status: 'ACTIVE' } : {}),
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      },
    })
    .returning();

  // Check assigned roles
  let assignedRoles = await db
    .select({ code: roles.code, roleId: roles.id })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, upserted.id));

  if (isBootstrapOwner && !assignedRoles.some((r) => r.code === 'SUPER_ADMIN')) {
    const [superRole] = await db.select().from(roles).where(eq(roles.code, 'SUPER_ADMIN'));
    if (superRole) {
      await db
        .insert(userRoles)
        .values({ userId: upserted.id, roleId: superRole.id, assignedBy: 'bootstrap-super-admin' })
        .onConflictDoNothing();
      assignedRoles = [...assignedRoles, { code: superRole.code, roleId: superRole.id }];
    }
  } else if (assignedRoles.length === 0) {
    const [customerRole] = await db.select().from(roles).where(eq(roles.code, 'CUSTOMER'));
    if (customerRole) {
      await db
        .insert(userRoles)
        .values({ userId: upserted.id, roleId: customerRole.id, assignedBy: 'auth-sync' })
        .onConflictDoNothing();
      assignedRoles = [{ code: customerRole.code, roleId: customerRole.id }];
    }
  }

  const roleCodes = assignedRoles.map((r) => r.code);

  // Fetch permissions across all assigned roles
  const allPermSet = new Set<string>();
  for (const r of assignedRoles) {
    const rows = await db
      .select({ code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, r.roleId));
    rows.forEach((row) => allPermSet.add(row.code));
  }

  return {
    id: upserted.id,
    uid: upserted.uid,
    email: upserted.email,
    fullName: upserted.fullName,
    status: upserted.status,
    roles: roleCodes,
    permissions: Array.from(allPermSet),
  };
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.dbUser = await syncUserContext(decoded);
  } catch {
    // Optional auth continues anonymously if token is invalid/expired
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.dbUser = await syncUserContext(decoded);
    if (req.dbUser.status === 'SUSPENDED') {
      res.status(403).json({ error: 'Account is suspended' });
      return;
    }
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
};

export const requirePermission = (...requiredPerms: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (req.dbUser.roles.includes('SUPER_ADMIN')) {
      next();
      return;
    }
    const hasAny = requiredPerms.some((p) => req.dbUser!.permissions.includes(p));
    if (!hasAny) {
      res.status(403).json({ error: 'Insufficient permissions for this action' });
      return;
    }
    next();
  };
};

export const requireAdminAccess = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.dbUser) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const adminRoles = [
    'SUPER_ADMIN',
    'ADMIN',
    'MANAGER',
    'PRODUCT_MANAGER',
    'ORDER_MANAGER',
    'FINANCE',
    'CUSTOMER_SUPPORT',
    'INVENTORY_MANAGER',
    'AUDITOR',
  ];
  const isStaff = req.dbUser.roles.some((r) => adminRoles.includes(r));
  if (!isStaff) {
    res.status(403).json({ error: 'Administrator privileges required' });
    return;
  }
  next();
};
