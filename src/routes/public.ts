import { randomUUID } from 'crypto';
import { Router, type Request, type Response } from 'express';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  brands,
  cartItems,
  carts,
  categories,
  coupons,
  inventoryMovements,
  orderItems,
  orders,
  orderStatusHistory,
  payments,
  paymentTransactions,
  productImages,
  products,
  productVariants,
  reviews,
  systemSettings,
  users,
} from '../db/schema.ts';
import { ensureSeeded } from '../db/seed.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { createNotification, writeAuditLog } from '../services/audit.ts';
import {
  decodeAndVerifyKhqr,
  generateOrderKhqr,
  renderQrDataUrl,
  verifyBakongTransactionByMd5,
} from '../services/bakong.ts';

export const publicRouter = Router();

// Ensure seed data exists lazily on first public request
publicRouter.use(async (_req, _res, next) => {
  try {
    await ensureSeeded();
    next();
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/settings/public', async (_req: Request, res: Response) => {
  try {
    const rows = await db.select().from(systemSettings);
    const map: Record<string, unknown> = {};
    for (const r of rows) {
      map[r.key] = r.valueJson;
    }
    res.json({
      store: map['store_info'] || {},
      delivery: map['delivery_settings'] || {},
      bakong: {
        merchantName: (map['bakong_merchant'] as Record<string, unknown> | undefined)?.['merchantName'] || 'AngkorMart Cambodia',
        acquiringBank: (map['bakong_merchant'] as Record<string, unknown> | undefined)?.['acquiringBank'] || 'ACLEDA Bank Plc.',
        qrExpiryMinutes: (map['bakong_merchant'] as Record<string, unknown> | undefined)?.['qrExpiryMinutes'] || 15,
      },
    });
  } catch (err) {
    console.error('Error loading public settings:', err);
    res.status(500).json({ error: 'Failed to load store configuration' });
  }
});

publicRouter.get('/categories', async (_req: Request, res: Response) => {
  try {
    const list = await db
      .select()
      .from(categories)
      .where(eq(categories.isActive, true))
      .orderBy(asc(categories.sortOrder));
    res.json({ categories: list });
  } catch (err) {
    console.error('Error loading categories:', err);
    res.status(500).json({ error: 'Failed to load categories' });
  }
});

publicRouter.get('/brands', async (_req: Request, res: Response) => {
  try {
    const list = await db.select().from(brands).where(eq(brands.isActive, true)).orderBy(asc(brands.name));
    res.json({ brands: list });
  } catch (err) {
    console.error('Error loading brands:', err);
    res.status(500).json({ error: 'Failed to load brands' });
  }
});

publicRouter.get('/products', async (req: Request, res: Response) => {
  try {
    const q = String(req.query['q'] || '').trim();
    const categorySlug = String(req.query['category'] || '').trim();
    const brandSlug = String(req.query['brand'] || '').trim();
    const sort = String(req.query['sort'] || 'popular').trim();
    const minPrice = Number(req.query['minPrice'] || 0);
    const maxPrice = Number(req.query['maxPrice'] || 0);
    const inStockOnly = req.query['inStock'] === 'true';
    const featured = req.query['featured'] === 'true';
    const flashSale = req.query['flashSale'] === 'true';
    const limit = Math.min(60, Math.max(1, Number(req.query['limit'] || 24)));
    const page = Math.max(1, Number(req.query['page'] || 1));

    const conditions = [eq(products.isActive, true), eq(products.approvalStatus, 'APPROVED')];

    if (q) {
      const pattern = `%${q}%`;
      conditions.push(or(ilike(products.nameEn, pattern), ilike(products.nameKm, pattern), ilike(products.sku, pattern))!);
    }
    if (categorySlug) {
      const [cat] = await db.select().from(categories).where(eq(categories.slug, categorySlug));
      if (cat) conditions.push(eq(products.categoryId, cat.id));
    }
    if (brandSlug) {
      const [br] = await db.select().from(brands).where(eq(brands.slug, brandSlug));
      if (br) conditions.push(eq(products.brandId, br.id));
    }
    if (minPrice > 0) conditions.push(sql`${products.priceKhr} >= ${minPrice}`);
    if (maxPrice > 0) conditions.push(sql`${products.priceKhr} <= ${maxPrice}`);
    if (inStockOnly) conditions.push(sql`${products.stockQty} > 0`);
    if (featured) conditions.push(eq(products.isFeatured, true));
    if (flashSale) conditions.push(eq(products.isFlashSale, true));

    const orderByClause =
      sort === 'price_asc'
        ? asc(products.priceKhr)
        : sort === 'price_desc'
          ? desc(products.priceKhr)
          : sort === 'newest'
            ? desc(products.createdAt)
            : sort === 'rating'
              ? desc(products.ratingAvg)
              : desc(products.soldCount);

    const rows = await db
      .select()
      .from(products)
      .where(and(...conditions))
      .orderBy(orderByClause)
      .limit(limit)
      .offset((page - 1) * limit);

    const [{ total }] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(products)
      .where(and(...conditions));

    if (rows.length === 0) {
      res.json({ products: [], total: 0, page, limit });
      return;
    }

    const ids = rows.map((p) => p.id);
    const [images, variants, allCats, allBrands] = await Promise.all([
      db.select().from(productImages).where(inArray(productImages.productId, ids)).orderBy(asc(productImages.sortOrder)),
      db.select().from(productVariants).where(inArray(productVariants.productId, ids)),
      db.select().from(categories),
      db.select().from(brands),
    ]);

    const catById = new Map(allCats.map((c) => [c.id, c]));
    const brandById = new Map(allBrands.map((b) => [b.id, b]));

    const enriched = rows.map((p) => ({
      ...p,
      category: catById.get(p.categoryId) || null,
      brand: p.brandId ? brandById.get(p.brandId) || null : null,
      images: images.filter((img) => img.productId === p.id),
      variants: variants.filter((v) => v.productId === p.id),
    }));

    res.json({ products: enriched, total, page, limit });
  } catch (err) {
    console.error('Error listing products:', err);
    res.status(500).json({ error: 'Failed to load products' });
  }
});

publicRouter.get('/products/:slugOrId', async (req: Request, res: Response) => {
  try {
    const param = String(req.params['slugOrId']);
    const isNumeric = /^\d+$/.test(param);
    const [product] = await db
      .select()
      .from(products)
      .where(isNumeric ? eq(products.id, Number(param)) : eq(products.slug, param));

    if (!product || !product.isActive) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }

    const [images, variants, [category], brandRows, reviewRows] = await Promise.all([
      db.select().from(productImages).where(eq(productImages.productId, product.id)).orderBy(asc(productImages.sortOrder)),
      db.select().from(productVariants).where(eq(productVariants.productId, product.id)),
      db.select().from(categories).where(eq(categories.id, product.categoryId)),
      product.brandId ? db.select().from(brands).where(eq(brands.id, product.brandId)) : Promise.resolve([]),
      db
        .select({
          id: reviews.id,
          rating: reviews.rating,
          title: reviews.title,
          comment: reviews.comment,
          isVerifiedPurchase: reviews.isVerifiedPurchase,
          createdAt: reviews.createdAt,
          authorName: users.fullName,
        })
        .from(reviews)
        .innerJoin(users, eq(reviews.userId, users.id))
        .where(eq(reviews.productId, product.id))
        .orderBy(desc(reviews.createdAt)),
    ]);

    res.json({
      product: {
        ...product,
        category: category || null,
        brand: brandRows[0] || null,
        images,
        variants,
        reviews: reviewRows,
      },
    });
  } catch (err) {
    console.error('Error loading product detail:', err);
    res.status(500).json({ error: 'Failed to load product' });
  }
});

