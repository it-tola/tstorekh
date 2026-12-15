import type { Currency, Language } from '../types/marketplace.ts';

export const KHR_PER_USD = 4100;

export function formatKhr(amountKhr: number): string {
  return `${Math.round(amountKhr).toLocaleString('en-US')} ៛`;
}

export function formatUsd(amountKhr: number): string {
  const usd = amountKhr / KHR_PER_USD;
  return `$${usd.toFixed(2)}`;
}

export function formatDualPrice(amountKhr: number, primaryCurrency: Currency): { primary: string; secondary: string } {
  if (primaryCurrency === 'USD') {
    return { primary: formatUsd(amountKhr), secondary: formatKhr(amountKhr) };
  }
  return { primary: formatKhr(amountKhr), secondary: formatUsd(amountKhr) };
}

export const CAMBODIA_PROVINCES = [
  'Phnom Penh (ភ្នំពេញ)',
  'Siem Reap (សៀមរាប)',
  'Preah Sihanouk (ព្រះសីហនុ)',
  'Battambang (បាត់ដំបង)',
  'Kandal (កណ្តាល)',
  'Kampong Cham (កំពង់ចាម)',
  'Kampot (កំពត)',
  'Kep (កែប)',
  'Banteay Meanchey (បន្ទាយមានជ័យ)',
  'Kampong Chhnang (កំពង់ឆ្នាំង)',
  'Kampong Speu (កំពង់ស្ពឺ)',
  'Kampong Thom (កំពង់ធំ)',
  'Koh Kong (កោះកុង)',
  'Kratie (ក្រចេះ)',
  'Mondulkiri (មណ្ឌលគិរី)',
  'Oddar Meanchey (ឧត្តរមានជ័យ)',
  'Pailin (ប៉ៃលិន)',
  'Preah Vihear (ព្រះវិហារ)',
  'Prey Veng (ព្រៃវែង)',
  'Pursat (ពោធិ៍សាត់)',
  'Ratanakiri (រតនគិរី)',
  'Stung Treng (ស្ទឹងត្រែង)',
  'Svay Rieng (ស្វាយរៀង)',
  'Takeo (តាកែវ)',
  'Tboung Khmum (ត្បូងឃ្មុំ)',
];

const DICT = {
  km: {
    brand: 'AngkorMart',
    navHome: 'ទំព័រដើម',
    navCatalog: 'ទំនិញទាំងអស់',
    navCategories: 'ប្រភេទទំនិញ',
    navTrack: 'តាមដានការបញ្ជាទិញ',
    navAccount: 'គណនី',
    navAdmin: 'ផ្ទាំងគ្រប់គ្រង',
    cart: 'កន្ត្រក',
    signIn: 'ចូលគណនី',
    signOut: 'ចាកចេញ',
    searchPlaceholder: 'ស្វែងរកផលិតផល ម៉ាក ឬ SKU...',
    heroTitle: 'ផ្សារទំនើបអនឡាញកម្ពុជា សម្រាប់ជីវិតប្រចាំថ្ងៃ',
    heroSubtitle: 'ទិញផលិតផលគ្រប់ប្រភេទជាមួយតម្លៃជាប្រាក់រៀល និងដុល្លារ ព្រមទាំងការទូទាត់តាម Bakong KHQR ប្រកបដោយសុវត្ថិភាព។',
    shopNow: 'ស្វែងរកទំនិញ',
    exploreCategories: 'មើលប្រភេទទំនិញ',
    featuredTitle: 'ផលិតផលលេចធ្លោ',
    trendingTitle: 'កំពុងពេញនិយម',
    flashSaleTitle: 'បញ្ចុះតម្លៃពិសេស',
    addToCart: 'បន្ថែមទៅកន្ត្រក',
    buyNow: 'ទិញឥឡូវនេះ',
    outOfStock: 'អស់ពីស្តុក',
    inStock: 'មានក្នុងស្តុក',
    checkout: 'បន្តទៅការទូទាត់',
    khqrTitle: 'ទូទាត់តាម Bakong KHQR',
    verifyPayment: 'ផ្ទៀងផ្ទាត់ការទូទាត់',
    cancelPayment: 'បោះបង់ការទូទាត់',
    orderTracking: 'តាមដានស្ថានភាពការបញ្ជាទិញ',
    subtotal: 'សរុបបណ្តោះអាសន្ន',
    deliveryFee: 'ថ្លៃដឹកជញ្ជូន',
    discount: 'បញ្ចុះតម្លៃ',
    total: 'ទឹកប្រាក់ត្រូវបង់សរុប',
  },
  en: {
    brand: 'AngkorMart',
    navHome: 'Home',
    navCatalog: 'Catalog',
    navCategories: 'Categories',
    navTrack: 'Track Order',
    navAccount: 'Account',
    navAdmin: 'Admin Console',
    cart: 'Bag',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    searchPlaceholder: 'Search products, brands, or SKU...',
    heroTitle: 'Cambodia’s Universal Marketplace for Modern Living',
    heroSubtitle: 'Shop 20 curated categories in KHR & USD with nationwide provincial delivery and official Bakong KHQR settlement.',
    shopNow: 'Browse Catalog',
    exploreCategories: 'Explore Categories',
    featuredTitle: 'Featured Collection',
    trendingTitle: 'Trending Now',
    flashSaleTitle: 'Flash Offers',
    addToCart: 'Add to Bag',
    buyNow: 'Buy Now',
    outOfStock: 'Out of Stock',
    inStock: 'In Stock',
    checkout: 'Proceed to Checkout',
    khqrTitle: 'Pay with Bakong KHQR',
    verifyPayment: 'Verify Payment Status',
    cancelPayment: 'Cancel Payment',
    orderTracking: 'Order Tracking Timeline',
    subtotal: 'Subtotal',
    deliveryFee: 'Delivery Fee',
    discount: 'Discount',
    total: 'Total Amount',
  },
} as const;

export function t(lang: Language, key: keyof typeof DICT.en): string {
  return DICT[lang][key] || DICT.en[key];
}

export function getGuestToken(): string {
  const key = 'angkormart_guest_token';
  let token = localStorage.getItem(key);
  if (!token) {
    token = `gst_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
    localStorage.setItem(key, token);
  }
  return token;
}
