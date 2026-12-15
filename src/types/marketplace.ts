export type Language = 'km' | 'en';
export type Currency = 'KHR' | 'USD';

export interface Category {
  id: number;
  slug: string;
  nameKm: string;
  nameEn: string;
  descriptionKm: string;
  descriptionEn: string;
  parentId: number | null;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export interface Brand {
  id: number;
  slug: string;
  name: string;
  country: string;
  isActive: boolean;
}

export interface ProductImage {
  id: number;
  productId: number;
  url: string;
  altText: string;
  sortOrder: number;
  isPrimary: boolean;
}

export interface ProductVariant {
  id: number;
  productId: number;
  sku: string;
  labelKm: string;
  labelEn: string;
  priceDeltaKhr: number;
  stockQty: number;
  attributesJson: Record<string, string>;
}

export interface ProductReview {
  id: number;
  rating: number;
  title: string;
  comment: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
  authorName: string;
}

export interface Product {
  id: number;
  sku: string;
  slug: string;
  categoryId: number;
  brandId: number | null;
  nameKm: string;
  nameEn: string;
  descriptionKm: string;
  descriptionEn: string;
  priceKhr: number;
  compareAtKhr: number | null;
  discountPercent: number;
  stockQty: number;
  lowStockThreshold: number;
  soldCount: number;
  ratingAvg: string;
  reviewCount: number;
  isFeatured: boolean;
  isTrending: boolean;
  isFlashSale: boolean;
  isActive: boolean;
  approvalStatus: string;
  specsJson: Record<string, string>;
  category?: Category | null;
  brand?: Brand | null;
  images: ProductImage[];
  variants: ProductVariant[];
  reviews?: ProductReview[];
}

export interface CartItem {
  id: number;
  productId: number;
  slug: string;
  sku: string;
  nameKm: string;
  nameEn: string;
  variantId: number | null;
  variantLabelEn: string;
  variantLabelKm: string;
  unitPriceKhr: number;
  quantity: number;
  selected: boolean;
  stockQty: number;
  imageUrl: string;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  avatarUrl: string;
  preferredLanguage: string;
  preferredCurrency: string;
  status: string;
}

export interface Address {
  id: number;
  label: string;
  fullName: string;
  phone: string;
  province: string;
  district: string;
  commune: string;
  village: string;
  streetAddress: string;
  deliveryInstructions: string;
  isDefault: boolean;
}

export interface OrderItem {
  id: number;
  productId: number | null;
  productNameKm: string;
  productNameEn: string;
  variantLabel: string;
  sku: string;
  unitPriceKhr: number;
  quantity: number;
  lineTotalKhr: number;
}

export interface OrderHistoryEntry {
  id: number;
  previousStatus: string | null;
  newStatus: string;
  changedByName: string;
  reason: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: number;
  orderId: number;
  orderNumber?: string;
  customerName?: string;
  paymentRef: string;
  method: string;
  amountKhr: number;
  currency: string;
  khqrString: string;
  khqrMd5: string;
  qrSvgDataUrl?: string;
  merchantName: string;
  merchantAccount: string;
  acquiringBank?: string;
  status: 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUNDED';
  bakongTxHash: string | null;
  bakongFromAccount: string | null;
  verificationNote: string;
  expiresAt: string;
  verifiedAt: string | null;
  createdAt: string;
}

export interface Order {
  id: number;
  orderNumber: string;
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  status: string;
  subtotalKhr: number;
  discountKhr: number;
  deliveryFeeKhr: number;
  totalKhr: number;
  couponCode: string | null;
  shippingMethod: string;
  shippingAddressJson: {
    fullName: string;
    phone: string;
    email?: string;
    province: string;
    district: string;
    commune?: string;
    village?: string;
    streetAddress: string;
    deliveryInstructions?: string;
  };
  customerNote: string;
  createdAt: string;
  items?: OrderItem[];
  history?: OrderHistoryEntry[];
  payment?: PaymentRecord | null;
}