publicRouter.post('/products/:id/reviews', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const productId = Number(req.params['id']);
    const rating = Math.min(5, Math.max(1, Number(req.body?.rating || 5)));
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const comment = String(req.body?.comment || '').trim().slice(0, 1200);
    if (!comment) {
      res.status(400).json({ error: 'Review comment is required' });
      return;
    }

    // Check if user purchased this item
    const paidOrders = await db
      .select({ id: orders.id })
      .from(orders)
      .innerJoin(orderItems, eq(orders.id, orderItems.orderId))
      .where(and(eq(orders.userId, req.dbUser!.id), eq(orderItems.productId, productId), eq(orders.status, 'PAID')));

    const [created] = await db
      .insert(reviews)
      .values({
        productId,
        userId: req.dbUser!.id,
        rating,
        title,
        comment,
        isVerifiedPurchase: paidOrders.length > 0,
      })
      .returning();

    const [{ avg, cnt }] = await db
      .select({
        avg: sql<string>`ROUND(AVG(${reviews.rating}), 1)::text`,
        cnt: sql<number>`COUNT(*)::int`,
      })
      .from(reviews)
      .where(eq(reviews.productId, productId));

    await db
      .update(products)
      .set({ ratingAvg: avg || '5.0', reviewCount: cnt || 1 })
      .where(eq(products.id, productId));

    res.status(201).json({ review: created });
  } catch (err) {
    console.error('Error creating review:', err);
    res.status(500).json({ error: 'Failed to submit review' });
  }
});

