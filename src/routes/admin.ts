import { Router, type Response } from 'express';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  brands,
  categories,
  inventoryMovements,
  notifications,
  orderItems,
  orders,
  orderStatusHistory,
  paymentReconciliations,
  payments,
  paymentTransactions,
  productImages,
  products,
  productVariants,
  roles,
  supportMessages,
  supportTickets,
  systemSettings,
  userRoles,
  users,
} from '../db/schema.ts';
import {
  requireAdminAccess,
  requireAuth,
  requirePermission,
  type AuthRequest,
} from '../middleware/auth.ts';
import { createNotification, writeAuditLog } from '../services/audit.ts';
import { verifyBakongTransactionByMd5 } from '../services/bakong.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdminAccess);

function resolveDateRange(range: string, fromParam?: string, toParam?: string) {
  const now = new Date();
  let start = new Date(now);
  let end = new Date(now);
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);

  if (range === 'yesterday') {
    start.setDate(start.getDate() - 1);
    end = new Date(start);
    end.setHours(23, 59, 59, 999);
  } else if (range === '7d') {
    start.setDate(start.getDate() - 6);
  } else if (range === '30d') {
    start.setDate(start.getDate() - 29);
  } else if (range === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  } else if (range === 'last_month') {
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
  } else if (range === 'custom' && fromParam && toParam) {
    const parsedFrom = new Date(fromParam);
    const parsedTo = new Date(toParam);
    if (!Number.isNaN(parsedFrom.getTime()) && !Number.isNaN(parsedTo.getTime())) {
      start = parsedFrom;
      end = parsedTo;
      end.setHours(23, 59, 59, 999);
    }
  } else if (range === 'all') {
    start = new Date('2020-01-01T00:00:00Z');
  }
  return { start, end };
}

