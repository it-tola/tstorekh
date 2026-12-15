import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Users & RBAC
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    fullName: text('full_name').notNull().default(''),
    phone: text('phone').notNull().default(''),
    avatarUrl: text('avatar_url').notNull().default(''),
    preferredLanguage: text('preferred_language').notNull().default('km'),
    preferredCurrency: text('preferred_currency').notNull().default('KHR'),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE | SUSPENDED
    lastLoginAt: timestamp('last_login_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_users_email').on(t.email)],
);

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // SUPER_ADMIN, ADMIN, MANAGER, PRODUCT_MANAGER, ORDER_MANAGER, FINANCE, CUSTOMER_SUPPORT, INVENTORY_MANAGER, AUDITOR, CUSTOMER
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
});

export const permissions = pgTable('permissions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // e.g., 'products:write', 'orders:manage', 'payments:reconcile', 'reports:read', 'audit:read', 'users:manage', 'settings:manage'
  description: text('description').notNull().default(''),
});

export const userRoles = pgTable(
  'user_roles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    roleId: integer('role_id')
      .references(() => roles.id, { onDelete: 'cascade' })
      .notNull(),
    assignedBy: text('assigned_by').notNull().default('system'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('uq_user_role').on(t.userId, t.roleId)],
);

export const rolePermissions = pgTable(
  'role_permissions',
  {
    id: serial('id').primaryKey(),
    roleId: integer('role_id')
      .references(() => roles.id, { onDelete: 'cascade' })
      .notNull(),
    permissionId: integer('permission_id')
      .references(() => permissions.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [uniqueIndex('uq_role_permission').on(t.roleId, t.permissionId)],
);

export const addresses = pgTable(
  'addresses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    label: text('label').notNull().default('Home'),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull(),
    province: text('province').notNull(),
    district: text('district').notNull(),
    commune: text('commune').notNull().default(''),
    village: text('village').notNull().default(''),
    streetAddress: text('street_address').notNull(),
    deliveryInstructions: text('delivery_instructions').notNull().default(''),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_addresses_user').on(t.userId)],
);

// 2. Catalog: Categories, Brands, Products, Images, Variants
export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    nameKm: text('name_km').notNull(),
    nameEn: text('name_en').notNull(),
    descriptionKm: text('description_km').notNull().default(''),
    descriptionEn: text('description_en').notNull().default(''),
    parentId: integer('parent_id'),
    imageUrl: text('image_url').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_categories_sort').on(t.sortOrder)],
);

export const brands = pgTable('brands', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  country: text('country').notNull().default('Cambodia'),
  isActive: boolean('is_active').notNull().default(true),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    sku: text('sku').notNull().unique(),
    slug: text('slug').notNull().unique(),
    categoryId: integer('category_id')
      .references(() => categories.id)
      .notNull(),
    brandId: integer('brand_id').references(() => brands.id),
    nameKm: text('name_km').notNull(),
    nameEn: text('name_en').notNull(),
    descriptionKm: text('description_km').notNull().default(''),
    descriptionEn: text('description_en').notNull().default(''),
    priceKhr: bigint('price_khr', { mode: 'number' }).notNull(),
    compareAtKhr: bigint('compare_at_khr', { mode: 'number' }),
    discountPercent: integer('discount_percent').notNull().default(0),
    stockQty: integer('stock_qty').notNull().default(0),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
    soldCount: integer('sold_count').notNull().default(0),
    ratingAvg: text('rating_avg').notNull().default('4.8'),
    reviewCount: integer('review_count').notNull().default(0),
    isFeatured: boolean('is_featured').notNull().default(false),
    isTrending: boolean('is_trending').notNull().default(false),
    isFlashSale: boolean('is_flash_sale').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    approvalStatus: text('approval_status').notNull().default('APPROVED'), // APPROVED | PENDING | REJECTED
    specsJson: jsonb('specs_json').$type<Record<string, string>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_products_category').on(t.categoryId),
    index('idx_products_active').on(t.isActive),
  ],
);

export const productImages = pgTable(
  'product_images',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    url: text('url').notNull(),
    altText: text('alt_text').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    isPrimary: boolean('is_primary').notNull().default(false),
  },
  (t) => [index('idx_product_images_product').on(t.productId)],
);

export const productVariants = pgTable(
  'product_variants',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    sku: text('sku').notNull().unique(),
    labelKm: text('label_km').notNull(),
    labelEn: text('label_en').notNull(),
    priceDeltaKhr: bigint('price_delta_khr', { mode: 'number' }).notNull().default(0),
    stockQty: integer('stock_qty').notNull().default(0),
    attributesJson: jsonb('attributes_json').$type<Record<string, string>>().notNull().default({}),
  },
  (t) => [index('idx_variants_product').on(t.productId)],
);