publicRouter.post('/coupons/validate', async (req: Request, res: Response) => {
  try {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const subtotalKhr = Number(req.body?.subtotalKhr || 0);
    if (!code) {
      res.status(400).json({ error: 'Coupon code is required' });
      return;
    }
    const [coupon] = await db.select().from(coupons).where(and(eq(coupons.code, code), eq(coupons.isActive, true)));
    if (!coupon) {
      res.status(404).json({ error: 'Invalid or expired coupon code' });
      return;
    }
    if (coupon.expiresAt && coupon.expiresAt < new Date()) {
      res.status(400).json({ error: 'Coupon has expired' });
      return;
    }
    if (coupon.usedCount >= coupon.maxUses) {
      res.status(400).json({ error: 'Coupon usage limit reached' });
      return;
    }
    if (subtotalKhr < coupon.minOrderKhr) {
      res.status(400).json({ error: `Minimum order of ${coupon.minOrderKhr.toLocaleString()} KHR required` });
      return;
    }
    const discountKhr =
      coupon.discountType === 'PERCENT'
        ? Math.round((subtotalKhr * coupon.discountValue) / 100)
        : Math.min(subtotalKhr, coupon.discountValue);

    res.json({ valid: true, coupon: { code: coupon.code, discountType: coupon.discountType, discountValue: coupon.discountValue, discountKhr } });
  } catch (err) {
    console.error('Error validating coupon:', err);
    res.status(500).json({ error: 'Failed to validate coupon' });
  }
});

// Cart helper
async function resolveOrCreateCart(req: AuthRequest) {
  const guestToken = String(req.headers['x-guest-token'] || '').trim();
  if (req.dbUser) {
    let [cart] = await db.select().from(carts).where(eq(carts.userId, req.dbUser.id));
    if (!cart) {
      [cart] = await db.insert(carts).values({ userId: req.dbUser.id }).returning();
    }
    // Merge guest cart items if guest token passed
    if (guestToken) {
      const [guestCart] = await db.select().from(carts).where(eq(carts.guestToken, guestToken));
      if (guestCart && guestCart.id !== cart.id) {
        const gItems = await db.select().from(cartItems).where(eq(cartItems.cartId, guestCart.id));
        for (const gi of gItems) {
          const existing = await db
            .select()
            .from(cartItems)
            .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.productId, gi.productId)));
          if (existing.length === 0) {
            await db.insert(cartItems).values({
              cartId: cart.id,
              productId: gi.productId,
              variantId: gi.variantId,
              quantity: gi.quantity,
              selected: gi.selected,
            });
          }
        }
        await db.delete(carts).where(eq(carts.id, guestCart.id));
      }
    }
    return cart;
  }

  if (!guestToken) {
    return null;
  }
  let [cart] = await db.select().from(carts).where(eq(carts.guestToken, guestToken));
  if (!cart) {
    [cart] = await db.insert(carts).values({ guestToken }).returning();
  }
  return cart;
}

async function loadCartPayload(cartId: number) {
  const items = await db.select().from(cartItems).where(eq(cartItems.cartId, cartId)).orderBy(asc(cartItems.id));
  if (items.length === 0) return { items: [], subtotalKhr: 0 };

  const productIds = Array.from(new Set(items.map((i) => i.productId)));
  const [prods, imgs, vars] = await Promise.all([
    db.select().from(products).where(inArray(products.id, productIds)),
    db.select().from(productImages).where(inArray(productImages.productId, productIds)),
    db.select().from(productVariants).where(inArray(productVariants.productId, productIds)),
  ]);
  const prodMap = new Map(prods.map((p) => [p.id, p]));
  const varMap = new Map(vars.map((v) => [v.id, v]));

  const detailed = items
    .map((item) => {
      const prod = prodMap.get(item.productId);
      if (!prod) return null;
      const variant = item.variantId ? varMap.get(item.variantId) || null : null;
      const unitPriceKhr = prod.priceKhr + (variant?.priceDeltaKhr || 0);
      const image = imgs.find((im) => im.productId === prod.id && im.isPrimary)?.url || imgs.find((im) => im.productId === prod.id)?.url || '';
      return {
        id: item.id,
        productId: prod.id,
        slug: prod.slug,
        sku: variant?.sku || prod.sku,
        nameKm: prod.nameKm,
        nameEn: prod.nameEn,
        variantId: variant?.id || null,
        variantLabelEn: variant?.labelEn || '',
        variantLabelKm: variant?.labelKm || '',
        unitPriceKhr,
        quantity: item.quantity,
        selected: item.selected,
        stockQty: variant ? variant.stockQty : prod.stockQty,
        imageUrl: image,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotalKhr = detailed.reduce((sum, it) => (it.selected ? sum + it.unitPriceKhr * it.quantity : sum), 0);
  return { items: detailed, subtotalKhr };
}

publicRouter.get('/cart', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const cart = await resolveOrCreateCart(req);
    if (!cart) {
      res.json({ items: [], subtotalKhr: 0 });
      return;
    }
    const payload = await loadCartPayload(cart.id);
    res.json(payload);
  } catch (err) {
    console.error('Error loading cart:', err);
    res.status(500).json({ error: 'Failed to load cart' });
  }
});

publicRouter.post('/cart/items', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const cart = await resolveOrCreateCart(req);
    if (!cart) {
      res.status(400).json({ error: 'Cart session header missing' });
      return;
    }
    const productId = Number(req.body?.productId);
    const variantId = req.body?.variantId ? Number(req.body.variantId) : null;
    const quantity = Math.max(1, Math.min(99, Number(req.body?.quantity || 1)));

    const [product] = await db.select().from(products).where(and(eq(products.id, productId), eq(products.isActive, true)));
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }

    let availableStock = product.stockQty;
    if (variantId) {
      const [variant] = await db
        .select()
        .from(productVariants)
        .where(and(eq(productVariants.id, variantId), eq(productVariants.productId, productId)));
      if (!variant) {
        res.status(404).json({ error: 'Selected variant not found' });
        return;
      }
      availableStock = variant.stockQty;
    }

    if (availableStock < quantity) {
      res.status(400).json({ error: 'Insufficient stock available' });
      return;
    }

    const existingRows = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.productId, productId)));
    const match = existingRows.find((r) => (r.variantId ?? null) === variantId);

    if (match) {
      const nextQty = Math.min(availableStock, match.quantity + quantity);
      await db.update(cartItems).set({ quantity: nextQty, selected: true }).where(eq(cartItems.id, match.id));
    } else {
      await db.insert(cartItems).values({
        cartId: cart.id,
        productId,
        variantId,
        quantity,
        selected: true,
      });
    }

    const payload = await loadCartPayload(cart.id);
    res.json(payload);
  } catch (err) {
    console.error('Error adding to cart:', err);
    res.status(500).json({ error: 'Failed to add item to cart' });
  }
});

