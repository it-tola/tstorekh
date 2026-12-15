import React, { useEffect, useState } from 'react';
import { ArrowLeft, Heart, Minus, Package, Plus, ShieldCheck, ShoppingBag, Star, Truck, ZoomIn } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { formatDualPrice, t } from '../../lib/i18n.ts';
import type { Product } from '../../types/marketplace.ts';
import { ProductCard } from './ProductCard.tsx';

export function ProductDetailPage({ slug }: { slug: string }) {
  const { lang, currency, firebaseUser, loginWithGoogle, navigate, addToCart, recordRecentlyViewed, notify } =
    useMarketplace();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [loading, setLoading] = useState(true);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadProduct = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/products/${encodeURIComponent(slug)}`);
      if (!res.ok) {
        setProduct(null);
        return;
      }
      const data = (await res.json()) as { product: Product };
      setProduct(data.product);
      setSelectedVariantId(data.product.variants?.[0]?.id ?? null);
      recordRecentlyViewed(data.product);

      if (data.product.category?.slug) {
        const relRes = await fetch(`/api/v1/products?category=${encodeURIComponent(data.product.category.slug)}&limit=4`);
        if (relRes.ok) {
          const relData = (await relRes.json()) as { products: Product[] };
          setRelated((relData.products || []).filter((p) => p.id !== data.product.id).slice(0, 3));
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProduct();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12">
        <div className="h-96 bg-white border border-[#E5E5E0] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <p className="text-lg font-semibold text-neutral-900">Product not found</p>
        <button type="button" onClick={() => navigate('/shop')} className="px-4 py-2 text-sm bg-green-600 text-white rounded-lg">
          Back to Catalog
        </button>
      </div>
    );
  }

  const activeVariant = product.variants?.find((v) => v.id === selectedVariantId) || null;
  const effectivePrice = product.priceKhr + (activeVariant?.priceDeltaKhr || 0);
  const effectiveStock = activeVariant ? activeVariant.stockQty : product.stockQty;
  const dual = formatDualPrice(effectivePrice, currency);
  const compareDual = product.compareAtKhr ? formatDualPrice(product.compareAtKhr, currency) : null;
  const activeImg = product.images?.[activeImageIdx]?.url || product.images?.[0]?.url || '';

  const handleToggleWishlist = async () => {
    if (!firebaseUser) {
      await loginWithGoogle();
      return;
    }
    const res = await authFetch(`/api/v1/account/wishlist/${product.id}`, { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as { wishlisted: boolean };
      notify(
        data.wishlisted
          ? lang === 'km'
            ? 'បានរក្សាទុកក្នុងបញ្ជីប្រាថ្នា'
            : 'Saved to Wishlist'
          : lang === 'km'
            ? 'បានដកចេញពីបញ្ជីប្រាថ្នា'
            : 'Removed from Wishlist',
        'success',
      );
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      await loginWithGoogle();
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await authFetch(`/api/v1/products/${product.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating: reviewRating, title: reviewTitle, comment: reviewComment }),
      });
      if (res.ok) {
        setReviewTitle('');
        setReviewComment('');
        notify(lang === 'km' ? 'អរគុណសម្រាប់ការវាយតម្លៃ!' : 'Review submitted', 'success');
        await loadProduct();
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-12">
      <button
        type="button"
        onClick={() => navigate('/shop')}
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t(lang, 'navCatalog')}</span>
      </button>

      {/* Contiguous Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Gallery + Zoom */}
        <div className="lg:col-span-7 space-y-3">
          <div
            onClick={() => setZoomed((z) => !z)}
            className="relative aspect-[4/3] bg-white border border-[#E5E5E0] rounded-2xl overflow-hidden cursor-zoom-in"
          >
            {activeImg ? (
              <img
                src={activeImg}
                alt={product.nameEn}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover transition-transform duration-300 ${zoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'}`}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-neutral-300">
                <Package className="w-16 h-16" />
              </div>
            )}
            <span className="absolute bottom-3 right-3 px-2.5 py-1.5 rounded-md bg-white/90 border border-[#E5E5E0] text-xs text-neutral-700 inline-flex items-center gap-1.5">
              <ZoomIn className="w-3.5 h-3.5" />
              {zoomed ? (lang === 'km' ? 'បង្រួម' : 'Reset Zoom') : lang === 'km' ? 'ចុចដើម្បីពង្រីក' : 'Click to Zoom'}
            </span>
          </div>

          {product.images && product.images.length > 1 && (
            <div className="flex gap-3">
              {product.images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`w-20 aspect-[4/3] rounded-lg overflow-hidden border ${activeImageIdx === idx ? 'border-green-600' : 'border-[#E5E5E0]'}`}
                >
                  <img src={img.url} alt={img.altText} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Purchase Panel */}
        <div className="lg:col-span-5 bg-white border border-[#E5E5E0] rounded-2xl p-6 sm:p-8 space-y-6 lg:sticky lg:top-28">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-neutral-500">
              {product.brand && <span>{product.brand.name}</span>}
              {product.brand && product.category && <span aria-hidden="true">·</span>}
              {product.category && <span>{lang === 'km' ? product.category.nameKm : product.category.nameEn}</span>}
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{product.sku}</span>
            </div>

            <h1 className="font-display text-2xl font-bold text-neutral-900 leading-snug">
              {lang === 'km' ? product.nameKm : product.nameEn}
            </h1>

            <div className="flex items-center gap-3 text-sm text-neutral-600">
              <span className="inline-flex items-center gap-1 font-medium text-neutral-900">
                <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                {product.ratingAvg}
              </span>
              <span aria-hidden="true">·</span>
              <span>{product.reviewCount} {lang === 'km' ? 'ការវាយតម្លៃ' : 'reviews'}</span>
              <span aria-hidden="true">·</span>
              <span>{product.soldCount} {lang === 'km' ? 'បានលក់' : 'sold'}</span>
            </div>
          </div>

          <div className="py-4 border-y border-neutral-100 space-y-1">
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-bold text-neutral-900 font-mono-num">{dual.primary}</span>
              {compareDual && (
                <span className="text-sm text-neutral-400 line-through font-mono-num">{compareDual.primary}</span>
              )}
              {product.discountPercent > 0 && (
                <span className="text-sm font-semibold text-green-600 font-mono-num">-{product.discountPercent}%</span>
              )}
            </div>
            <div className="text-sm text-neutral-500 font-mono-num">{dual.secondary}</div>
          </div>

          <p className="text-sm text-neutral-600 leading-relaxed">
            {lang === 'km' ? product.descriptionKm : product.descriptionEn}
          </p>

          {product.variants && product.variants.length > 0 && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-neutral-700">
                {lang === 'km' ? 'ជម្រើសផលិតផល' : 'Variant'}
              </label>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                      selectedVariantId === v.id
                        ? 'border-green-600 bg-green-600/5 text-green-600'
                        : 'border-[#E5E5E0] text-neutral-700 hover:border-neutral-400'
                    }`}
                  >
                    {lang === 'km' ? v.labelKm : v.labelEn}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-4">
            <div className="inline-flex items-center border border-[#E5E5E0] rounded-lg">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="p-2.5 text-neutral-600 hover:text-neutral-900"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-mono-num">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, effectiveStock), q + 1))}
                className="p-2.5 text-neutral-600 hover:text-neutral-900"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <span className={`text-xs font-medium ${effectiveStock > 0 ? 'text-green-600' : 'text-red-600'}`}>
              {effectiveStock > 0 ? `${effectiveStock} ${t(lang, 'inStock')}` : t(lang, 'outOfStock')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={effectiveStock <= 0}
              onClick={() => void addToCart(product.id, selectedVariantId, quantity, true)}
              className="py-3 px-4 text-sm font-medium rounded-lg border border-green-600 text-green-600 hover:bg-green-600/5 disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{t(lang, 'addToCart')}</span>
            </button>
            <button
              type="button"
              disabled={effectiveStock <= 0}
              onClick={async () => {
                await addToCart(product.id, selectedVariantId, quantity, false);
                navigate('/checkout');
              }}
              className="py-3 px-4 text-sm font-medium rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:bg-neutral-300"
            >
              {t(lang, 'buyNow')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleWishlist()}
            className="w-full py-2.5 px-4 text-xs font-medium text-neutral-700 border border-[#E5E5E0] rounded-lg hover:bg-[#F9F9F7] inline-flex items-center justify-center gap-2"
          >
            <Heart className="w-4 h-4" />
            <span>{lang === 'km' ? 'រក្សាទុកក្នុងបញ្ជីប្រាថ្នា' : 'Save to Wishlist'}</span>
          </button>

          <div className="pt-4 border-t border-neutral-100 space-y-2 text-xs text-neutral-600">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-green-600" />
              <span>
                {lang === 'km'
                  ? 'ដឹកជញ្ជូនក្នុងភ្នំពេញ ៦,០០០ ៛ · ខេត្ត ១០,០០០ ៛ (ឥតគិតថ្លៃលើស ៤០០,០០០ ៛)'
                  : 'Phnom Penh 6,000 ៛ · Provinces 10,000 ៛ (Free over 400,000 ៛)'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-green-600" />
              <span>
                {lang === 'km' ? 'ទូទាត់តាម Bakong KHQR ដោយសុវត្ថិភាព' : 'Protected Bakong KHQR settlement only'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Specifications & Reviews */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-neutral-900">
            {lang === 'km' ? 'លក្ខណៈបច្ចេកទេស' : 'Technical Specifications'}
          </h2>
          <dl className="divide-y divide-neutral-100 text-sm">
            {Object.entries(product.specsJson || {}).map(([k, v]) => (
              <div key={k} className="py-2.5 flex justify-between gap-4">
                <dt className="text-neutral-500">{k}</dt>
                <dd className="font-medium text-neutral-900 text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-6">
          <h2 className="font-display text-lg font-bold text-neutral-900">
            {lang === 'km' ? 'ការវាយតម្លៃរបស់អតិថិជន' : 'Customer Reviews'} ({product.reviews?.length || 0})
          </h2>

          <form onSubmit={handleReviewSubmit} className="p-4 bg-[#F9F9F7] border border-[#E5E5E0] rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-neutral-800">
                {lang === 'km' ? 'សរសេរការវាយតម្លៃរបស់អ្នក' : 'Write a Verified Review'}
              </span>
              <select
                value={reviewRating}
                onChange={(e) => setReviewRating(Number(e.target.value))}
                className="px-2.5 py-1 text-xs border border-[#E5E5E0] rounded bg-white"
              >
                {[5, 4, 3, 2, 1].map((r) => (
                  <option key={r} value={r}>
                    {r} Stars
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              placeholder={lang === 'km' ? 'ចំណងជើងខ្លី...' : 'Summary headline...'}
              className="w-full px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg"
            />
            <textarea
              required
              rows={2}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder={lang === 'km' ? 'ចែករំលែកបទពិសោធន៍របស់អ្នក...' : 'Share your experience with this item...'}
              className="w-full px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg"
            />
            <button
              type="submit"
              disabled={submittingReview}
              className="px-4 py-2 text-xs font-medium bg-neutral-900 text-white rounded-lg hover:bg-neutral-800"
            >
              {firebaseUser
                ? lang === 'km'
                  ? 'បញ្ជូនការវាយតម្លៃ'
                  : 'Submit Review'
                : lang === 'km'
                  ? 'ចូលគណនីដើម្បីវាយតម្លៃ'
                  : 'Sign in to Review'}
            </button>
          </form>

          <div className="divide-y divide-neutral-100">
            {(!product.reviews || product.reviews.length === 0) && (
              <p className="text-sm text-neutral-500 py-4">
                {lang === 'km' ? 'មិនទាន់មានការវាយតម្លៃនៅឡើយទេ។' : 'No written reviews yet.'}
              </p>
            )}
            {product.reviews?.map((rev) => (
              <div key={rev.id} className="py-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span className="font-semibold text-neutral-900">
                    {rev.authorName} {rev.isVerifiedPurchase && '· Verified Buyer'}
                  </span>
                  <span className="font-mono-num">{new Date(rev.createdAt).toLocaleDateString()}</span>
                </div>
                <div className="text-xs text-amber-600 font-medium">{'★'.repeat(rev.rating)}</div>
                {rev.title && <div className="text-sm font-semibold text-neutral-900">{rev.title}</div>}
                <p className="text-sm text-neutral-600">{rev.comment}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="space-y-5">
          <h2 className="font-display text-xl font-bold text-neutral-900">
            {lang === 'km' ? 'ផលិតផលពាក់ព័ន្ធ' : 'Related Products'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
