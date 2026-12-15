import React, { useEffect, useState } from 'react';
import { LayoutGrid, List, SlidersHorizontal } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { t } from '../../lib/i18n.ts';
import type { Brand, Category, Product } from '../../types/marketplace.ts';
import { ProductCard } from './ProductCard.tsx';

export function ShopPage() {
  const { lang, path, navigate } = useMarketplace();
  const params = new URLSearchParams(path.split('?')[1] || '');
  const initialQ = params.get('q') || '';
  const initialCat = params.get('category') || '';

  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState(initialQ);
  const [category, setCategory] = useState(initialCat);
  const [brand, setBrand] = useState('');
  const [sort, setSort] = useState('popular');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [inStock, setInStock] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const p = new URLSearchParams(path.split('?')[1] || '');
    setQ(p.get('q') || '');
    setCategory(p.get('category') || '');
    setPage(1);
  }, [path]);

  useEffect(() => {
    Promise.all([fetch('/api/v1/categories').then((r) => r.json()), fetch('/api/v1/brands').then((r) => r.json())])
      .then(([catRes, brRes]) => {
        setCategories((catRes as { categories: Category[] }).categories || []);
        setBrands((brRes as { brands: Brand[] }).brands || []);
      })
      .catch((err) => console.error('Filter load error:', err));
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (category) qs.set('category', category);
    if (brand) qs.set('brand', brand);
    if (sort) qs.set('sort', sort);
    if (minPrice) qs.set('minPrice', minPrice);
    if (maxPrice) qs.set('maxPrice', maxPrice);
    if (inStock) qs.set('inStock', 'true');
    qs.set('page', String(page));
    qs.set('limit', '12');

    fetch(`/api/v1/products?${qs.toString()}`)
      .then((r) => r.json())
      .then((data: { products: Product[]; total: number }) => {
        if (!active) return;
        setProducts(data.products || []);
        setTotal(data.total || 0);
      })
      .catch((err) => console.error('Product fetch error:', err))
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, category, brand, sort, minPrice, maxPrice, inStock, page]);

  const totalPages = Math.max(1, Math.ceil(total / 12));

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E5E0] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-neutral-900">{t(lang, 'navCatalog')}</h1>
          <p className="text-sm text-neutral-500 tabular-nums">
            {total} {lang === 'km' ? 'ផលិតផល' : 'products available'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-green-600"
          >
            <option value="popular">{lang === 'km' ? 'ពេញនិយមបំផុត' : 'Most Popular'}</option>
            <option value="newest">{lang === 'km' ? 'ថ្មីបំផុត' : 'Newest Arrivals'}</option>
            <option value="price_asc">{lang === 'km' ? 'តម្លៃទាបទៅខ្ពស់' : 'Price: Low to High'}</option>
            <option value="price_desc">{lang === 'km' ? 'តម្លៃខ្ពស់ទៅទាប' : 'Price: High to Low'}</option>
            <option value="rating">{lang === 'km' ? 'វាយតម្លៃខ្ពស់' : 'Highest Rated'}</option>
          </select>

          <div className="flex items-center bg-white border border-[#E5E5E0] rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded ${viewMode === 'grid' ? 'bg-neutral-900 text-white' : 'text-neutral-500'}`}
              aria-label="Grid view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded ${viewMode === 'list' ? 'bg-neutral-900 text-white' : 'text-neutral-500'}`}
              aria-label="List view"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Filter Sidebar */}
        <aside className="lg:col-span-3 space-y-6 bg-white border border-[#E5E5E0] rounded-xl p-5 h-fit">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
              <SlidersHorizontal className="w-4 h-4" />
              <span>{lang === 'km' ? 'តម្រងស្វែងរក' : 'Filters'}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setQ('');
                setCategory('');
                setBrand('');
                setMinPrice('');
                setMaxPrice('');
                setInStock(false);
                navigate('/shop');
              }}
              className="text-xs text-green-600 hover:underline"
            >
              {lang === 'km' ? 'សម្អាត' : 'Reset'}
            </button>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-neutral-700">
              {lang === 'km' ? 'ពាក្យគន្លឹះ' : 'Keyword'}
            </label>
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder={t(lang, 'searchPlaceholder')}
              className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-green-600"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-neutral-700">
              {lang === 'km' ? 'ប្រភេទទំនិញ (២០)' : 'Category (20)'}
            </label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg bg-white focus:outline-none focus:border-green-600"
            >
              <option value="">{lang === 'km' ? 'គ្រប់ប្រភេទទាំងអស់' : 'All Categories'}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {lang === 'km' ? c.nameKm : c.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-neutral-700">
              {lang === 'km' ? 'ម៉ាកផលិតផល' : 'Brand'}
            </label>
            <select
              value={brand}
              onChange={(e) => {
                setBrand(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg bg-white focus:outline-none focus:border-green-600"
            >
              <option value="">{lang === 'km' ? 'គ្រប់ម៉ាក' : 'All Brands'}</option>
              {brands.map((b) => (
                <option key={b.id} value={b.slug}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-neutral-700">
              {lang === 'km' ? 'កម្រិតតម្លៃ (រៀល KHR)' : 'Price Range (KHR ៛)'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="Min"
                className="w-full px-2.5 py-1.5 text-sm border border-[#E5E5E0] rounded-lg font-mono-num"
              />
              <input
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Max"
                className="w-full px-2.5 py-1.5 text-sm border border-[#E5E5E0] rounded-lg font-mono-num"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-neutral-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => setInStock(e.target.checked)}
              className="rounded border-neutral-300 text-green-600 focus:ring-green-600"
            />
            <span>{lang === 'km' ? 'មានក្នុងស្តុកប៉ុណ្ណោះ' : 'In stock only'}</span>
          </label>
        </aside>

        {/* Product Results */}
        <div className="lg:col-span-9 space-y-6">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="bg-white border border-[#E5E5E0] rounded-xl h-80 animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white border border-[#E5E5E0] rounded-xl p-12 text-center space-y-3">
              <p className="text-neutral-700 font-medium">
                {lang === 'km' ? 'រកមិនឃើញផលិតផលតាមលក្ខខណ្ឌនេះទេ' : 'No products match the selected filters.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setCategory('');
                  setBrand('');
                  setMinPrice('');
                  setMaxPrice('');
                  setInStock(false);
                }}
                className="px-4 py-2 text-sm bg-green-600 text-white rounded-lg"
              >
                {lang === 'km' ? 'បង្ហាញទំនិញទាំងអស់' : 'Show All Products'}
              </button>
            </div>
          ) : viewMode === 'list' ? (
            <div className="space-y-4">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} layout="list" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                <button
                  key={pNum}
                  type="button"
                  onClick={() => setPage(pNum)}
                  className={`px-3 py-1.5 text-sm rounded-lg border font-mono-num ${
                    page === pNum ? 'bg-green-600 text-white border-green-600' : 'bg-white border-[#E5E5E0] text-neutral-700'
                  }`}
                >
                  {pNum}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