publicRouter.patch('/cart/items/:id', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const cart = await resolveOrCreateCart(req);
    if (!cart) {
      res.status(400).json({ error: 'Cart session missing' });
      return;
    }
    const itemId = Number(req.params['id']);
    const [existing] = await db.select().from(cartItems).where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id)));
    if (!existing) {
      res.status(404).json({ error: 'Cart item not found' });
      return;
    }

    const updates: Partial<{ quantity: number; selected: boolean }> = {};
    if (typeof req.body?.quantity === 'number') {
      if (req.body.quantity <= 0) {
        await db.delete(cartItems).where(eq(cartItems.id, itemId));
        res.json(await loadCartPayload(cart.id));
        return;
      }
      updates.quantity = Math.min(99, Math.max(1, req.body.quantity));
    }
    if (typeof req.body?.selected === 'boolean') {
      updates.selected = req.body.selected;
    }

    if (Object.keys(updates).length > 0) {
      await db.update(cartItems).set(updates).where(eq(cartItems.id, itemId));
    }
    res.json(await loadCartPayload(cart.id));
  } catch (err) {
    console.error('Error updating cart item:', err);
    res.status(500).json({ error: 'Failed to update cart item' });
  }
});

publicRouter.delete('/cart/items/:id', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const cart = await resolveOrCreateCart(req);
    if (!cart) {
      res.status(400).json({ error: 'Cart session missing' });
      return;
    }
    const itemId = Number(req.params['id']);
    await db.delete(cartItems).where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id)));
    res.json(await loadCartPayload(cart.id));
  } catch (err) {
    console.error('Error removing cart item:', err);
    res.status(500).json({ error: 'Failed to remove item' });
  }
});

