import { randomUUID } from 'crypto';
import type { Request } from 'express';
import { db } from '../db/index.ts';
import { auditLogs, notifications } from '../db/schema.ts';

export interface AuditInput {
  userId?: number | null;
  username?: string;
  role?: string;
  action: string;
  resourceType: string;
  resourceId?: string | number;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  result?: 'SUCCESS' | 'FAILURE';
  reason?: string;
  req?: Request;
}

export async function writeAuditLog(input: AuditInput): Promise<void> {
  try {
    const ipAddress =
      (input.req?.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      input.req?.socket?.remoteAddress ||
      '';
    const userAgent = (input.req?.headers['user-agent'] as string | undefined)?.slice(0, 240) || '';

    await db.insert(auditLogs).values({
      eventId: `EVT-${randomUUID().slice(0, 12).toUpperCase()}`,
      userId: input.userId ?? null,
      username: input.username || 'system',
      role: input.role || 'SYSTEM',
      action: input.action,
      resourceType: input.resourceType,
      resourceId: String(input.resourceId ?? ''),
      previousValueJson: input.previousValue ?? null,
      newValueJson: input.newValue ?? null,
      ipAddress,
      userAgent,
      result: input.result || 'SUCCESS',
      reason: input.reason || '',
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}

export interface NotificationInput {
  userId?: number | null;
  audience: 'CUSTOMER' | 'ADMIN';
  type: string;
  titleKm: string;
  titleEn: string;
  bodyKm: string;
  bodyEn: string;
  linkUrl?: string;
}

export async function createNotification(input: NotificationInput): Promise<void> {
  try {
    await db.insert(notifications).values({
      userId: input.userId ?? null,
      audience: input.audience,
      type: input.type,
      titleKm: input.titleKm,
      titleEn: input.titleEn,
      bodyKm: input.bodyKm,
      bodyEn: input.bodyEn,
      linkUrl: input.linkUrl || '/',
    });
  } catch (err) {
    console.error('Failed to create notification:', err);
  }
}
