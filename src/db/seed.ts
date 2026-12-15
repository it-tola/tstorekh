import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  brands,
  categories,
  coupons,
  permissions,
  productImages,
  products,
  productVariants,
  rolePermissions,
  roles,
  systemSettings,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

const ROLE_DEFS = [
  { code: 'SUPER_ADMIN', name: 'Super Administrator', description: 'Full platform, RBAC, and security access' },
  { code: 'ADMIN', name: 'Platform Admin', description: 'Manage daily marketplace operations' },
  { code: 'MANAGER', name: 'Operations Manager', description: 'Manage catalog, orders, and staff workflows' },
  { code: 'PRODUCT_MANAGER', name: 'Product Manager', description: 'Manage products, categories, brands, and pricing' },
  { code: 'ORDER_MANAGER', name: 'Order Manager', description: 'Process orders, fulfillment, and shipping' },
  { code: 'FINANCE', name: 'Finance Officer', description: 'View payments, reconcile KHQR, export financial reports' },
  { code: 'CUSTOMER_SUPPORT', name: 'Customer Support', description: 'Handle support tickets and customer inquiries' },
  { code: 'INVENTORY_MANAGER', name: 'Inventory Manager', description: 'Manage stock levels and inventory movements' },
  { code: 'AUDITOR', name: 'Security & Audit Reviewer', description: 'Read-only access to reports and immutable audit logs' },
  { code: 'CUSTOMER', name: 'Customer', description: 'Standard marketplace shopper' },
];

const PERM_DEFS = [
  'dashboard:read',
  'products:read',
  'products:write',
  'categories:write',
  'inventory:write',
  'orders:read',
  'orders:manage',
  'payments:read',
  'payments:reconcile',
  'customers:read',
  'customers:manage',
  'users:manage',
  'reports:read',
  'audit:read',
  'support:manage',
  'settings:manage',
];

const ROLE_PERM_MAP: Record<string, string[]> = {
  SUPER_ADMIN: PERM_DEFS,
  ADMIN: PERM_DEFS.filter((p) => p !== 'users:manage'),
  MANAGER: [
    'dashboard:read',
    'products:read',
    'products:write',
    'categories:write',
    'inventory:write',
    'orders:read',
    'orders:manage',
    'payments:read',
    'customers:read',
    'reports:read',
    'support:manage',
  ],
  PRODUCT_MANAGER: ['dashboard:read', 'products:read', 'products:write', 'categories:write', 'inventory:write'],
  ORDER_MANAGER: ['dashboard:read', 'orders:read', 'orders:manage', 'customers:read', 'support:manage'],
  FINANCE: ['dashboard:read', 'orders:read', 'payments:read', 'payments:reconcile', 'reports:read'],
  CUSTOMER_SUPPORT: ['dashboard:read', 'orders:read', 'customers:read', 'support:manage'],
  INVENTORY_MANAGER: ['dashboard:read', 'products:read', 'inventory:write', 'reports:read'],
  AUDITOR: ['dashboard:read', 'orders:read', 'payments:read', 'reports:read', 'audit:read'],
  CUSTOMER: [],
};

