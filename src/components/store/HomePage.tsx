import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, QrCode, ShieldCheck, Truck } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { t } from '../../lib/i18n.ts';
import type { Category, Product } from '../../types/marketplace.ts';
import { ProductCard } from './ProductCard.tsx';

export function HomePage() {
  const { lang, navigate, recentlyViewed, notify } = useMarketplace();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [activeTab, setActiveTab] = useState<'featured' | 'trending' | 'flash'>('featured');
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([fetch('/api/v1/categories').then((r) => r.json()), fetch('/api/v1/products?limit=12').then((r) => r.json())])
      .then(([catData, prodData]) => {
        if (!active) return;
        setCategories((catData as { categories: Category[] }).categories || []);
        setProducts((prodData as { products: Product[] }).products || []);
      })
      .catch((err) => console.error('Homepage load error:', err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visibleProducts = products.filter((p) => {
    if (activeTab === 'trending') return p.isTrending;
    if (activeTab === 'flash') return p.isFlashSale;
    return p.isFeatured;
  });

  const displayedCategories = showAllCategories ? categories : categories.slice(0, 8);

  const handleNewsletter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterEmail('');
    notify(
      lang === 'km'
        ? 'សូមអរគុណ! លោកអ្នកនឹងទទួលបានព័ត៌មានបញ្ចុះតម្លៃពិសេស។'
        : 'Subscribed to AngkorMart weekly Cambodia marketplace offers.',
      'success',
    );
  };

  return (
    <div className="space-y-16 pb-16">
      {/* Section 1: Storefront Hero */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between bg-white border border-[#E5E5E0] rounded-2xl p-7 sm:p-9">
            <div className="space-y-5">
              <div className="text-xs text-neutral-500 font-medium">
                {lang === 'km'
                  ? 'ភ្នំពេញ · ២៥ រាជធានី-ខេត្ត · ទូទាត់តាម Bakong KHQR'
                  : 'Phnom Penh · 25 Provinces · Official Bakong KHQR'}
              </div>
              <h1
                className="font-display font-bold text-neutral-900 tracking-tight leading-[1.15]"
                style={{ fontSize: 'clamp(1.9rem, 3.2vw, 2.75rem)', textWrap: 'balance' }}
              >
                {t(lang, 'heroTitle')}
              </h1>
              <p className="text-neutral-600 text-base leading-relaxed">{t(lang, 'heroSubtitle')}</p>
            </div>

            <div className="pt-8 space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/shop')}
                  className="px-5 py-3 text-sm font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>{t(lang, 'shopNow')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/orders')}
                  className="px-5 py-3 text-sm font-medium border border-[#E5E5E0] text-neutral-900 rounded-lg hover:bg-[#F9F9F7] transition-colors whitespace-nowrap shrink-0"
                >
                  {t(lang, 'navTrack')}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-5 border-t border-neutral-100 text-xs text-neutral-600">
                <div>
                  <div className="font-semibold text-neutral-900 font-mono-num">20</div>
                  <div>{lang === 'km' ? 'ប្រភេទទំនិញ' : 'Categories'}</div>
                </div>
                <div>
                  <div className="font-semibold text-neutral-900 font-mono-num">KHR / USD</div>
                  <div>{lang === 'km' ? 'តម្លៃត្រឹមត្រូវ' : 'Live Dual Currency'}</div>
                </div>
                <div>
                  <div className="font-semibold text-neutral-900 font-mono-num">100% KHQR</div>
                  <div>{lang === 'km' ? 'ផ្ទៀងផ្ទាត់ NBC' : 'NBC Verified'}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl overflow-hidden border border-[#E5E5E0] bg-[#EFECE6] min-h-[300px]">
            <img
              src="/src/assets/images/hero_cambodia_marketplace_1797355232011.jpg"
              alt="Cambodian living essentials and craft marketplace"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Curated 20-Category Directory */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex items-end justify-between gap-4 border-b border-[#E5E5E0] pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-neutral-900">
              {t(lang, 'exploreCategories')}
            </h2>
            <p className="text-sm text-neutral-500 mt-1">
              {lang === 'km'
                ? 'ជ្រើសរើសប្រភេទទំនិញទាំង ២០ ប្រភេទ'
                : 'Browse across 20 specialized Cambodian retail departments'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAllCategories((prev) => !prev)}
            className="text-sm font-medium text-green-600 hover:underline whitespace-nowrap shrink-0"
          >
            {showAllCategories
              ? lang === 'km'
                ? 'បង្ហាញតិច'
                : 'Show fewer'
              : lang === 'km'
                ? `មើលទាំង ${categories.length} ប្រភេទ`
                : `View all ${categories.length} categories`}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {displayedCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => navigate(`/shop?category=${cat.slug}`)}
              className="group text-left p-4 bg-white border border-[#E5E5E0] rounded-xl hover:border-green-600 transition-colors flex flex-col justify-between gap-2"
            >
              <div className="text-xs text-neutral-400 font-mono-num">
                {String(cat.sortOrder).padStart(2, '0')}
              </div>
              <div>
                <div className="text-sm font-semibold text-neutral-900 group-hover:text-green-600 line-clamp-1">
                  {lang === 'km' ? cat.nameKm : cat.nameEn}
                </div>
                <div className="text-xs text-neutral-500 mt-0.5 line-clamp-1">
                  {lang === 'km' ? cat.nameEn : cat.nameKm}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Section 3: Interactive Collection Showcase */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#EEEEEA] rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('featured')}
              className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${activeTab === 'featured' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'}`}
            >
              {t(lang, 'featuredTitle')}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('trending')}
              className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${activeTab === 'trending' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'}`}
            >
              {t(lang, 'trendingTitle')}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('flash')}
              className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${activeTab === 'flash' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'}`}
            >
              {t(lang, 'flashSaleTitle')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="text-sm font-medium text-neutral-700 hover:text-green-600 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>{t(lang, 'navCatalog')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="bg-white border border-[#E5E5E0] rounded-xl h-80 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {(visibleProducts.length > 0 ? visibleProducts : products).slice(0, 6).map((prod) => (
              <ProductCard key={prod.id} product={prod} />
            ))}
          </div>
        )}
      </section>

      {/* Recently Viewed (shown only when user has browsing history) */}
      {recentlyViewed.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-5">
          <h2 className="font-display text-xl font-bold text-neutral-900">
            {lang === 'km' ? 'ផលិតផលដែលអ្នកបានមើលថ្មីៗ' : 'Recently Viewed'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {recentlyViewed.slice(0, 4).map((prod) => (
              <ProductCard key={prod.id} product={prod} />
            ))}
          </div>
        </section>
      )}

      {/* Section 4: Bakong KHQR Trust, Provincial Logistics & Newsletter */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div className="bg-white border border-[#E5E5E0] rounded-2xl p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <h2 className="font-display text-2xl font-bold text-neutral-900">
              {lang === 'km'
                ? 'សុវត្ថិភាពទូទាត់តាមប្រព័ន្ធបាគង (Bakong KHQR)'
                : 'Built on Cambodia’s National Bakong KHQR Infrastructure'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="space-y-1.5">
                <QrCode className="w-5 h-5 text-green-600" />
                <div className="text-sm font-semibold text-neutral-900">
                  {lang === 'km' ? 'ស្កេនគ្រប់ធនាគារ' : 'Any KHQR Bank App'}
                </div>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  {lang === 'km'
                    ? 'គាំទ្រ ABA, ACLEDA, Wing, Sathapana, Canadia និង Bakong។'
                    : 'Pay directly from ABA, ACLEDA, Wing, Canadia, or Bakong with zero card fees.'}
                </p>
              </div>
              <div className="space-y-1.5">
                <ShieldCheck className="w-5 h-5 text-green-600" />
                <div className="text-sm font-semibold text-neutral-900">
                  {lang === 'km' ? 'ផ្ទៀងផ្ទាត់ស្វ័យប្រវត្តិ' : 'Server-Side Verification'}
                </div>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  {lang === 'km'
                    ? 'ការបញ្ជាទិញត្រូវបានផ្ទៀងផ្ទាត់ផ្ទាល់ជាមួយ NBC Open API។'
                    : 'Orders settle only after cryptographic MD5 verification against NBC Bakong API.'}
                </p>
              </div>
              <div className="space-y-1.5">
                <Truck className="w-5 h-5 text-green-600" />
                <div className="text-sm font-semibold text-neutral-900">
                  {lang === 'km' ? 'ដឹកជញ្ជូន ២៥ ខេត្ត-ក្រុង' : '25-Province Delivery'}
                </div>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  {lang === 'km'
                    ? 'ដឹកជញ្ជូនក្នុងភ្នំពេញ និងតាមខេត្តទូទាំងប្រទេសកម្ពុជា។'
                    : 'Same-day Phnom Penh courier and 24–48h insured provincial delivery.'}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#F9F9F7] border border-[#E5E5E0] rounded-xl p-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
              <CheckCircle2 className="w-4 h-4 text-green-600" />
              <span>{lang === 'km' ? 'ទទួលដំណឹងប្រូម៉ូសិនថ្មីៗ' : 'Marketplace Dispatch & Offers'}</span>
            </div>
            <p className="text-xs text-neutral-600">
              {lang === 'km'
                ? 'ប្រើកូដ ANGKOR10 ដើម្បីទទួលបានការបញ្ចុះតម្លៃ ១០% លើការបញ្ជាទិញចាប់ពី ១០០,០០០ ៛។'
                : 'Use coupon ANGKOR10 for 10% off orders over 100,000 ៛, or PHNOM8000 for 8,000 ៛ off.'}
            </p>
            <form onSubmit={handleNewsletter} className="flex gap-2">
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="you@example.com"
                className="flex-1 px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-green-600"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-neutral-900 text-white rounded-lg hover:bg-neutral-800 whitespace-nowrap shrink-0"
              >
                {lang === 'km' ? 'ចុះឈ្មោះ' : 'Subscribe'}
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