adminRouter.get('/overview', requirePermission('dashboard:read'), async (req: AuthRequest, res: Response) => {
  try {
    const range = String(req.query['range'] || '30d');
    const { start, end } = resolveDateRange(
      range,
      req.query['from'] ? String(req.query['from']) : undefined,
      req.query['to'] ? String(req.query['to']) : undefined,
    );

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(todayStart.getFullYear(), todayStart.getMonth(), 1);

    const [allOrders, allPayments, allProducts, allUsers, allCats, adminNotifs] = await Promise.all([
      db.select().from(orders).where(and(gte(orders.createdAt, start), lte(orders.createdAt, end))),
      db.select().from(payments).where(and(gte(payments.createdAt, start), lte(payments.createdAt, end))),
      db.select().from(products),
      db.select().from(users),
      db.select().from(categories),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.audience, 'ADMIN'))
        .orderBy(desc(notifications.createdAt))
        .limit(15),
    ]);

    const paidStatuses = ['PAID', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'];
    const totalRevenueKhr = allOrders
      .filter((o) => paidStatuses.includes(o.status))
      .reduce((acc, o) => acc + o.totalKhr, 0);

    const todayRevenueKhr = allOrders
      .filter((o) => paidStatuses.includes(o.status) && o.createdAt >= todayStart)
      .reduce((acc, o) => acc + o.totalKhr, 0);

    const monthlyRevenueKhr = allOrders
      .filter((o) => paidStatuses.includes(o.status) && o.createdAt >= monthStart)
      .reduce((acc, o) => acc + o.totalKhr, 0);

    const statusCounts: Record<string, number> = {};
    for (const o of allOrders) {
      statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
    }

    const paidPayments = allPayments.filter((p) => p.status === 'PAID');
    const failedPayments = allPayments.filter((p) => p.status === 'FAILED' || p.status === 'EXPIRED');
    const pendingPayments = allPayments.filter((p) => p.status === 'PENDING');
    const refundedPayments = allPayments.filter((p) => p.status === 'REFUNDED');

    // Daily revenue time series
    const dailyMap = new Map<string, { date: string; revenueKhr: number; orders: number }>();
    for (const o of allOrders) {
      const day = o.createdAt.toISOString().slice(0, 10);
      const entry = dailyMap.get(day) || { date: day, revenueKhr: 0, orders: 0 };
      entry.orders += 1;
      if (paidStatuses.includes(o.status)) entry.revenueKhr += o.totalKhr;
      dailyMap.set(day, entry);
    }
    const dailySeries = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    // Revenue by category from order items
    const catById = new Map(allCats.map((c) => [c.id, c]));
    const prodById = new Map(allProducts.map((p) => [p.id, p]));
    const paidOrderIds = allOrders.filter((o) => paidStatuses.includes(o.status)).map((o) => o.id);
    const paidItems =
      paidOrderIds.length > 0 ? await db.select().from(orderItems).where(inArray(orderItems.orderId, paidOrderIds)) : [];

    const catRevMap = new Map<string, number>();
    for (const it of paidItems) {
      const p = it.productId ? prodById.get(it.productId) : null;
      const cat = p ? catById.get(p.categoryId) : null;
      const catName = cat?.nameEn || 'Other Products';
      catRevMap.set(catName, (catRevMap.get(catName) || 0) + it.lineTotalKhr);
    }

    const topProducts = [...allProducts]
      .sort((a, b) => b.soldCount - a.soldCount)
      .slice(0, 6)
      .map((p) => ({
        id: p.id,
        sku: p.sku,
        nameEn: p.nameEn,
        nameKm: p.nameKm,
        priceKhr: p.priceKhr,
        soldCount: p.soldCount,
        stockQty: p.stockQty,
      }));

    res.json({
      kpis: {
        totalRevenueKhr,
        todayRevenueKhr,
        monthlyRevenueKhr,
        totalOrders: allOrders.length,
        pendingOrders: (statusCounts['PENDING'] || 0) + (statusCounts['AWAITING_PAYMENT'] || 0) + (statusCounts['PROCESSING'] || 0),
        completedOrders: statusCounts['DELIVERED'] || 0,
        cancelledOrders: statusCounts['CANCELLED'] || 0,
        totalCustomers: allUsers.length,
        newCustomers: allUsers.filter((u) => u.createdAt >= start).length,
        totalProducts: allProducts.length,
        lowStockProducts: allProducts.filter((p) => p.stockQty > 0 && p.stockQty <= p.lowStockThreshold).length,
        outOfStockProducts: allProducts.filter((p) => p.stockQty <= 0).length,
        successfulPayments: paidPayments.length,
        failedPayments: failedPayments.length,
        pendingPayments: pendingPayments.length,
        refundTotalKhr: refundedPayments.reduce((acc, p) => acc + p.amountKhr, 0),
      },
      charts: {
        dailySeries,
        ordersByStatus: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
        revenueByCategory: Array.from(catRevMap.entries()).map(([category, revenueKhr]) => ({ category, revenueKhr })),
      },
      topProducts,
      lowStockAlerts: allProducts
        .filter((p) => p.stockQty <= p.lowStockThreshold)
        .slice(0, 8)
        .map((p) => ({ id: p.id, sku: p.sku, nameEn: p.nameEn, stockQty: p.stockQty, threshold: p.lowStockThreshold })),
      notifications: adminNotifs,
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Failed to load dashboard overview' });
  }
});

// Product Management
adminRouter.get('/products', requirePermission('products:read'), async (_req: AuthRequest, res: Response) => {
  const [prods, cats, brs, imgs, vars] = await Promise.all([
    db.select().from(products).orderBy(desc(products.createdAt)),
    db.select().from(categories).orderBy(asc(categories.sortOrder)),
    db.select().from(brands),
    db.select().from(productImages),
    db.select().from(productVariants),
  ]);
  const catMap = new Map(cats.map((c) => [c.id, c]));
  const brMap = new Map(brs.map((b) => [b.id, b]));
  res.json({
    products: prods.map((p) => ({
      ...p,
      category: catMap.get(p.categoryId) || null,
      brand: p.brandId ? brMap.get(p.brandId) || null : null,
      images: imgs.filter((i) => i.productId === p.id),
      variants: vars.filter((v) => v.productId === p.id),
    })),
    categories: cats,
    brands: brs,
  });
});

adminRouter.post('/products', requirePermission('products:write'), async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const nameEn = String(body['nameEn'] || '').trim();
    const nameKm = String(body['nameKm'] || nameEn).trim();
    const sku = String(body['sku'] || `AM-${Date.now()}`).trim().toUpperCase();
    const slug = String(body['slug'] || `${nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`);
    const categoryId = Number(body['categoryId']);
    const priceKhr = Math.max(100, Math.round(Number(body['priceKhr'] || 0)));
    const stockQty = Math.max(0, Math.round(Number(body['stockQty'] || 0)));

    if (!nameEn || !categoryId) {
      res.status(400).json({ error: 'Product name and category are required' });
      return;
    }

    const [created] = await db
      .insert(products)
      .values({
        sku,
        slug,
        categoryId,
        brandId: body['brandId'] ? Number(body['brandId']) : null,
        nameKm,
        nameEn,
        descriptionKm: String(body['descriptionKm'] || ''),
        descriptionEn: String(body['descriptionEn'] || ''),
        priceKhr,
        compareAtKhr: body['compareAtKhr'] ? Number(body['compareAtKhr']) : null,
        discountPercent: Number(body['discountPercent'] || 0),
        stockQty,
        lowStockThreshold: Number(body['lowStockThreshold'] || 5),
        isFeatured: Boolean(body['isFeatured']),
        isTrending: Boolean(body['isTrending']),
        isFlashSale: Boolean(body['isFlashSale']),
        isActive: body['isActive'] !== false,
        approvalStatus: String(body['approvalStatus'] || 'APPROVED'),
        specsJson: (body['specsJson'] as Record<string, string>) || {},
      })
      .returning();

    if (body['imageUrl']) {
      await db.insert(productImages).values({
        productId: created.id,
        url: String(body['imageUrl']),
        altText: nameEn,
        sortOrder: 0,
        isPrimary: true,
      });
    }

    if (stockQty > 0) {
      await db.insert(inventoryMovements).values({
        productId: created.id,
        deltaQty: stockQty,
        reason: 'Initial product creation',
        referenceType: 'ADMIN_CREATE',
        referenceId: created.sku,
        actorUserId: req.dbUser!.id,
      });
    }

    await writeAuditLog({
      userId: req.dbUser!.id,
      username: req.dbUser!.email,
      role: req.dbUser!.roles[0],
      action: 'PRODUCT_CREATED',
      resourceType: 'PRODUCT',
      resourceId: created.id,
      newValue: { sku: created.sku, nameEn: created.nameEn, priceKhr: created.priceKhr, stockQty },
      req,
    });

    res.status(201).json({ product: created });
  } catch (err) {
    console.error('Create product error:', err);
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create product' });
  }
});