// Create Order (Server-side pricing, stock validation, delivery & coupon calculation)
publicRouter.post('/orders', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const itemsInput = Array.isArray(req.body?.items) ? (req.body.items as Array<{ productId: number; variantId?: number | null; quantity: number }>) : [];
    const shipping = req.body?.shippingAddress as Record<string, string> | undefined;
    const shippingMethod = String(req.body?.shippingMethod || 'STANDARD').toUpperCase();
    const couponCode = String(req.body?.couponCode || '').trim().toUpperCase() || null;
    const customerNote = String(req.body?.customerNote || '').trim().slice(0, 500);

    if (itemsInput.length === 0) {
      res.status(400).json({ error: 'Order must contain at least one item' });
      return;
    }
    if (!shipping?.fullName || !shipping?.phone || !shipping?.province || !shipping?.district || !shipping?.streetAddress) {
      res.status(400).json({ error: 'Complete Cambodian delivery address is required' });
      return;
    }

    const [deliverySetting] = await db.select().from(systemSettings).where(eq(systemSettings.key, 'delivery_settings'));
    const delCfg = (deliverySetting?.valueJson || {}) as Record<string, number>;

    const orderResult = await db.transaction(async (tx) => {
      let subtotalKhr = 0;
      const preparedItems: Array<{
        productId: number;
        variantId: number | null;
        productNameKm: string;
        productNameEn: string;
        variantLabel: string;
        sku: string;
        unitPriceKhr: number;
        quantity: number;
        lineTotalKhr: number;
      }> = [];

      for (const reqItem of itemsInput) {
        const qty = Math.max(1, Math.min(99, Number(reqItem.quantity || 1)));
        const [prod] = await tx
          .select()
          .from(products)
          .where(and(eq(products.id, Number(reqItem.productId)), eq(products.isActive, true)));
        if (!prod) {
          throw new Error(`Product ID ${reqItem.productId} is unavailable`);
        }
        let variantLabel = '';
        let sku = prod.sku;
        let priceDelta = 0;
        let stockAvailable = prod.stockQty;

        if (reqItem.variantId) {
          const [v] = await tx
            .select()
            .from(productVariants)
            .where(and(eq(productVariants.id, Number(reqItem.variantId)), eq(productVariants.productId, prod.id)));
          if (!v) throw new Error(`Selected variant for ${prod.nameEn} is unavailable`);
          variantLabel = v.labelEn;
          sku = v.sku;
          priceDelta = v.priceDeltaKhr;
          stockAvailable = v.stockQty;
        }

        if (stockAvailable < qty) {
          throw new Error(`Insufficient stock for ${prod.nameEn} (available: ${stockAvailable})`);
        }

        const unitPriceKhr = prod.priceKhr + priceDelta;
        const lineTotalKhr = unitPriceKhr * qty;
        subtotalKhr += lineTotalKhr;

        preparedItems.push({
          productId: prod.id,
          variantId: reqItem.variantId ?? null,
          productNameKm: prod.nameKm,
          productNameEn: prod.nameEn,
          variantLabel,
          sku,
          unitPriceKhr,
          quantity: qty,
          lineTotalKhr,
        });
      }

      let discountKhr = 0;
      let appliedCoupon: string | null = null;
      if (couponCode) {
        const [coupon] = await tx.select().from(coupons).where(and(eq(coupons.code, couponCode), eq(coupons.isActive, true)));
        if (coupon && (!coupon.expiresAt || coupon.expiresAt > new Date()) && coupon.usedCount < coupon.maxUses && subtotalKhr >= coupon.minOrderKhr) {
          discountKhr =
            coupon.discountType === 'PERCENT'
              ? Math.round((subtotalKhr * coupon.discountValue) / 100)
              : Math.min(subtotalKhr, coupon.discountValue);
          appliedCoupon = coupon.code;
          await tx.update(coupons).set({ usedCount: coupon.usedCount + 1 }).where(eq(coupons.id, coupon.id));
        }
      }

      const freeThreshold = delCfg['freeDeliveryThresholdKhr'] || 400000;
      const isPhnomPenh = shipping.province.toLowerCase().includes('phnom penh') || shipping.province.includes('ភ្នំពេញ');
      let deliveryFeeKhr = 0;
      if (subtotalKhr - discountKhr < freeThreshold) {
        if (shippingMethod === 'EXPRESS') {
          deliveryFeeKhr = delCfg['expressPhnomPenhFeeKhr'] || 12000;
        } else {
          deliveryFeeKhr = isPhnomPenh ? delCfg['phnomPenhFeeKhr'] || 6000 : delCfg['provinceFeeKhr'] || 10000;
        }
      }

      const totalKhr = Math.max(100, subtotalKhr - discountKhr + deliveryFeeKhr);
      const orderNumber = `AM-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${randomUUID().slice(0, 5).toUpperCase()}`;

      const [createdOrder] = await tx
        .insert(orders)
        .values({
          orderNumber,
          userId: req.dbUser?.id ?? null,
          customerEmail: String(shipping.email || req.dbUser?.email || ''),
          customerName: String(shipping.fullName).trim(),
          customerPhone: String(shipping.phone).trim(),
          status: 'AWAITING_PAYMENT',
          subtotalKhr,
          discountKhr,
          deliveryFeeKhr,
          totalKhr,
          couponCode: appliedCoupon,
          shippingMethod,
          shippingAddressJson: {
            fullName: String(shipping.fullName).trim(),
            phone: String(shipping.phone).trim(),
            email: String(shipping.email || '').trim(),
            province: String(shipping.province).trim(),
            district: String(shipping.district).trim(),
            commune: String(shipping.commune || '').trim(),
            village: String(shipping.village || '').trim(),
            streetAddress: String(shipping.streetAddress).trim(),
            deliveryInstructions: String(shipping.deliveryInstructions || '').trim(),
          },
          customerNote,
        })
        .returning();

      for (const item of preparedItems) {
        await tx.insert(orderItems).values({
          orderId: createdOrder.id,
          ...item,
        });
      }

      await tx.insert(orderStatusHistory).values({
        orderId: createdOrder.id,
        previousStatus: null,
        newStatus: 'AWAITING_PAYMENT',
        changedByUserId: req.dbUser?.id ?? null,
        changedByName: req.dbUser?.fullName || shipping.fullName,
        reason: 'Order created and awaiting Bakong KHQR payment',
      });

      // Clear selected cart items if cart exists
      const cart = await resolveOrCreateCart(req);
      if (cart) {
        await tx.delete(cartItems).where(and(eq(cartItems.cartId, cart.id), eq(cartItems.selected, true)));
      }

      return createdOrder;
    });

    await createNotification({
      userId: req.dbUser?.id ?? null,
      audience: 'CUSTOMER',
      type: 'ORDER_CREATED',
      titleKm: `ការបញ្ជាទិញ ${orderResult.orderNumber} ត្រូវបានបង្កើត`,
      titleEn: `Order ${orderResult.orderNumber} Created`,
      bodyKm: 'សូមស្កេន Bakong KHQR ដើម្បីបញ្ចប់ការទូទាត់។',
      bodyEn: 'Please scan the Bakong KHQR code to complete your payment.',
      linkUrl: `/orders/${orderResult.orderNumber}`,
    });

    await createNotification({
      audience: 'ADMIN',
      type: 'NEW_ORDER',
      titleKm: `មានការបញ្ជាទិញថ្មី ${orderResult.orderNumber}`,
      titleEn: `New Order ${orderResult.orderNumber}`,
      bodyKm: `ទឹកប្រាក់សរុប ${orderResult.totalKhr.toLocaleString()} KHR`,
      bodyEn: `Total amount ${orderResult.totalKhr.toLocaleString()} KHR`,
      linkUrl: `/admin/orders`,
    });

    res.status(201).json({ order: orderResult });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create order';
    res.status(400).json({ error: message });
  }
});

