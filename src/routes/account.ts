import { randomUUID } from 'crypto';
import { Router, type Response } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  addresses,
  notifications,
  orders,
  payments,
  productImages,
  products,
  supportMessages,
  supportTickets,
  users,
  wishlists,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { writeAuditLog } from '../services/audit.ts';

export const accountRouter = Router();

accountRouter.use(requireAuth);

accountRouter.get('/auth/me', async (req: AuthRequest, res: Response) => {
  const [userRow] = await db.select().from(users).where(eq(users.id, req.dbUser!.id));
  res.json({
    user: userRow,
    roles: req.dbUser!.roles,
    permissions: req.dbUser!.permissions,
  });
});

accountRouter.patch('/account/profile', async (req: AuthRequest, res: Response) => {
  try {
    const fullName = String(req.body?.fullName || '').trim().slice(0, 100);
    const phone = String(req.body?.phone || '').trim().slice(0, 30);
    const preferredLanguage = req.body?.preferredLanguage === 'en' ? 'en' : 'km';
    const preferredCurrency = req.body?.preferredCurrency === 'USD' ? 'USD' : 'KHR';

    const [updated] = await db
      .update(users)
      .set({
        fullName: fullName || req.dbUser!.fullName,
        phone,
        preferredLanguage,
        preferredCurrency,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.dbUser!.id))
      .returning();

    res.json({ user: updated });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

accountRouter.get('/account/addresses', async (req: AuthRequest, res: Response) => {
  const list = await db
    .select()
    .from(addresses)
    .where(eq(addresses.userId, req.dbUser!.id))
    .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
  res.json({ addresses: list });
});

accountRouter.post('/account/addresses', async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    if (!body['fullName'] || !body['phone'] || !body['province'] || !body['district'] || !body['streetAddress']) {
      res.status(400).json({ error: 'Missing required Cambodian address fields' });
      return;
    }
    if (body['isDefault']) {
      await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.dbUser!.id));
    }
    const [created] = await db
      .insert(addresses)
      .values({
        userId: req.dbUser!.id,
        label: String(body['label'] || 'Home'),
        fullName: String(body['fullName']),
        phone: String(body['phone']),
        province: String(body['province']),
        district: String(body['district']),
        commune: String(body['commune'] || ''),
        village: String(body['village'] || ''),
        streetAddress: String(body['streetAddress']),
        deliveryInstructions: String(body['deliveryInstructions'] || ''),
        isDefault: Boolean(body['isDefault']),
      })
      .returning();
    res.status(201).json({ address: created });
  } catch (err) {
    console.error('Add address error:', err);
    res.status(500).json({ error: 'Failed to save address' });
  }
});

accountRouter.delete('/account/addresses/:id', async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  await db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, req.dbUser!.id)));
  res.json({ deleted: true });
});

accountRouter.get('/account/wishlist', async (req: AuthRequest, res: Response) => {
  const rows = await db.select().from(wishlists).where(eq(wishlists.userId, req.dbUser!.id));
  if (rows.length === 0) {
    res.json({ items: [] });
    return;
  }
  const prodIds = rows.map((r) => r.productId);
  const [prods, imgs] = await Promise.all([
    db.select().from(products).where(inArray(products.id, prodIds)),
    db.select().from(productImages).where(inArray(productImages.productId, prodIds)),
  ]);
  const items = prods.map((p) => ({
    ...p,
    imageUrl: imgs.find((im) => im.productId === p.id && im.isPrimary)?.url || imgs.find((im) => im.productId === p.id)?.url || '',
  }));
  res.json({ items });
});

accountRouter.post('/account/wishlist/:productId', async (req: AuthRequest, res: Response) => {
  const productId = Number(req.params['productId']);
  const existing = await db
    .select()
    .from(wishlists)
    .where(and(eq(wishlists.userId, req.dbUser!.id), eq(wishlists.productId, productId)));
  if (existing.length > 0) {
    await db.delete(wishlists).where(eq(wishlists.id, existing[0].id));
    res.json({ wishlisted: false });
  } else {
    await db.insert(wishlists).values({ userId: req.dbUser!.id, productId });
    res.json({ wishlisted: true });
  }
});