adminRouter.put('/products/:id', requirePermission('products:write'), async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    const [existing] = await db.select().from(products).where(eq(products.id, id));
    if (!existing) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const nextStock = body['stockQty'] !== undefined ? Math.max(0, Math.round(Number(body['stockQty']))) : existing.stockQty;
    const stockDelta = nextStock - existing.stockQty;

    const [updated] = await db
      .update(products)
      .set({
        nameKm: body['nameKm'] !== undefined ? String(body['nameKm']) : existing.nameKm,
        nameEn: body['nameEn'] !== undefined ? String(body['nameEn']) : existing.nameEn,
        descriptionKm: body['descriptionKm'] !== undefined ? String(body['descriptionKm']) : existing.descriptionKm,
        descriptionEn: body['descriptionEn'] !== undefined ? String(body['descriptionEn']) : existing.descriptionEn,
        categoryId: body['categoryId'] !== undefined ? Number(body['categoryId']) : existing.categoryId,
        priceKhr: body['priceKhr'] !== undefined ? Math.max(100, Math.round(Number(body['priceKhr']))) : existing.priceKhr,
        compareAtKhr: body['compareAtKhr'] !== undefined ? (body['compareAtKhr'] ? Number(body['compareAtKhr']) : null) : existing.compareAtKhr,
        discountPercent: body['discountPercent'] !== undefined ? Number(body['discountPercent']) : existing.discountPercent,
        stockQty: nextStock,
        isFeatured: body['isFeatured'] !== undefined ? Boolean(body['isFeatured']) : existing.isFeatured,
        isTrending: body['isTrending'] !== undefined ? Boolean(body['isTrending']) : existing.isTrending,
        isFlashSale: body['isFlashSale'] !== undefined ? Boolean(body['isFlashSale']) : existing.isFlashSale,
        isActive: body['isActive'] !== undefined ? Boolean(body['isActive']) : existing.isActive,
        approvalStatus: body['approvalStatus'] !== undefined ? String(body['approvalStatus']) : existing.approvalStatus,
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();

    if (stockDelta !== 0) {
      await db.insert(inventoryMovements).values({
        productId: id,
        deltaQty: stockDelta,
        reason: String(body['stockReason'] || 'Admin stock update'),
        referenceType: 'ADMIN_UPDATE',
        referenceId: existing.sku,
        actorUserId: req.dbUser!.id,
      });
    }

    await writeAuditLog({
      userId: req.dbUser!.id,
      username: req.dbUser!.email,
      role: req.dbUser!.roles[0],
      action: 'PRODUCT_UPDATED',
      resourceType: 'PRODUCT',
      resourceId: id,
      previousValue: { priceKhr: existing.priceKhr, stockQty: existing.stockQty, isActive: existing.isActive },
      newValue: { priceKhr: updated.priceKhr, stockQty: updated.stockQty, isActive: updated.isActive },
      req,
    });

    res.json({ product: updated });
  } catch (err) {
    console.error('Update product error:', err);
    res.status(400).json({ error: 'Failed to update product' });
  }
});