publicRouter.get('/orders/my-orders', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const list = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, req.dbUser!.id))
      .orderBy(desc(orders.createdAt));

    const orderIds = list.map((o) => o.id);
    const items = orderIds.length > 0 ? await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)) : [];
    const payRows = orderIds.length > 0 ? await db.select().from(payments).where(inArray(payments.orderId, orderIds)) : [];

    res.json({
      orders: list.map((o) => ({
        ...o,
        items: items.filter((i) => i.orderId === o.id),
        payment: payRows.find((p) => p.orderId === o.id) || null,
      })),
    });
  } catch (err) {
    console.error('Error loading user orders:', err);
    res.status(500).json({ error: 'Failed to load orders' });
  }
});

publicRouter.get('/orders/:orderNumber', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const orderNumber = String(req.params['orderNumber'] || '').trim();
    const phoneQuery = String(req.query['phone'] || '').trim();

    const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber));
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const isOwner = Boolean(req.dbUser && order.userId === req.dbUser.id);
    const isAdmin = Boolean(
      req.dbUser?.roles.some((r) => ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'ORDER_MANAGER', 'FINANCE', 'CUSTOMER_SUPPORT', 'AUDITOR'].includes(r)),
    );
    const isGuestWithPhone = Boolean(phoneQuery && order.customerPhone.replace(/\s+/g, '') === phoneQuery.replace(/\s+/g, ''));

    // For orders placed in current browser checkout, allow retrieval when order has no userId only if phone matches OR if user owns it
    if (!isOwner && !isAdmin && !isGuestWithPhone && order.userId !== null) {
      res.status(403).json({ error: 'You do not have permission to view this order' });
      return;
    }

    const [items, history, payRows] = await Promise.all([
      db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
      db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, order.id)).orderBy(asc(orderStatusHistory.createdAt)),
      db.select().from(payments).where(eq(payments.orderId, order.id)).orderBy(desc(payments.createdAt)),
    ]);

    res.json({
      order: {
        ...order,
        items,
        history,
        payment: payRows[0] || null,
      },
    });
  } catch (err) {
    console.error('Error fetching order:', err);
    res.status(500).json({ error: 'Failed to load order' });
  }
});