// 3. Cart, Wishlist, Coupons
export const carts = pgTable(
  'carts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    guestToken: text('guest_token'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_carts_user').on(t.userId),
    index('idx_carts_guest').on(t.guestToken),
  ],
);

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    cartId: integer('cart_id')
      .references(() => carts.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
    quantity: integer('quantity').notNull().default(1),
    selected: boolean('selected').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_cart_items_cart').on(t.cartId)],
);

export const wishlists = pgTable(
  'wishlists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('uq_wishlist_user_product').on(t.userId, t.productId)],
);

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  discountType: text('discount_type').notNull().default('PERCENT'), // PERCENT | FIXED_KHR
  discountValue: integer('discount_value').notNull(),
  minOrderKhr: bigint('min_order_khr', { mode: 'number' }).notNull().default(0),
  maxUses: integer('max_uses').notNull().default(1000),
  usedCount: integer('used_count').notNull().default(0),
  expiresAt: timestamp('expires_at'),
  isActive: boolean('is_active').notNull().default(true),
});

// 4. Orders, Order Items, Order Status History
export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    userId: integer('user_id').references(() => users.id),
    customerEmail: text('customer_email').notNull().default(''),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    status: text('status').notNull().default('AWAITING_PAYMENT'),
    // PENDING | AWAITING_PAYMENT | PAID | CONFIRMED | PROCESSING | PACKED | SHIPPED | OUT_FOR_DELIVERY | DELIVERED | CANCELLED | REFUNDED | PAYMENT_FAILED
    subtotalKhr: bigint('subtotal_khr', { mode: 'number' }).notNull(),
    discountKhr: bigint('discount_khr', { mode: 'number' }).notNull().default(0),
    deliveryFeeKhr: bigint('delivery_fee_khr', { mode: 'number' }).notNull().default(0),
    totalKhr: bigint('total_khr', { mode: 'number' }).notNull(),
    couponCode: text('coupon_code'),
    shippingMethod: text('shipping_method').notNull().default('STANDARD'),
    shippingAddressJson: jsonb('shipping_address_json')
      .$type<{
        fullName: string;
        phone: string;
        email?: string;
        province: string;
        district: string;
        commune?: string;
        village?: string;
        streetAddress: string;
        deliveryInstructions?: string;
      }>()
      .notNull(),
    customerNote: text('customer_note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_orders_user').on(t.userId),
    index('idx_orders_status').on(t.status),
    index('idx_orders_created').on(t.createdAt),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
    productNameKm: text('product_name_km').notNull(),
    productNameEn: text('product_name_en').notNull(),
    variantLabel: text('variant_label').notNull().default(''),
    sku: text('sku').notNull(),
    unitPriceKhr: bigint('unit_price_khr', { mode: 'number' }).notNull(),
    quantity: integer('quantity').notNull(),
    lineTotalKhr: bigint('line_total_khr', { mode: 'number' }).notNull(),
  },
  (t) => [index('idx_order_items_order').on(t.orderId)],
);

export const orderStatusHistory = pgTable(
  'order_status_history',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    previousStatus: text('previous_status'),
    newStatus: text('new_status').notNull(),
    changedByUserId: integer('changed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    changedByName: text('changed_by_name').notNull().default('System'),
    reason: text('reason').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_order_history_order').on(t.orderId)],
);

// 5. Bakong KHQR Payments, Transaction Logs, Reconciliations
export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    paymentRef: text('payment_ref').notNull().unique(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    method: text('method').notNull().default('BAKONG_KHQR'),
    amountKhr: bigint('amount_khr', { mode: 'number' }).notNull(),
    currency: text('currency').notNull().default('KHR'),
    khqrString: text('khqr_string').notNull(),
    khqrMd5: text('khqr_md5').notNull(),
    merchantName: text('merchant_name').notNull(),
    merchantAccount: text('merchant_account').notNull(),
    status: text('status').notNull().default('PENDING'), // PENDING | PAID | FAILED | EXPIRED | REFUNDED
    bakongTxHash: text('bakong_tx_hash'),
    bakongFromAccount: text('bakong_from_account'),
    verificationNote: text('verification_note').notNull().default(''),
    expiresAt: timestamp('expires_at').notNull(),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_payments_order').on(t.orderId),
    index('idx_payments_md5').on(t.khqrMd5),
    index('idx_payments_status').on(t.status),
  ],
);