adminRouter.delete('/products/:id', requirePermission('products:write'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  const [existing] = await db.select().from(products).where(eq(products.id, id));
  if (!existing) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }
  await db.update(products).set({ isActive: false, updatedAt: new Date() }).where(eq(products.id, id));
  await writeAuditLog({
    userId: req.dbUser!.id,
    username: req.dbUser!.email,
    role: req.dbUser!.roles[0],
    action: 'PRODUCT_DEACTIVATED',
    resourceType: 'PRODUCT',
    resourceId: id,
    previousValue: { isActive: existing.isActive },
    newValue: { isActive: false },
    req,
  });
  res.json({ deactivated: true });
});

// Category Management
adminRouter.get('/categories', requirePermission('products:read'), async (_req: AuthRequest, res: Response) => {
  const list = await db.select().from(categories).orderBy(asc(categories.sortOrder));
  res.json({ categories: list });
});

adminRouter.post('/categories', requirePermission('categories:write'), async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const nameEn = String(body['nameEn'] || '').trim();
    const nameKm = String(body['nameKm'] || nameEn).trim();
    if (!nameEn) {
      res.status(400).json({ error: 'Category English name is required' });
      return;
    }
    const slug = String(body['slug'] || nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    const [created] = await db
      .insert(categories)
      .values({
        slug,
        nameKm,
        nameEn,
        descriptionKm: String(body['descriptionKm'] || ''),
        descriptionEn: String(body['descriptionEn'] || ''),
        parentId: body['parentId'] ? Number(body['parentId']) : null,
        imageUrl: String(body['imageUrl'] || ''),
        sortOrder: Number(body['sortOrder'] || 99),
        isActive: body['isActive'] !== false,
      })
      .returning();

    await writeAuditLog({
      userId: req.dbUser!.id,
      username: req.dbUser!.email,
      role: req.dbUser!.roles[0],
      action: 'CATEGORY_CREATED',
      resourceType: 'CATEGORY',
      resourceId: created.id,
      newValue: { slug: created.slug, nameEn: created.nameEn },
      req,
    });
    res.status(201).json({ category: created });
  } catch (err) {
    console.error('Create category error:', err);
    res.status(400).json({ error: 'Failed to create category' });
  }
});

adminRouter.put('/categories/:id', requirePermission('categories:write'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  const [existing] = await db.select().from(categories).where(eq(categories.id, id));
  if (!existing) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }
  const body = req.body as Record<string, unknown>;
  const [updated] = await db
    .update(categories)
    .set({
      nameKm: body['nameKm'] !== undefined ? String(body['nameKm']) : existing.nameKm,
      nameEn: body['nameEn'] !== undefined ? String(body['nameEn']) : existing.nameEn,
      sortOrder: body['sortOrder'] !== undefined ? Number(body['sortOrder']) : existing.sortOrder,
      isActive: body['isActive'] !== undefined ? Boolean(body['isActive']) : existing.isActive,
    })
    .where(eq(categories.id, id))
    .returning();
  res.json({ category: updated });
});

// Order Management
adminRouter.get('/orders', requirePermission('orders:read'), async (req: AuthRequest, res: Response) => {
  const statusFilter = String(req.query['status'] || '').trim();
  const list = statusFilter
    ? await db.select().from(orders).where(eq(orders.status, statusFilter)).orderBy(desc(orders.createdAt))
    : await db.select().from(orders).orderBy(desc(orders.createdAt));

  const orderIds = list.map((o) => o.id);
  const [items, history, payRows] =
    orderIds.length > 0
      ? await Promise.all([
          db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)),
          db.select().from(orderStatusHistory).where(inArray(orderStatusHistory.orderId, orderIds)).orderBy(desc(orderStatusHistory.createdAt)),
          db.select().from(payments).where(inArray(payments.orderId, orderIds)),
        ])
      : [[], [], []];

  res.json({
    orders: list.map((o) => ({
      ...o,
      items: items.filter((i) => i.orderId === o.id),
      history: history.filter((h) => h.orderId === o.id),
      payment: payRows.find((p) => p.orderId === o.id) || null,
    })),
  });
});