// Generate Bakong KHQR for an order (Idempotent)
publicRouter.post('/payments/khqr', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const orderNumber = String(req.body?.orderNumber || '').trim();
    const idempotencyKey = String(req.body?.idempotencyKey || `KHQR-${orderNumber}`).trim();
    if (!orderNumber) {
      res.status(400).json({ error: 'orderNumber is required' });
      return;
    }

    const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber));
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    if (order.status === 'PAID' || order.status === 'CONFIRMED' || order.status === 'DELIVERED') {
      res.status(400).json({ error: 'Order is already paid' });
      return;
    }
    if (order.status === 'CANCELLED') {
      res.status(400).json({ error: 'Cannot pay for a cancelled order' });
      return;
    }

    // Check existing payment by idempotencyKey or active non-expired PENDING payment
    const [existingIdemp] = await db.select().from(payments).where(eq(payments.idempotencyKey, idempotencyKey));
    if (existingIdemp && existingIdemp.status !== 'EXPIRED' && existingIdemp.expiresAt > new Date()) {
      const qrSvgDataUrl = await renderQrDataUrl(existingIdemp.khqrString);
      res.json({ payment: { ...existingIdemp, qrSvgDataUrl } });
      return;
    }

    const [merchantSetting] = await db.select().from(systemSettings).where(eq(systemSettings.key, 'bakong_merchant'));
    const merchantCfg = (merchantSetting?.valueJson || {}) as Record<string, unknown>;
    const expiryMinutes = Number(merchantCfg['qrExpiryMinutes'] || 15);
    const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

    const khqr = await generateOrderKhqr({
      amountKhr: order.totalKhr,
      orderNumber: order.orderNumber,
      expiresAt,
      merchantOverride: {
        bakongAccountId: merchantCfg['bakongAccountId'] as string | undefined,
        merchantName: merchantCfg['merchantName'] as string | undefined,
        merchantCity: merchantCfg['merchantCity'] as string | undefined,
        merchantId: merchantCfg['merchantId'] as string | undefined,
        acquiringBank: merchantCfg['acquiringBank'] as string | undefined,
      },
    });

    const paymentRef = `PAY-${randomUUID().slice(0, 10).toUpperCase()}`;
    const finalKey = existingIdemp ? `${idempotencyKey}-${Date.now()}` : idempotencyKey;

    const [createdPayment] = await db
      .insert(payments)
      .values({
        orderId: order.id,
        paymentRef,
        idempotencyKey: finalKey,
        method: 'BAKONG_KHQR',
        amountKhr: order.totalKhr,
        currency: 'KHR',
        khqrString: khqr.qrString,
        khqrMd5: khqr.md5,
        merchantName: khqr.merchantName,
        merchantAccount: khqr.merchantAccount,
        status: 'PENDING',
        expiresAt,
      })
      .returning();

    await db.insert(paymentTransactions).values({
      paymentId: createdPayment.id,
      eventType: 'KHQR_GENERATED',
      providerResponseJson: {
        crcValid: khqr.crcValid,
        md5: khqr.md5,
        decoded: decodeAndVerifyKhqr(khqr.qrString).decoded,
      },
      httpStatus: 201,
    });

    res.status(201).json({
      payment: {
        ...createdPayment,
        qrSvgDataUrl: khqr.qrSvgDataUrl,
        acquiringBank: khqr.acquiringBank,
      },
    });
  } catch (err) {
    console.error('KHQR generation error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate Bakong KHQR' });
  }
});

publicRouter.get('/payments/:id/status', async (req: Request, res: Response) => {
  try {
    const id = Number(req.params['id']);
    const [payment] = await db.select().from(payments).where(eq(payments.id, id));
    if (!payment) {
      res.status(404).json({ error: 'Payment not found' });
      return;
    }
    if (payment.status === 'PENDING' && payment.expiresAt < new Date()) {
      await db.update(payments).set({ status: 'EXPIRED', updatedAt: new Date() }).where(eq(payments.id, payment.id));
      payment.status = 'EXPIRED';
    }
    const qrSvgDataUrl = await renderQrDataUrl(payment.khqrString);
    res.json({ payment: { ...payment, qrSvgDataUrl } });
  } catch (err) {
    console.error('Payment status error:', err);
    res.status(500).json({ error: 'Failed to load payment status' });
  }
});