export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: serial('id').primaryKey(),
    paymentId: integer('payment_id')
      .references(() => payments.id, { onDelete: 'cascade' })
      .notNull(),
    eventType: text('event_type').notNull(), // KHQR_GENERATED | VERIFY_CHECK | PAID_CONFIRMED | EXPIRED | RECONCILED | REFUNDED
    providerResponseJson: jsonb('provider_response_json').$type<Record<string, unknown>>().notNull().default({}),
    httpStatus: integer('http_status'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_payment_tx_payment').on(t.paymentId)],
);

export const paymentReconciliations = pgTable('payment_reconciliations', {
  id: serial('id').primaryKey(),
  paymentId: integer('payment_id')
    .references(() => payments.id, { onDelete: 'cascade' })
    .notNull(),
  reconciledByUserId: integer('reconciled_by_user_id')
    .references(() => users.id)
    .notNull(),
  externalRef: text('external_ref').notNull(),
  status: text('status').notNull(),
  notes: text('notes').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 6. Inventory Movements, Reviews, Notifications, Support, Audit Logs, Settings
export const inventoryMovements = pgTable(
  'inventory_movements',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
    deltaQty: integer('delta_qty').notNull(),
    reason: text('reason').notNull(),
    referenceType: text('reference_type').notNull().default('MANUAL'),
    referenceId: text('reference_id').notNull().default(''),
    actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_inventory_product').on(t.productId)],
);

export const reviews = pgTable(
  'reviews',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    rating: integer('rating').notNull(),
    title: text('title').notNull().default(''),
    comment: text('comment').notNull(),
    isVerifiedPurchase: boolean('is_verified_purchase').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_reviews_product').on(t.productId)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    audience: text('audience').notNull().default('CUSTOMER'), // CUSTOMER | ADMIN
    type: text('type').notNull(),
    titleKm: text('title_km').notNull(),
    titleEn: text('title_en').notNull(),
    bodyKm: text('body_km').notNull(),
    bodyEn: text('body_en').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    linkUrl: text('link_url').notNull().default('/'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_notifications_user').on(t.userId, t.audience)],
);

export const supportTickets = pgTable(
  'support_tickets',
  {
    id: serial('id').primaryKey(),
    ticketNumber: text('ticket_number').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
    category: text('category').notNull().default('ORDER'),
    priority: text('priority').notNull().default('MEDIUM'), // LOW | MEDIUM | HIGH | URGENT
    status: text('status').notNull().default('OPEN'), // OPEN | IN_PROGRESS | RESOLVED | CLOSED
    subject: text('subject').notNull(),
    assignedToUserId: integer('assigned_to_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_tickets_user').on(t.userId)],
);

export const supportMessages = pgTable(
  'support_messages',
  {
    id: serial('id').primaryKey(),
    ticketId: integer('ticket_id')
      .references(() => supportTickets.id, { onDelete: 'cascade' })
      .notNull(),
    senderUserId: integer('sender_user_id')
      .references(() => users.id)
      .notNull(),
    isInternalNote: boolean('is_internal_note').notNull().default(false),
    message: text('message').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_ticket_msgs_ticket').on(t.ticketId)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    eventId: text('event_id').notNull().unique(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    username: text('username').notNull().default('system'),
    role: text('role').notNull().default('SYSTEM'),
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id').notNull().default(''),
    previousValueJson: jsonb('previous_value_json').$type<Record<string, unknown> | null>(),
    newValueJson: jsonb('new_value_json').$type<Record<string, unknown> | null>(),
    ipAddress: text('ip_address').notNull().default(''),
    userAgent: text('user_agent').notNull().default(''),
    result: text('result').notNull().default('SUCCESS'),
    reason: text('reason').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_audit_created').on(t.createdAt)],
);

export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  valueJson: jsonb('value_json').$type<Record<string, unknown>>().notNull(),
  updatedBy: text('updated_by').notNull().default('system'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  userRoles: many(userRoles),
  addresses: many(addresses),
  orders: many(orders),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  brand: one(brands, { fields: [products.brandId], references: [brands.id] }),
  images: many(productImages),
  variants: many(productVariants),
  reviews: many(reviews),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, { fields: [productImages.productId], references: [products.id] }),
}));

export const productVariantsRelations = relations(productVariants, ({ one }) => ({
  product: one(products, { fields: [productVariants.productId], references: [products.id] }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, { fields: [orders.userId], references: [users.id] }),
  items: many(orderItems),
  history: many(orderStatusHistory),
  payments: many(payments),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
}));

export const orderStatusHistoryRelations = relations(orderStatusHistory, ({ one }) => ({
  order: one(orders, { fields: [orderStatusHistory.orderId], references: [orders.id] }),
}));

export const paymentsRelations = relations(payments, ({ one, many }) => ({
  order: one(orders, { fields: [payments.orderId], references: [orders.id] }),
  transactions: many(paymentTransactions),
  reconciliations: many(paymentReconciliations),
}));