const CATEGORY_DEFS = [
  { slug: 'electronics-technology', nameKm: 'អេឡិចត្រូនិក និងបច្ចេកវិទ្យា', nameEn: 'Electronics & Technology', imageUrl: '/src/assets/images/cat_electronics_tech_1797355233424.jpg' },
  { slug: 'computers-accessories', nameKm: 'កុំព្យូទ័រ និងគ្រឿងបន្លាស់', nameEn: 'Computers & Accessories', imageUrl: '/src/assets/images/cat_electronics_tech_1797355233424.jpg' },
  { slug: 'mobile-phones-tablets', nameKm: 'ទូរស័ព្ទ និងថេប្លេត', nameEn: 'Mobile Phones & Tablets', imageUrl: '/src/assets/images/cat_electronics_tech_1797355233424.jpg' },
  { slug: 'fashion-clothing', nameKm: 'សម្លៀកបំពាក់ និងម៉ូត', nameEn: 'Fashion & Clothing', imageUrl: '/src/assets/images/cat_fashion_apparel_1797355232442.jpg' },
  { slug: 'shoes-bags', nameKm: 'ស្បែកជើង និងកាបូប', nameEn: 'Shoes & Bags', imageUrl: '/src/assets/images/cat_fashion_apparel_1797355232442.jpg' },
  { slug: 'beauty-skincare', nameKm: 'សម្រស់ និងថែរក្សាស្បែក', nameEn: 'Beauty & Skincare', imageUrl: '/src/assets/images/cat_beauty_skincare_1797355233693.jpg' },
  { slug: 'health-personal-care', nameKm: 'សុខភាព និងថែទាំផ្ទាល់ខ្លួន', nameEn: 'Health & Personal Care', imageUrl: '/src/assets/images/cat_beauty_skincare_1797355233693.jpg' },
  { slug: 'home-living', nameKm: 'គេហដ្ឋាន និងការរស់នៅ', nameEn: 'Home & Living', imageUrl: '/src/assets/images/hero_cambodia_marketplace_1797355232011.jpg' },
  { slug: 'furniture', nameKm: 'គ្រឿងសង្ហារិម', nameEn: 'Furniture', imageUrl: '/src/assets/images/hero_cambodia_marketplace_1797355232011.jpg' },
  { slug: 'kitchen-appliances', nameKm: 'ផ្ទះបាយ និងឧបករណ៍ប្រើប្រាស់', nameEn: 'Kitchen & Appliances', imageUrl: '/src/assets/images/cat_home_kitchen_1797355233781.jpg' },
  { slug: 'sports-fitness', nameKm: 'កីឡា និងសុខភាពកាយ', nameEn: 'Sports & Fitness', imageUrl: '/src/assets/images/cat_outdoor_sports_1797355231679.jpg' },
  { slug: 'outdoor-fishing', nameKm: 'ក្រៅផ្ទះ និងស្ទូចត្រី', nameEn: 'Outdoor & Fishing', imageUrl: '/src/assets/images/cat_outdoor_sports_1797355231679.jpg' },
  { slug: 'automotive-accessories', nameKm: 'រថយន្ត ម៉ូតូ និងគ្រឿងបន្លាស់', nameEn: 'Automotive & Accessories', imageUrl: '' },
  { slug: 'books-stationery', nameKm: 'សៀវភៅ និងសម្ភារៈសិក្សា', nameEn: 'Books & Stationery', imageUrl: '' },
  { slug: 'toys-baby-products', nameKm: 'ប្រដាប់ក្មេងលេង និងទារក', nameEn: 'Toys & Baby Products', imageUrl: '' },
  { slug: 'food-beverages', nameKm: 'អាហារ និងភេសជ្ជៈ', nameEn: 'Food & Beverages', imageUrl: '/src/assets/images/cat_home_kitchen_1797355233781.jpg' },
  { slug: 'gaming-entertainment', nameKm: 'ហ្គេម និងការកម្សាន្ត', nameEn: 'Gaming & Entertainment', imageUrl: '/src/assets/images/cat_electronics_tech_1797355233424.jpg' },
  { slug: 'jewelry-watches', nameKm: 'គ្រឿងអលង្ការ និងនាឡិកា', nameEn: 'Jewelry & Watches', imageUrl: '/src/assets/images/cat_fashion_apparel_1797355232442.jpg' },
  { slug: 'office-supplies', nameKm: 'សម្ភារៈការិយាល័យ', nameEn: 'Office Supplies', imageUrl: '' },
  { slug: 'other-products', nameKm: 'ផលិតផលផ្សេងៗ', nameEn: 'Other Products', imageUrl: '' },
];