adminRouter.put('/orders/:id/status', requirePermission('orders:manage'), async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    const newStatus = String(req.body?.status || '').trim().toUpperCase();
    const reason = String(req.body?.reason || '').trim();

    const allowedStatuses = [
      'PENDING',
      'AWAITING_PAYMENT',
      'PAID',
      'CONFIRMED',
      'PROCESSING',
      'PACKED',
      'SHIPPED',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'CANCELLED',
      'REFUNDED',
      'PAYMENT_FAILED',
    ];

    if (!allowedStatuses.includes(newStatus)) {
      res.status(400).json({ error: 'Invalid order status' });
      return;
    }
    if (!reason || reason.length < 3) {
      res.status(400).json({ error: 'An explicit reason is required for every order status change' });
      return;
    }

    const [existing] = await db.select().from(orders).where(eq(orders.id, id));
    if (!existing) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    // Never allow marking unpaid order as PAID without verified payment
    if (newStatus === 'PAID') {
      const [paidPay] = await db.select().from(payments).where(and(eq(payments.orderId, id), eq(payments.status, 'PAID')));
      if (!paidPay) {
        res.status(400).json({ error: 'Cannot set order to PAID without a verified Bakong KHQR payment' });
        return;
      }
    }

    const [updated] = await db
      .update(orders)
      .set({ status: newStatus, updatedAt: new Date() })
      .where(eq(orders.id, id))
      .returning();

    await db.insert(orderStatusHistory).values({
      orderId: id,
      previousStatus: existing.status,
      newStatus,
      changedByUserId: req.dbUser!.id,
      changedByName: `${req.dbUser!.fullName} (${req.dbUser!.roles[0]})`,
      reason,
    });

    await writeAuditLog({
      userId: req.dbUser!.id,
      username: req.dbUser!.email,
      role: req.dbUser!.roles[0],
      action: 'ORDER_STATUS_UPDATED',
      resourceType: 'ORDER',
      resourceId: existing.orderNumber,
      previousValue: { status: existing.status },
      newValue: { status: newStatus },
      reason,
      req,
    });

    await createNotification({
      userId: existing.userId,
      audience: 'CUSTOMER',
      type: 'ORDER_STATUS',
      titleKm: `ការបញ្ជាទិញ ${existing.orderNumber}៖ ${newStatus}`,
      titleEn: `Order ${existing.orderNumber}: ${newStatus}`,
      bodyKm: reason,
      bodyEn: reason,
      linkUrl: `/orders/${existing.orderNumber}`,
    });

    res.json({ order: updated });
  } catch (err) {
    console.error('Order status update error:', err);
    res.status(500).json({ error: 'Failed to update order status' });
  }
});

// Payment Management & Audited Reconciliation
adminRouter.get('/payments', requirePermission('payments:read'), async (_req: AuthRequest, res: Response) => {
  const [payRows, orderRows, txRows, recRows] = await Promise.all([
    db.select().from(payments).orderBy(desc(payments.createdAt)),
    db.select().from(orders),
    db.select().from(paymentTransactions).orderBy(desc(paymentTransactions.createdAt)),
    db.select().from(paymentReconciliations).orderBy(desc(paymentReconciliations.createdAt)),
  ]);
  const orderMap = new Map(orderRows.map((o) => [o.id, o]));
  res.json({
    payments: payRows.map((p) => ({
      ...p,
      orderNumber: orderMap.get(p.orderId)?.orderNumber || '',
      customerName: orderMap.get(p.orderId)?.customerName || '',
      transactions: txRows.filter((t) => t.paymentId === p.id),
      reconciliations: recRows.filter((r) => r.paymentId === p.id),
    })),
  });
});

adminRouter.post('/payments/:id/verify', requirePermission('payments:read'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  const [payment] = await db.select().from(payments).where(eq(payments.id, id));
  if (!payment) {
    res.status(404).json({ error: 'Payment not found' });
    return;
  }
  const result = await verifyBakongTransactionByMd5({
    md5: payment.khqrMd5,
    expectedAmountKhr: payment.amountKhr,
    expectedAccountId: payment.merchantAccount,
  });
  await db.insert(paymentTransactions).values({
    paymentId: payment.id,
    eventType: result.verified ? 'PAID_CONFIRMED' : 'ADMIN_VERIFY_CHECK',
    providerResponseJson: result.rawResponse,
    httpStatus: result.httpStatus,
  });
  res.json(result);
});