// Server-side Bakong Open API verification (NO fake client success!)
publicRouter.post('/payments/:id/verify', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    const [payment] = await db.select().from(payments).where(eq(payments.id, id));
    if (!payment) {
      res.status(404).json({ error: 'Payment record not found' });
      return;
    }

    // Idempotency: if already PAID, return immediately without double-deducting stock
    if (payment.status === 'PAID') {
      res.json({
        verified: true,
        gatewayConfigured: true,
        status: 'PAID',
        message: 'Payment already verified',
        payment,
      });
      return;
    }

    if (payment.expiresAt < new Date()) {
      await db.update(payments).set({ status: 'EXPIRED', updatedAt: new Date() }).where(eq(payments.id, payment.id));
      res.status(400).json({
        verified: false,
        gatewayConfigured: Boolean(process.env['BAKONG_API_TOKEN']),
        status: 'EXPIRED',
        message: 'This KHQR code has expired. Please generate a fresh KHQR code.',
      });
      return;
    }

    const result = await verifyBakongTransactionByMd5({
      md5: payment.khqrMd5,
      expectedAmountKhr: payment.amountKhr,
      expectedAccountId: payment.merchantAccount,
    });

    await db.insert(paymentTransactions).values({
      paymentId: payment.id,
      eventType: result.verified ? 'PAID_CONFIRMED' : 'VERIFY_CHECK',
      providerResponseJson: result.rawResponse,
      httpStatus: result.httpStatus,
    });

    if (!result.verified) {
      res.status(result.gatewayConfigured ? 200 : 503).json({
        verified: false,
        gatewayConfigured: result.gatewayConfigured,
        status: result.status,
        message: result.message,
        payment,
      });
      return;
    }

    // Atomic settlement: mark payment PAID, update order PAID, safely decrement stock
    const updated = await db.transaction(async (tx) => {
      const [lockedPay] = await tx.select().from(payments).where(eq(payments.id, payment.id));
      if (lockedPay.status === 'PAID') return lockedPay;

      const [paidPay] = await tx
        .update(payments)
        .set({
          status: 'PAID',
          bakongTxHash: result.txHash || '',
          bakongFromAccount: result.fromAccountId || '',
          verificationNote: result.message,
          verifiedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(payments.id, payment.id))
        .returning();

      const [order] = await tx.select().from(orders).where(eq(orders.id, payment.orderId));
      if (order && order.status !== 'PAID') {
        await tx
          .update(orders)
          .set({ status: 'PAID', updatedAt: new Date() })
          .where(eq(orders.id, order.id));

        await tx.insert(orderStatusHistory).values({
          orderId: order.id,
          previousStatus: order.status,
          newStatus: 'PAID',
          changedByName: 'Bakong Open API',
          reason: `KHQR verified (tx: ${result.txHash || payment.khqrMd5})`,
        });

        const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
        for (const item of items) {
          if (!item.productId) continue;
          await tx
            .update(products)
            .set({
              stockQty: sql`GREATEST(0, ${products.stockQty} - ${item.quantity})`,
              soldCount: sql`${products.soldCount} + ${item.quantity}`,
              updatedAt: new Date(),
            })
            .where(eq(products.id, item.productId));

          if (item.variantId) {
            await tx
              .update(productVariants)
              .set({
                stockQty: sql`GREATEST(0, ${productVariants.stockQty} - ${item.quantity})`,
              })
              .where(eq(productVariants.id, item.variantId));
          }

          await tx.insert(inventoryMovements).values({
            productId: item.productId,
            variantId: item.variantId,
            deltaQty: -item.quantity,
            reason: `Order ${order.orderNumber} paid via Bakong KHQR`,
            referenceType: 'ORDER',
            referenceId: order.orderNumber,
          });
        }
      }

      return paidPay;
    });

    await writeAuditLog({
      userId: req.dbUser?.id ?? null,
      username: req.dbUser?.email || 'customer',
      role: req.dbUser?.roles[0] || 'CUSTOMER',
      action: 'PAYMENT_VERIFIED',
      resourceType: 'PAYMENT',
      resourceId: payment.paymentRef,
      previousValue: { status: 'PENDING' },
      newValue: { status: 'PAID', bakongTxHash: result.txHash },
      req,
    });

    const [ord] = await db.select().from(orders).where(eq(orders.id, payment.orderId));
    if (ord) {
      await createNotification({
        userId: ord.userId,
        audience: 'CUSTOMER',
        type: 'PAYMENT_RECEIVED',
        titleKm: `ការទូទាត់ជោគជ័យសម្រាប់ ${ord.orderNumber}`,
        titleEn: `Payment Received for ${ord.orderNumber}`,
        bodyKm: `ទឹកប្រាក់ ${payment.amountKhr.toLocaleString()} KHR ត្រូវបានផ្ទៀងផ្ទាត់តាម Bakong។`,
        bodyEn: `${payment.amountKhr.toLocaleString()} KHR verified via Bakong KHQR.`,
        linkUrl: `/orders/${ord.orderNumber}`,
      });
      await createNotification({
        audience: 'ADMIN',
        type: 'PAYMENT_RECEIVED',
        titleKm: `បានទទួលប្រាក់ ${ord.orderNumber}`,
        titleEn: `Payment Verified: ${ord.orderNumber}`,
        bodyKm: `${payment.amountKhr.toLocaleString()} KHR តាម Bakong KHQR`,
        bodyEn: `${payment.amountKhr.toLocaleString()} KHR settled via Bakong KHQR`,
        linkUrl: '/admin/payments',
      });
    }

    res.json({
      verified: true,
      gatewayConfigured: true,
      status: 'PAID',
      message: result.message,
      payment: updated,
    });
  } catch (err) {
    console.error('Payment verification error:', err);
    res.status(500).json({ error: 'Payment verification failed' });
  }
});

publicRouter.post('/payments/:id/cancel', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    const [payment] = await db.select().from(payments).where(eq(payments.id, id));
    if (!payment) {
      res.status(404).json({ error: 'Payment not found' });
      return;
    }
    if (payment.status === 'PAID') {
      res.status(400).json({ error: 'Paid transactions cannot be cancelled' });
      return;
    }
    await db.update(payments).set({ status: 'FAILED', verificationNote: 'Cancelled by customer', updatedAt: new Date() }).where(eq(payments.id, id));
    res.json({ cancelled: true });
  } catch (err) {
    console.error('Cancel payment error:', err);
    res.status(500).json({ error: 'Failed to cancel payment' });
  }
});