async function runSeed(): Promise<void> {
  // 1. Ensure Roles & Permissions exist
  const roleMap = new Map<string, number>();
  for (const r of ROLE_DEFS) {
    const [inserted] = await db
      .insert(roles)
      .values(r)
      .onConflictDoUpdate({ target: roles.code, set: { name: r.name } })
      .returning();
    roleMap.set(r.code, inserted.id);
  }

  const permMap = new Map<string, number>();
  for (const code of PERM_DEFS) {
    const [inserted] = await db
      .insert(permissions)
      .values({ code, description: code.replace(':', ' ') })
      .onConflictDoUpdate({ target: permissions.code, set: { code } })
      .returning();
    permMap.set(code, inserted.id);
  }

  for (const [roleCode, permCodes] of Object.entries(ROLE_PERM_MAP)) {
    const roleId = roleMap.get(roleCode);
    if (!roleId) continue;
    for (const pCode of permCodes) {
      const permId = permMap.get(pCode);
      if (!permId) continue;
      await db.insert(rolePermissions).values({ roleId, permissionId: permId }).onConflictDoNothing();
    }
  }

  // 2. Check if categories & products already seeded
  const [{ value: catCount }] = await db.select({ value: count() }).from(categories);
  if (catCount > 0) {
    return;
  }

  const catMap = new Map<string, number>();
  for (let i = 0; i < CATEGORY_DEFS.length; i++) {
    const c = CATEGORY_DEFS[i];
    const [inserted] = await db
      .insert(categories)
      .values({
        slug: c.slug,
        nameKm: c.nameKm,
        nameEn: c.nameEn,
        descriptionKm: `ទិញទំនិញប្រភេទ ${c.nameKm} គុណភាពខ្ពស់នៅកម្ពុជា`,
        descriptionEn: `Curated ${c.nameEn} delivered across all 25 provinces of Cambodia`,
        imageUrl: c.imageUrl,
        sortOrder: i + 1,
        isActive: true,
      })
      .returning();
    catMap.set(c.slug, inserted.id);
  }

  const brandDefs = [
    { slug: 'angkor-craft', name: 'Angkor Craft', country: 'Cambodia' },
    { slug: 'kampot-botanicals', name: 'Kampot Botanicals', country: 'Cambodia' },
    { slug: 'mekong-audio', name: 'Mekong Studio', country: 'Cambodia' },
    { slug: 'sony', name: 'Sony', country: 'Japan' },
    { slug: 'apple', name: 'Apple', country: 'USA' },
    { slug: 'terra-gear', name: 'Terra Outdoor', country: 'Singapore' },
    { slug: 'phnom-roast', name: 'Phnom Roasters', country: 'Cambodia' },
    { slug: 'koh-silk', name: 'Koh Dach Silk', country: 'Cambodia' },
  ];

  const brandMap = new Map<string, number>();
  for (const b of brandDefs) {
    const [inserted] = await db.insert(brands).values(b).returning();
    brandMap.set(b.slug, inserted.id);
  }

  const productSeeds = [
    {
      sku: 'AM-ELEC-001',
      slug: 'sony-wh1000xm5-wireless-anc',
      categorySlug: 'electronics-technology',
      brandSlug: 'sony',
      nameKm: 'កាសឥតខ្សែ Sony WH-1000XM5 កាត់បន្ថយសំឡេងរំខាន',
      nameEn: 'Sony WH-1000XM5 Wireless Noise-Canceling Headphones',
      descriptionKm: 'កាសប៊្លូធូសលំដាប់កំពូលជាមួយមុខងារកាត់បន្ថយសំឡេងរំខានឆ្លាតវៃ និងថ្មប្រើបាន ៣០ ម៉ោង។',
      descriptionEn: 'Flagship studio-grade active noise cancellation with 30-hour battery life, multipoint Bluetooth 5.2, and crystal-clear call microphones.',
      priceKhr: 1394000,
      compareAtKhr: 1599000,
      discountPercent: 13,
      stockQty: 18,
      lowStockThreshold: 5,
      soldCount: 142,
      ratingAvg: '4.9',
      reviewCount: 38,
      isFeatured: true,
      isTrending: true,
      isFlashSale: true,
      image: '/src/assets/images/cat_electronics_tech_1797355233424.jpg',
      specs: { Driver: '30mm Carbon Fiber', Battery: '30 Hours (ANC On)', Charging: 'USB-C PD Fast Charge', Warranty: '1 Year Official Cambodia' },
      variants: [
        { sku: 'AM-ELEC-001-BLK', labelKm: 'ពណ៌ខ្មៅ Matte', labelEn: 'Matte Black', delta: 0, stock: 12 },
        { sku: 'AM-ELEC-001-SLV', labelKm: 'ពណ៌ប្រាក់', labelEn: 'Platinum Silver', delta: 20500, stock: 6 },
      ],
    },
    {
      sku: 'AM-COMP-002',
      slug: 'macbook-air-m3-13-phnom-penh',
      categorySlug: 'computers-accessories',
      brandSlug: 'apple',
      nameKm: 'កុំព្យូទ័រយួរដៃ MacBook Air M3 13-inch (256GB)',
      nameEn: 'Apple MacBook Air 13-inch M3 Chip (16GB / 256GB)',
      descriptionKm: 'កុំព្យូទ័រស្តើងស្រាល កម្លាំងខ្លាំង M3 ជាមួយអេក្រង់ Liquid Retina និងការធានាផ្លូវការ។',
      descriptionEn: 'Ultra-thin aluminum laptop powered by Apple M3 silicon, Liquid Retina display, silent fanless design, and 18-hour battery life.',
      priceKhr: 4505000,
      compareAtKhr: 4850000,
      discountPercent: 7,
      stockQty: 9,
      lowStockThreshold: 3,
      soldCount: 64,
      ratingAvg: '5.0',
      reviewCount: 22,
      isFeatured: true,
      isTrending: true,
      isFlashSale: false,
      image: '/src/assets/images/cat_electronics_tech_1797355233424.jpg',
      specs: { Chip: 'Apple M3 8-Core CPU', Memory: '16GB Unified', Storage: '256GB NVMe SSD', Keyboard: 'Backlit Magic Keyboard' },
      variants: [
        { sku: 'AM-COMP-002-SPG', labelKm: 'Space Gray · 256GB', labelEn: 'Space Gray · 256GB', delta: 0, stock: 6 },
        { sku: 'AM-COMP-002-512', labelKm: 'Midnight · 512GB', labelEn: 'Midnight · 512GB', delta: 820000, stock: 3 },
      ],
    },
    {
      sku: 'AM-HOME-003',
      slug: 'angkor-teak-living-side-table',
      categorySlug: 'furniture',
      brandSlug: 'angkor-craft',
      nameKm: 'តុឈើទាកធម្មជាតិ រចនាបថសម័យទំនើប',
      nameEn: 'Handcrafted Cambodian Teak Minimalist Console Table',
      descriptionKm: 'ផលិតពីឈើទាកស្ងួតគុណភាពខ្ពស់ដោយជាងឈើខ្មែរ ស័ក្តិសមសម្រាប់បន្ទប់ទទួលភ្ញៀវទំនើប។',
      descriptionEn: 'Solid sustainably sourced Cambodian teak low console with seamless waterfall joinery and natural matte oil finish.',
      priceKhr: 984000,
      compareAtKhr: 1150000,
      discountPercent: 14,
      stockQty: 7,
      lowStockThreshold: 3,
      soldCount: 41,
      ratingAvg: '4.9',
      reviewCount: 15,
      isFeatured: true,
      isTrending: false,
      isFlashSale: false,
      image: '/src/assets/images/hero_cambodia_marketplace_1797355232011.jpg',
      specs: { Material: 'Solid Cambodian Teak', Dimensions: '110 × 40 × 38 cm', Finish: 'Natural Tung Oil', Origin: 'Phnom Penh Workshop' },
      variants: [
        { sku: 'AM-HOME-003-NAT', labelKm: 'ពណ៌ឈើធម្មជាតិ', labelEn: 'Natural Teak', delta: 0, stock: 7 },
      ],
    },
    {
      sku: 'AM-FASH-004',
      slug: 'koh-dach-organic-linen-overshirt',
      categorySlug: 'fashion-clothing',
      brandSlug: 'koh-silk',
      nameKm: 'អាវក្រៅក្រណាត់ទេសឯកធម្មជាតិ និងកាបូបស្បែក',
      nameEn: 'Tailored Organic Linen Overshirt — Sand Stone',
      descriptionKm: 'ក្រណាត់លីនីនធម្មជាតិត្រជាក់ស្រួលពាក់ ស័ក្តិសមនឹងអាកាសធាតុត្រូពិចនៅកម្ពុជា។',
      descriptionEn: 'Breathable heavyweight European-weave organic linen cut for tropical Phnom Penh weather with corozo nut buttons.',
      priceKhr: 184500,
      compareAtKhr: 225500,
      discountPercent: 18,
      stockQty: 34,
      lowStockThreshold: 8,
      soldCount: 118,
      ratingAvg: '4.8',
      reviewCount: 29,
      isFeatured: true,
      isTrending: true,
      isFlashSale: true,
      image: '/src/assets/images/cat_fashion_apparel_1797355232442.jpg',
      specs: { Fabric: '100% Organic Linen (220 GSM)', Fit: 'Relaxed Tailored', Care: 'Gentle Cold Wash', Origin: 'Crafted in Cambodia' },
      variants: [
        { sku: 'AM-FASH-004-M', labelKm: 'ទំហំ M', labelEn: 'Size M', delta: 0, stock: 14 },
        { sku: 'AM-FASH-004-L', labelKm: 'ទំហំ L', labelEn: 'Size L', delta: 0, stock: 12 },
        { sku: 'AM-FASH-004-XL', labelKm: 'ទំហំ XL', labelEn: 'Size XL', delta: 0, stock: 8 },
      ],
    },
    {
      sku: 'AM-SHOE-005',
      slug: 'heritage-vegetable-leather-crossbody',
      categorySlug: 'shoes-bags',
      brandSlug: 'angkor-craft',
      nameKm: 'កាបូបស្ពាយចំហៀងស្បែកគោសុទ្ធ និងគ្រឿងស្ពាន់',
      nameEn: 'Full-Grain Vegetable-Tanned Leather Satchel Bag',
      descriptionKm: 'កាបូបស្បែកគោសុទ្ធដេរដោយដៃជាមួយខ្សែដកដាក់ងាយស្រួល។',
      descriptionEn: 'Structured saddle-stitched crossbody satchel in full-grain chestnut leather with solid brass buckle hardware.',
      priceKhr: 492000,
      compareAtKhr: 574000,
      discountPercent: 14,
      stockQty: 4,
      lowStockThreshold: 5,
      soldCount: 53,
      ratingAvg: '4.9',
      reviewCount: 19,
      isFeatured: false,
      isTrending: true,
      isFlashSale: false,
      image: '/src/assets/images/cat_fashion_apparel_1797355232442.jpg',
      specs: { Material: 'Full-Grain Leather', Hardware: 'Solid Antique Brass', Capacity: 'Fits 11-inch Tablet', Strap: 'Adjustable 105-130cm' },
      variants: [
        { sku: 'AM-SHOE-005-BRN', labelKm: 'ពណ៌ត្នោតចាស់', labelEn: 'Chestnut Brown', delta: 0, stock: 4 },
      ],
    },
    {
      sku: 'AM-KITC-006',
      slug: 'precision-compact-espresso-station',
      categorySlug: 'kitchen-appliances',
      brandSlug: 'phnom-roast',
      nameKm: 'ម៉ាស៊ីនឆុងកាហ្វេ Espresso ទំនើប (15-Bar)',
      nameEn: 'Precision Compact Espresso Maker & Ceramic Dripper Set',
      descriptionKm: 'ម៉ាស៊ីនឆុងកាហ្វេសម្ពាធ ១៥ បារ ជាមួយកំសៀវសេរ៉ាមិច សម្រាប់កាហ្វេរសជាតិដើមនៅផ្ទះ។',
      descriptionEn: '15-bar PID temperature-controlled espresso brewer paired with a matte stoneware pour-over carafe for home baristas.',
      priceKhr: 1189000,
      compareAtKhr: 1353000,
      discountPercent: 12,
      stockQty: 11,
      lowStockThreshold: 4,
      soldCount: 87,
      ratingAvg: '4.8',
      reviewCount: 31,
      isFeatured: true,
      isTrending: true,
      isFlashSale: false,
      image: '/src/assets/images/cat_home_kitchen_1797355233781.jpg',
      specs: { Pressure: '15-Bar Italian Pump', Voltage: '220V-240V / 50Hz (Cambodia Grid)', Tank: '1.2L Removable', Material: 'Matte Anodized Aluminum' },
      variants: [
        { sku: 'AM-KITC-006-BLK', labelKm: 'ខ្មៅ Matte + សេរ៉ាមិច', labelEn: 'Matte Black + Carafe', delta: 0, stock: 11 },
      ],
    },
    {
      sku: 'AM-BEAU-007',
      slug: 'kampot-botanical-restorative-serum',
      categorySlug: 'beauty-skincare',
      brandSlug: 'kampot-botanicals',
      nameKm: 'សេរ៉ូមថែរក្សាស្បែកមុខ និងក្រែមផ្តល់សំណើមធម្មជាតិ',
      nameEn: 'Kampot Botanical Restorative Serum & Hydration Cream Duo',
      descriptionKm: 'ផលិតពីសារធាតុផ្សំធម្មជាតិ ជួយផ្តល់សំណើម និងការពារស្បែកពីពន្លឺថ្ងៃ និងធូលីដី។',
      descriptionEn: 'Cold-pressed botanical niacinamide serum paired with a lightweight ceramide barrier cream formulated for humid climates.',
      priceKhr: 147600,
      compareAtKhr: 184500,
      discountPercent: 20,
      stockQty: 42,
      lowStockThreshold: 10,
      soldCount: 215,
      ratingAvg: '4.9',
      reviewCount: 64,
      isFeatured: true,
      isTrending: true,
      isFlashSale: true,
      image: '/src/assets/images/cat_beauty_skincare_1797355233693.jpg',
      specs: { Volume: '30ml Serum + 50ml Cream', Formula: 'Paraben & Fragrance Free', Origin: 'Formulated for Southeast Asia', ShelfLife: '24 Months' },
      variants: [
        { sku: 'AM-BEAU-007-DUO', labelKm: 'ឈុត ២ មុខ (30ml + 50ml)', labelEn: 'Complete Duo Set', delta: 0, stock: 42 },
      ],
    },
    {
      sku: 'AM-OUTD-008',
      slug: 'terra-waterproof-rolltop-daypack',
      categorySlug: 'outdoor-fishing',
      brandSlug: 'terra-gear',
      nameKm: 'កាបូបស្ពាយការពារទឹក 28L និងដបទឹករក្សាកម្ដៅ',
      nameEn: 'Terra 28L Waterproof Rolltop Daypack & Insulated Flask',
      descriptionKm: 'ស័ក្តិសមសម្រាប់ការធ្វើដំណើរឡើងភ្នំ និងរដូវវស្សានៅកម្ពុជា ការពារទឹក ១០០%។',
      descriptionEn: 'Weather-sealed 500D Cordura rolltop pack with padded 16-inch laptop sleeve and double-wall vacuum stainless flask.',
      priceKhr: 319800,
      compareAtKhr: 369000,
      discountPercent: 13,
      stockQty: 26,
      lowStockThreshold: 6,
      soldCount: 94,
      ratingAvg: '4.8',
      reviewCount: 27,
      isFeatured: true,
      isTrending: false,
      isFlashSale: true,
      image: '/src/assets/images/cat_outdoor_sports_1797355231679.jpg',
      specs: { Capacity: '28 Liters + 946ml Flask', Waterproof: 'IPX5 Sealed Seams', Weight: '980g', LaptopSleeve: 'Up to 16-inch' },
      variants: [
        { sku: 'AM-OUTD-008-CHR', labelKm: 'ប្រផេះចាស់ + ដបខ្មៅ', labelEn: 'Charcoal + Matte Flask', delta: 0, stock: 26 },
      ],
    },
    {
      sku: 'AM-SPRT-009',
      slug: 'terra-trail-runner-pro-shoes',
      categorySlug: 'sports-fitness',
      brandSlug: 'terra-gear',
      nameKm: 'ស្បែកជើងរត់កីឡា Trail Grip Pro',
      nameEn: 'Terra Trail Grip Pro Cushion Running Shoes',
      descriptionKm: 'ស្បែកជើងរត់ទម្ងន់ស្រាល ទ្រាប់ជើងទន់ និងការពារការរអិលបានល្អ។',
      descriptionEn: 'High-stack nitrogen-infused midsole with Vibram-inspired multi-directional lugs for Phnom Penh park runs and Kulen trails.',
      priceKhr: 451000,
      compareAtKhr: 533000,
      discountPercent: 15,
      stockQty: 0,
      lowStockThreshold: 5,
      soldCount: 78,
      ratingAvg: '4.7',
      reviewCount: 18,
      isFeatured: false,
      isTrending: true,
      isFlashSale: false,
      image: '/src/assets/images/cat_outdoor_sports_1797355231679.jpg',
      specs: { Weight: '258g (EU 42)', Drop: '5mm', Outsole: 'High-Traction Lug Rubber', Upper: 'Breathable Engineered Mesh' },
      variants: [
        { sku: 'AM-SPRT-009-42', labelKm: 'EU 42', labelEn: 'EU 42', delta: 0, stock: 0 },
        { sku: 'AM-SPRT-009-43', labelKm: 'EU 43', labelEn: 'EU 43', delta: 0, stock: 0 },
      ],
    },
    {
      sku: 'AM-MOBL-010',
      slug: 'pixel-9-pro-cambodia-edition',
      categorySlug: 'mobile-phones-tablets',
      brandSlug: 'mekong-audio',
      nameKm: 'ស្មាតហ្វូន 5G Flagship 256GB (កាមេរ៉ា 50MP)',
      nameEn: 'Flagship 5G Smartphone 256GB — Obsidian Black',
      descriptionKm: 'ស្មាតហ្វូនកាមេរ៉ាអាជីព អេក្រង់ 120Hz OLED និងការប្រើប្រាស់ Dual SIM ពេញលេញនៅកម្ពុជា។',
      descriptionEn: 'Unlocked global 5G flagship compatible with Smart, Cellcard, and Metfone LTE/5G bands, 120Hz LTPO display, 50MP triple camera.',
      priceKhr: 3649000,
      compareAtKhr: 3990000,
      discountPercent: 9,
      stockQty: 14,
      lowStockThreshold: 4,
      soldCount: 59,
      ratingAvg: '4.9',
      reviewCount: 24,
      isFeatured: true,
      isTrending: true,
      isFlashSale: false,
      image: '/src/assets/images/cat_electronics_tech_1797355233424.jpg',
      specs: { Display: '6.3" 120Hz LTPO OLED', Storage: '256GB UFS 3.1', SIM: 'Physical Nano + eSIM', Battery: '4700mAh Fast Charge' },
      variants: [
        { sku: 'AM-MOBL-010-256', labelKm: '256GB · ខ្មៅ Obsidian', labelEn: '256GB · Obsidian', delta: 0, stock: 14 },
      ],
    },
    {
      sku: 'AM-FOOD-011',
      slug: 'mondulkiri-single-origin-arabica-1kg',
      categorySlug: 'food-beverages',
      brandSlug: 'phnom-roast',
      nameKm: 'គ្រាប់កាហ្វេអារ៉ាប៊ីកា មណ្ឌលគិរី លីងថ្មីៗ (1kg)',
      nameEn: 'Mondulkiri Highland Single-Origin Specialty Coffee (1kg)',
      descriptionKm: 'គ្រាប់កាហ្វេដាំនៅតំបន់ខ្ពង់រាបមណ្ឌលគិរី ក្លិនឈ្ងុយសូកូឡា និងគ្រាប់អាល់ម៉ុន។',
      descriptionEn: 'Washed high-altitude Arabica roasted weekly in Phnom Penh. Tasting notes of dark cacao, roasted almond, and palm sugar.',
      priceKhr: 98400,
      compareAtKhr: 114800,
      discountPercent: 14,
      stockQty: 65,
      lowStockThreshold: 12,
      soldCount: 310,
      ratingAvg: '5.0',
      reviewCount: 92,
      isFeatured: false,
      isTrending: true,
      isFlashSale: false,
      image: '/src/assets/images/cat_home_kitchen_1797355233781.jpg',
      specs: { Origin: 'Sen Monorom, Mondulkiri', Altitude: '1,100m', Roast: 'Medium-Omni', NetWeight: '1,000g Valve Bag' },
      variants: [
        { sku: 'AM-FOOD-011-WB', labelKm: 'គ្រាប់មូល Whole Bean', labelEn: 'Whole Bean', delta: 0, stock: 45 },
        { sku: 'AM-FOOD-011-ESP', labelKm: 'កិនម៉ដ្ឋ Espresso', labelEn: 'Espresso Grind', delta: 0, stock: 20 },
      ],
    },
    {
      sku: 'AM-HOME-012',
      slug: 'koh-dach-handwoven-golden-silk-runner',
      categorySlug: 'home-living',
      brandSlug: 'koh-silk',
      nameKm: 'កន្សែងសូត្រមាសកោះដាច់ ត្បាញដោយដៃ',
      nameEn: 'Koh Dach Handwoven Golden Mulberry Silk Table Runner',
      descriptionKm: 'សូត្រខ្មែរសុទ្ធត្បាញដោយសិប្បករកោះដាច់ សម្រាប់តុបតែងផ្ទះ និងជាកាដូប្រណីត។',
      descriptionEn: 'Authentic Cambodian golden silk woven on traditional wooden looms on Koh Dach island with natural botanical dyes.',
      priceKhr: 246000,
      compareAtKhr: null,
      discountPercent: 0,
      stockQty: 16,
      lowStockThreshold: 5,
      soldCount: 47,
      ratingAvg: '5.0',
      reviewCount: 16,
      isFeatured: true,
      isTrending: false,
      isFlashSale: false,
      image: '/src/assets/images/hero_cambodia_marketplace_1797355232011.jpg',
      specs: { Material: '100% Cambodian Golden Silk', Size: '200 × 45 cm', ArtisanOrigin: 'Koh Dach, Kandal', Packaging: 'Gift Box Included' },
      variants: [
        { sku: 'AM-HOME-012-GLD', labelKm: 'ពណ៌មាសធម្មជាតិ', labelEn: 'Heritage Gold', delta: 0, stock: 16 },
      ],
    },
  ];

  for (const p of productSeeds) {
    const specsRecord: Record<string, string> = Object.fromEntries(
      Object.entries(p.specs).map(([k, v]) => [k, String(v)]),
    );
    const [inserted] = await db
      .insert(products)
      .values({
        sku: p.sku,
        slug: p.slug,
        categoryId: catMap.get(p.categorySlug)!,
        brandId: brandMap.get(p.brandSlug)!,
        nameKm: p.nameKm,
        nameEn: p.nameEn,
        descriptionKm: p.descriptionKm,
        descriptionEn: p.descriptionEn,
        priceKhr: p.priceKhr,
        compareAtKhr: p.compareAtKhr,
        discountPercent: p.discountPercent,
        stockQty: p.stockQty,
        lowStockThreshold: p.lowStockThreshold,
        soldCount: p.soldCount,
        ratingAvg: p.ratingAvg,
        reviewCount: p.reviewCount,
        isFeatured: p.isFeatured,
        isTrending: p.isTrending,
        isFlashSale: p.isFlashSale,
        isActive: true,
        approvalStatus: 'APPROVED',
        specsJson: specsRecord,
      })
      .returning();

    await db.insert(productImages).values({
      productId: inserted.id,
      url: p.image,
      altText: p.nameEn,
      sortOrder: 0,
      isPrimary: true,
    });

    for (const v of p.variants) {
      await db.insert(productVariants).values({
        productId: inserted.id,
        sku: v.sku,
        labelKm: v.labelKm,
        labelEn: v.labelEn,
        priceDeltaKhr: v.delta,
        stockQty: v.stock,
        attributesJson: { variant: v.labelEn },
      });
    }
  }

  // 3. Seed Coupons
  await db
    .insert(coupons)
    .values([
      { code: 'ANGKOR10', discountType: 'PERCENT', discountValue: 10, minOrderKhr: 100000, maxUses: 500, isActive: true },
      { code: 'PHNOM8000', discountType: 'FIXED_KHR', discountValue: 8000, minOrderKhr: 80000, maxUses: 500, isActive: true },
    ])
    .onConflictDoNothing();

  // 4. Seed System Settings
  await db
    .insert(systemSettings)
    .values([
      {
        key: 'store_info',
        valueJson: {
          storeName: 'AngkorMart Cambodia',
          storeNameKm: 'អង្គរម៉ាត កម្ពុជា',
          supportEmail: 'support@angkormart.kh',
          supportPhone: '+855 23 998 400',
          address: 'No. 42 Preah Norodom Blvd, Sangkat Phsar Thmei 3, Khan Daun Penh, Phnom Penh',
          exchangeRateKhrPerUsd: 4100,
          maintenanceMode: false,
        },
      },
      {
        key: 'delivery_settings',
        valueJson: {
          phnomPenhFeeKhr: 6000,
          provinceFeeKhr: 10000,
          expressPhnomPenhFeeKhr: 12000,
          freeDeliveryThresholdKhr: 400000,
        },
      },
      {
        key: 'bakong_merchant',
        valueJson: {
          bakongAccountId: process.env['BAKONG_ACCOUNT_ID'] || 'angkormart@aclb',
          merchantName: process.env['BAKONG_MERCHANT_NAME'] || 'AngkorMart Cambodia',
          merchantCity: process.env['BAKONG_MERCHANT_CITY'] || 'Phnom Penh',
          merchantId: process.env['BAKONG_MERCHANT_ID'] || 'AMKH0001',
          acquiringBank: process.env['BAKONG_ACQUIRING_BANK'] || 'ACLEDA Bank Plc.',
          qrExpiryMinutes: 15,
        },
      },
    ])
    .onConflictDoNothing();
}