adminRouter.post('/payments/:id/reconcile', requirePermission('payments:reconcile'), async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    const externalRef = String(req.body?.externalRef || '').trim();
    const notes = String(req.body?.notes || '').trim();
    const targetStatus = String(req.body?.status || '').trim().toUpperCase();

    if (!externalRef || externalRef.length < 4) {
      res.status(400).json({ error: 'Verified Bakong settlement reference ID is required for reconciliation' });
      return;
    }
    if (!notes || notes.length < 8) {
      res.status(400).json({ error: 'Detailed reconciliation audit note (min 8 chars) is required' });
      return;
    }
    if (!['PAID', 'REFUNDED', 'FAILED'].includes(targetStatus)) {
      res.status(400).json({ error: 'Reconciliation target status must be PAID, REFUNDED, or FAILED' });
      return;
    }

    const [payment] = await db.select().from(payments).where(eq(payments.id, id));
    if (!payment) {
      res.status(404).json({ error: 'Payment not found' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [rec] = await tx
        .update(payments)
        .set({
          status: targetStatus,
          bakongTxHash: externalRef,
          verificationNote: `Finance Reconciliation: ${notes}`,
          verifiedAt: targetStatus === 'PAID' ? new Date() : payment.verifiedAt,
          updatedAt: new Date(),
        })
        .where(eq(payments.id, id))
        .returning();

      await tx.insert(paymentReconciliations).values({
        paymentId: id,
        reconciledByUserId: req.dbUser!.id,
        externalRef,
        status: targetStatus,
        notes,
      });

      await tx.insert(paymentTransactions).values({
        paymentId: id,
        eventType: 'RECONCILED',
        providerResponseJson: { externalRef, notes, actor: req.dbUser!.email },
        httpStatus: 200,
      });

      const [ord] = await tx.select().from(orders).where(eq(orders.id, payment.orderId));
      if (ord) {
        const nextOrderStatus = targetStatus === 'PAID' ? 'PAID' : targetStatus === 'REFUNDED' ? 'REFUNDED' : 'PAYMENT_FAILED';
        await tx.update(orders).set({ status: nextOrderStatus, updatedAt: new Date() }).where(eq(orders.id, ord.id));
        await tx.insert(orderStatusHistory).values({
          orderId: ord.id,
          previousStatus: ord.status,
          newStatus: nextOrderStatus,
          changedByUserId: req.dbUser!.id,
          changedByName: `${req.dbUser!.fullName} (Finance Reconciliation)`,
          reason: `Reconciled ref ${externalRef}: ${notes}`,
        });

        if (targetStatus === 'PAID' && payment.status !== 'PAID') {
          const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
          for (const item of items) {
            if (!item.productId) continue;
            await tx
              .update(products)
              .set({
                stockQty: sql`GREATEST(0, ${products.stockQty} - ${item.quantity})`,
                soldCount: sql`${products.soldCount} + ${item.quantity}`,
              })
              .where(eq(products.id, item.productId));
          }
        }
      }

      return rec;
    });

    await writeAuditLog({
      userId: req.dbUser!.id,
      username: req.dbUser!.email,
      role: req.dbUser!.roles[0],
      action: 'PAYMENT_RECONCILED',
      resourceType: 'PAYMENT',
      resourceId: payment.paymentRef,
      previousValue: { status: payment.status },
      newValue: { status: targetStatus, externalRef },
      reason: notes,
      req,
    });

    res.json({ payment: updated });
  } catch (err) {
    console.error('Reconciliation error:', err);
    res.status(500).json({ error: 'Failed to reconcile payment' });
  }
});

// Customers & RBAC Users
adminRouter.get('/customers', requirePermission('customers:read'), async (_req: AuthRequest, res: Response) => {
  const [allUsers, allOrders, allRoles, assigned] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select().from(orders),
    db.select().from(roles),
    db.select().from(userRoles),
  ]);
  const roleMap = new Map(allRoles.map((r) => [r.id, r.code]));
  const paidStatuses = ['PAID', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  res.json({
    customers: allUsers.map((u) => {
      const uOrders = allOrders.filter((o) => o.userId === u.id);
      const totalSpentKhr = uOrders.filter((o) => paidStatuses.includes(o.status)).reduce((s, o) => s + o.totalKhr, 0);
      return {
        ...u,
        roles: assigned.filter((ur) => ur.userId === u.id).map((ur) => roleMap.get(ur.roleId)).filter(Boolean),
        orderCount: uOrders.length,
        totalSpentKhr,
      };
    }),
  });
});