accountRouter.get('/account/payments', async (req: AuthRequest, res: Response) => {
  const userOrders = await db.select().from(orders).where(eq(orders.userId, req.dbUser!.id));
  if (userOrders.length === 0) {
    res.json({ payments: [] });
    return;
  }
  const orderIds = userOrders.map((o) => o.id);
  const payRows = await db.select().from(payments).where(inArray(payments.orderId, orderIds)).orderBy(desc(payments.createdAt));
  const orderById = new Map(userOrders.map((o) => [o.id, o]));
  res.json({
    payments: payRows.map((p) => ({
      ...p,
      orderNumber: orderById.get(p.orderId)?.orderNumber || '',
    })),
  });
});

accountRouter.get('/account/notifications', async (req: AuthRequest, res: Response) => {
  const list = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.userId, req.dbUser!.id), eq(notifications.audience, 'CUSTOMER')))
    .orderBy(desc(notifications.createdAt))
    .limit(40);
  res.json({ notifications: list });
});

accountRouter.post('/account/notifications/read', async (req: AuthRequest, res: Response) => {
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.userId, req.dbUser!.id), eq(notifications.audience, 'CUSTOMER')));
  res.json({ ok: true });
});

accountRouter.get('/account/support', async (req: AuthRequest, res: Response) => {
  const tickets = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.userId, req.dbUser!.id))
    .orderBy(desc(supportTickets.createdAt));
  const ticketIds = tickets.map((t) => t.id);
  const msgs =
    ticketIds.length > 0
      ? await db
          .select()
          .from(supportMessages)
          .where(and(inArray(supportMessages.ticketId, ticketIds), eq(supportMessages.isInternalNote, false)))
      : [];
  res.json({
    tickets: tickets.map((t) => ({
      ...t,
      messages: msgs.filter((m) => m.ticketId === t.id),
    })),
  });
});

accountRouter.post('/account/support', async (req: AuthRequest, res: Response) => {
  try {
    const subject = String(req.body?.subject || '').trim().slice(0, 160);
    const category = String(req.body?.category || 'ORDER').trim();
    const message = String(req.body?.message || '').trim().slice(0, 2000);
    const orderId = req.body?.orderId ? Number(req.body.orderId) : null;
    if (!subject || !message) {
      res.status(400).json({ error: 'Subject and message are required' });
      return;
    }

    const ticketNumber = `TKT-${randomUUID().slice(0, 8).toUpperCase()}`;
    const [ticket] = await db
      .insert(supportTickets)
      .values({
        ticketNumber,
        userId: req.dbUser!.id,
        orderId,
        category,
        priority: 'MEDIUM',
        status: 'OPEN',
        subject,
      })
      .returning();

    await db.insert(supportMessages).values({
      ticketId: ticket.id,
      senderUserId: req.dbUser!.id,
      isInternalNote: false,
      message,
    });

    await writeAuditLog({
      userId: req.dbUser!.id,
      username: req.dbUser!.email,
      role: req.dbUser!.roles[0] || 'CUSTOMER',
      action: 'SUPPORT_TICKET_CREATED',
      resourceType: 'SUPPORT_TICKET',
      resourceId: ticket.ticketNumber,
      req,
    });

    res.status(201).json({ ticket });
  } catch (err) {
    console.error('Support ticket create error:', err);
    res.status(500).json({ error: 'Failed to submit support ticket' });
  }
});

accountRouter.post('/account/support/:id/messages', async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  const message = String(req.body?.message || '').trim().slice(0, 2000);
  if (!message) {
    res.status(400).json({ error: 'Message required' });
    return;
  }
  const [ticket] = await db
    .select()
    .from(supportTickets)
    .where(and(eq(supportTickets.id, id), eq(supportTickets.userId, req.dbUser!.id)));
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }
  const [created] = await db
    .insert(supportMessages)
    .values({
      ticketId: ticket.id,
      senderUserId: req.dbUser!.id,
      isInternalNote: false,
      message,
    })
    .returning();
  res.status(201).json({ message: created });
});