adminRouter.patch('/customers/:id/status', requirePermission('customers:manage'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  const status = req.body?.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
  const [existing] = await db.select().from(users).where(eq(users.id, id));
  if (!existing) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const targetRoles = await db
    .select({ code: roles.code })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, id));
  if (status === 'SUSPENDED' && (id === req.dbUser!.id || targetRoles.some((r) => r.code === 'SUPER_ADMIN'))) {
    res.status(400).json({ error: 'Cannot suspend a Super Admin or your own active account' });
    return;
  }
  const [updated] = await db.update(users).set({ status, updatedAt: new Date() }).where(eq(users.id, id)).returning();
  await writeAuditLog({
    userId: req.dbUser!.id,
    username: req.dbUser!.email,
    role: req.dbUser!.roles[0],
    action: 'USER_STATUS_CHANGED',
    resourceType: 'USER',
    resourceId: existing.email,
    previousValue: { status: existing.status },
    newValue: { status },
    req,
  });
  res.json({ customer: updated });
});

adminRouter.get('/users', requirePermission('users:manage', 'audit:read'), async (_req: AuthRequest, res: Response) => {
  const [allUsers, allRoles, assigned] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select().from(roles),
    db.select().from(userRoles),
  ]);
  const roleMap = new Map(allRoles.map((r) => [r.id, r]));
  res.json({
    users: allUsers.map((u) => ({
      ...u,
      roles: assigned
        .filter((ur) => ur.userId === u.id)
        .map((ur) => roleMap.get(ur.roleId)?.code)
        .filter(Boolean),
    })),
    roles: allRoles,
  });
});

adminRouter.put('/users/:id/roles', requirePermission('users:manage'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  const roleCodes = Array.isArray(req.body?.roles) ? (req.body.roles as string[]) : [];
  const [targetUser] = await db.select().from(users).where(eq(users.id, id));
  if (!targetUser) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const allRoles = await db.select().from(roles);
  const roleByCode = new Map(allRoles.map((r) => [r.code, r.id]));

  await db.delete(userRoles).where(eq(userRoles.userId, id));
  for (const code of roleCodes) {
    const rId = roleByCode.get(code);
    if (rId) {
      await db.insert(userRoles).values({ userId: id, roleId: rId, assignedBy: req.dbUser!.email });
    }
  }

  await writeAuditLog({
    userId: req.dbUser!.id,
    username: req.dbUser!.email,
    role: req.dbUser!.roles[0],
    action: 'USER_ROLES_UPDATED',
    resourceType: 'USER',
    resourceId: targetUser.email,
    newValue: { roles: roleCodes },
    req,
  });

  res.json({ updated: true, roles: roleCodes });
});

// Reports & Financial Statements
adminRouter.get('/reports', requirePermission('reports:read'), async (req: AuthRequest, res: Response) => {
  const range = String(req.query['range'] || '30d');
  const { start, end } = resolveDateRange(
    range,
    req.query['from'] ? String(req.query['from']) : undefined,
    req.query['to'] ? String(req.query['to']) : undefined,
  );

  const [allOrders, allPayments, allProducts] = await Promise.all([
    db.select().from(orders).where(and(gte(orders.createdAt, start), lte(orders.createdAt, end))),
    db.select().from(payments).where(and(gte(payments.createdAt, start), lte(payments.createdAt, end))),
    db.select().from(products),
  ]);

  const paidStatuses = ['PAID', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  const validOrders = allOrders.filter((o) => o.status !== 'CANCELLED');

  const grossOrderValueKhr = validOrders.reduce((s, o) => s + o.subtotalKhr, 0);
  const totalDiscountsKhr = validOrders.reduce((s, o) => s + o.discountKhr, 0);
  const totalDeliveryFeesKhr = validOrders.reduce((s, o) => s + o.deliveryFeeKhr, 0);
  const netOrderValueKhr = validOrders.reduce((s, o) => s + o.totalKhr, 0);
  const recognizedRevenueKhr = allOrders.filter((o) => paidStatuses.includes(o.status)).reduce((s, o) => s + o.totalKhr, 0);

  const actualReceivedPaymentsKhr = allPayments.filter((p) => p.status === 'PAID').reduce((s, p) => s + p.amountKhr, 0);
  const pendingPaymentsKhr = allPayments.filter((p) => p.status === 'PENDING').reduce((s, p) => s + p.amountKhr, 0);
  const failedPaymentsKhr = allPayments.filter((p) => p.status === 'FAILED' || p.status === 'EXPIRED').reduce((s, p) => s + p.amountKhr, 0);
  const refundedAmountKhr = allPayments.filter((p) => p.status === 'REFUNDED').reduce((s, p) => s + p.amountKhr, 0);

  const inventoryValuationKhr = allProducts.reduce((s, p) => s + p.priceKhr * p.stockQty, 0);
  const totalUnitsInStock = allProducts.reduce((s, p) => s + p.stockQty, 0);

  res.json({
    period: { start, end },
    financial: {
      grossOrderValueKhr,
      totalDiscountsKhr,
      totalDeliveryFeesKhr,
      netOrderValueKhr,
      recognizedRevenueKhr,
      actualReceivedPaymentsKhr,
      pendingPaymentsKhr,
      failedPaymentsKhr,
      refundedAmountKhr,
    },
    inventory: {
      totalSkus: allProducts.length,
      totalUnitsInStock,
      inventoryValuationKhr,
      lowStockCount: allProducts.filter((p) => p.stockQty > 0 && p.stockQty <= p.lowStockThreshold).length,
      outOfStockCount: allProducts.filter((p) => p.stockQty <= 0).length,
    },
  });
});

// Audit Logs (Append-only read)
adminRouter.get('/audit-logs', requirePermission('audit:read'), async (req: AuthRequest, res: Response) => {
  const limit = Math.min(200, Number(req.query['limit'] || 100));
  const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limit);
  res.json({ logs });
});

// Support Management
adminRouter.get('/support', requirePermission('support:manage'), async (_req: AuthRequest, res: Response) => {
  const [tickets, msgs, allUsers] = await Promise.all([
    db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)),
    db.select().from(supportMessages).orderBy(asc(supportMessages.createdAt)),
    db.select().from(users),
  ]);
  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  res.json({
    tickets: tickets.map((t) => ({
      ...t,
      customer: userMap.get(t.userId) || null,
      messages: msgs.filter((m) => m.ticketId === t.id),
    })),
  });
});

adminRouter.post('/support/:id/messages', requirePermission('support:manage'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  const message = String(req.body?.message || '').trim();
  const isInternalNote = Boolean(req.body?.isInternalNote);
  if (!message) {
    res.status(400).json({ error: 'Message required' });
    return;
  }
  const [created] = await db
    .insert(supportMessages)
    .values({
      ticketId: id,
      senderUserId: req.dbUser!.id,
      isInternalNote,
      message,
    })
    .returning();
  await db.update(supportTickets).set({ status: 'IN_PROGRESS', updatedAt: new Date() }).where(eq(supportTickets.id, id));
  res.status(201).json({ message: created });
});

adminRouter.patch('/support/:id', requirePermission('support:manage'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  const status = String(req.body?.status || 'IN_PROGRESS');
  const priority = String(req.body?.priority || 'MEDIUM');
  const [updated] = await db
    .update(supportTickets)
    .set({ status, priority, updatedAt: new Date() })
    .where(eq(supportTickets.id, id))
    .returning();
  res.json({ ticket: updated });
});

// System Settings
adminRouter.get('/settings', requirePermission('settings:manage', 'dashboard:read'), async (_req: AuthRequest, res: Response) => {
  const rows = await db.select().from(systemSettings);
  const map: Record<string, unknown> = {};
  for (const r of rows) map[r.key] = r.valueJson;
  res.json({ settings: map });
});

adminRouter.put('/settings/:key', requirePermission('settings:manage'), async (req: AuthRequest, res: Response) => {
  const key = String(req.params['key'] || '').trim();
  const allowedKeys = ['store_info', 'delivery_settings', 'bakong_merchant'];
  if (!allowedKeys.includes(key)) {
    res.status(400).json({ error: 'Invalid settings key' });
    return;
  }
  const valueJson = (req.body?.value || {}) as Record<string, unknown>;
  const [existing] = await db.select().from(systemSettings).where(eq(systemSettings.key, key));
  const [updated] = await db
    .insert(systemSettings)
    .values({ key, valueJson, updatedBy: req.dbUser!.email, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: systemSettings.key,
      set: { valueJson, updatedBy: req.dbUser!.email, updatedAt: new Date() },
    })
    .returning();

  await writeAuditLog({
    userId: req.dbUser!.id,
    username: req.dbUser!.email,
    role: req.dbUser!.roles[0],
    action: 'SYSTEM_SETTINGS_UPDATED',
    resourceType: 'SYSTEM_SETTINGS',
    resourceId: key,
    previousValue: existing?.valueJson || null,
    newValue: valueJson,
    req,
  });

  res.json({ setting: updated });
});
