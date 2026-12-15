import React, { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  Globe,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Square,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { formatDualPrice, t } from '../../lib/i18n.ts';
import type { Product } from '../../types/marketplace.ts';

export function StoreHeaderAndCart() {
  const {
    path,
    navigate,
    lang,
    setLang,
    currency,
    setCurrency,
    firebaseUser,
    isStaff,
    loginWithGoogle,
    cartItems,
    cartSubtotalKhr,
    cartOpen,
    setCartOpen,
    updateCartItem,
    removeCartItem,
  } = useMarketplace();

  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/v1/products?q=${encodeURIComponent(trimmed)}&limit=5`);
        if (res.ok) {
          const data = (await res.json()) as { products: Product[] };
          setSuggestions(data.products || []);
        }
      } catch {
        // ignore autocomplete fetch error
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const totalCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const selectedCount = cartItems.filter((i) => i.selected).length;
  const dualSubtotal = formatDualPrice(cartSubtotalKhr, currency);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    navigate(`/shop?q=${encodeURIComponent(searchTerm.trim())}`);
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E5E5E0]">
        {/* Strict 3-Zone Top Bar Contract */}
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-xl font-bold tracking-tight text-neutral-900 whitespace-nowrap shrink-0"
          >
            {t(lang, 'brand')}
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-neutral-600">
            <button
              type="button"
              onClick={() => navigate('/')}
              className={`hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0 ${path === '/' ? 'text-neutral-900 underline underline-offset-4' : ''}`}
            >
              {t(lang, 'navHome')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className={`hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0 ${path.startsWith('/shop') ? 'text-neutral-900 underline underline-offset-4' : ''}`}
            >
              {t(lang, 'navCatalog')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/shop?view=categories')}
              className="hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0"
            >
              {t(lang, 'navCategories')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/orders')}
              className={`hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0 ${path.startsWith('/orders') ? 'text-neutral-900 underline underline-offset-4' : ''}`}
            >
              {t(lang, 'navTrack')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/account')}
              className={`hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0 ${path.startsWith('/account') ? 'text-neutral-900 underline underline-offset-4' : ''}`}
            >
              {t(lang, 'navAccount')}
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-4 py-2 text-xs font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2 tabular-nums"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                {t(lang, 'cart')} ({totalCount})
              </span>
            </button>
          </div>
        </div>

        {/* Discovery & Localization Toolbar (below top bar) */}
        <div className="border-t border-[#EEEEEA] bg-[#F9F9F7]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
            <div ref={searchBoxRef} className="relative flex-1 min-w-[220px] max-w-md">
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchTerm}
                  onFocus={() => setShowSuggestions(true)}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setShowSuggestions(true);
                  }}
                  placeholder={t(lang, 'searchPlaceholder')}
                  className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-green-600"
                />
              </form>

              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-[#E5E5E0] rounded-lg shadow-lg z-40 divide-y divide-neutral-100">
                  {suggestions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setShowSuggestions(false);
                        navigate(`/product/${item.slug}`);
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-[#F9F9F7] flex items-center justify-between gap-3"
                    >
                      <span className="text-sm text-neutral-900 truncate">
                        {lang === 'km' ? item.nameKm : item.nameEn}
                      </span>
                      <span className="text-xs font-mono-num text-green-600 shrink-0">
                        {formatDualPrice(item.priceKhr, currency).primary}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs">
              <div className="flex items-center bg-white border border-[#E5E5E0] rounded-md p-0.5">
                <button
                  type="button"
                  onClick={() => setLang('km')}
                  className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap ${lang === 'km' ? 'bg-green-600 text-white' : 'text-neutral-600 hover:text-neutral-900'}`}
                >
                  ខ្មែរ
                </button>
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap ${lang === 'en' ? 'bg-green-600 text-white' : 'text-neutral-600 hover:text-neutral-900'}`}
                >
                  EN
                </button>
              </div>

              <div className="flex items-center bg-white border border-[#E5E5E0] rounded-md p-0.5">
                <button
                  type="button"
                  onClick={() => setCurrency('KHR')}
                  className={`px-2 py-1 rounded text-xs font-medium font-mono-num whitespace-nowrap ${currency === 'KHR' ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:text-neutral-900'}`}
                >
                  KHR ៛
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency('USD')}
                  className={`px-2 py-1 rounded text-xs font-medium font-mono-num whitespace-nowrap ${currency === 'USD' ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:text-neutral-900'}`}
                >
                  USD $
                </button>
              </div>

              {firebaseUser ? (
                <button
                  type="button"
                  onClick={() => navigate('/account')}
                  className="px-2.5 py-1.5 rounded-md border border-[#E5E5E0] bg-white text-neutral-800 hover:border-neutral-400 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <User className="w-3.5 h-3.5" />
                  <span className="max-w-[110px] truncate">{firebaseUser.displayName || firebaseUser.email}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void loginWithGoogle()}
                  className="px-2.5 py-1.5 rounded-md border border-[#E5E5E0] bg-white text-neutral-800 hover:border-neutral-400 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{t(lang, 'signIn')}</span>
                </button>
              )}

              {(!firebaseUser || isStaff) && (
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className={`px-2.5 py-1.5 rounded-md border font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    isStaff
                      ? 'border-green-600/30 bg-green-600/5 text-green-600 hover:bg-green-600/10'
                      : 'border-[#E5E5E0] bg-white text-neutral-700 hover:border-neutral-400'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{t(lang, 'navAdmin')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Slide-over Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/40" onClick={() => setCartOpen(false)} />
          <aside className="relative w-full max-w-md bg-white h-full flex flex-col shadow-xl border-l border-[#E5E5E0]">
            <div className="px-5 py-4 border-b border-[#E5E5E0] flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-neutral-900">
                  {t(lang, 'cart')} ({totalCount})
                </h2>
                <p className="text-xs text-neutral-500">
                  {lang === 'km' ? 'ទូទាត់តាម Bakong KHQR' : 'Settled exclusively via Bakong KHQR'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="p-2 rounded-lg text-neutral-500 hover:bg-neutral-100"
                aria-label="Close bag"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {cartItems.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <ShoppingBag className="w-10 h-10 text-neutral-300 mx-auto" />
                  <p className="text-sm text-neutral-600">
                    {lang === 'km' ? 'កន្ត្រកទំនិញរបស់អ្នកនៅទទេ' : 'Your shopping bag is currently empty.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate('/shop');
                    }}
                    className="px-4 py-2 text-sm font-medium bg-green-600 text-white rounded-lg"
                  >
                    {t(lang, 'shopNow')}
                  </button>
                </div>
              ) : (
                cartItems.map((item) => {
                  const dual = formatDualPrice(item.unitPriceKhr * item.quantity, currency);
                  return (
                    <div key={item.id} className="flex gap-3 pb-4 border-b border-neutral-100">
                      <button
                        type="button"
                        onClick={() => void updateCartItem(item.id, { selected: !item.selected })}
                        className="mt-1 text-neutral-600 hover:text-green-600 shrink-0"
                        aria-label="Select item"
                      >
                        {item.selected ? (
                          <CheckSquare className="w-4 h-4 text-green-600" />
                        ) : (
                          <Square className="w-4 h-4 text-neutral-400" />
                        )}
                      </button>

                      <div className="w-16 h-16 rounded-lg bg-[#F2F2EE] overflow-hidden shrink-0">
                        {item.imageUrl && (
                          <img
                            src={item.imageUrl}
                            alt={item.nameEn}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-neutral-900 line-clamp-1">
                            {lang === 'km' ? item.nameKm : item.nameEn}
                          </p>
                          <button
                            type="button"
                            onClick={() => void removeCartItem(item.id)}
                            className="text-neutral-400 hover:text-red-600 shrink-0"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        {item.variantLabelEn && (
                          <p className="text-xs text-neutral-500 mt-0.5">
                            {lang === 'km' ? item.variantLabelKm : item.variantLabelEn}
                          </p>
                        )}
                        <div className="flex items-center justify-between mt-2">
                          <div className="inline-flex items-center border border-[#E5E5E0] rounded-md">
                            <button
                              type="button"
                              onClick={() => void updateCartItem(item.id, { quantity: item.quantity - 1 })}
                              className="p-1.5 text-neutral-600 hover:text-neutral-900"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2.5 text-xs font-mono-num">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => void updateCartItem(item.id, { quantity: item.quantity + 1 })}
                              className="p-1.5 text-neutral-600 hover:text-neutral-900"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="text-right">
                            <div className="text-sm font-semibold text-neutral-900 font-mono-num">{dual.primary}</div>
                            <div className="text-base text-neutral-500 font-mono-num">{dual.secondary}</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="p-5 border-t border-[#E5E5E0] bg-[#F9F9F7] space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-neutral-600">{t(lang, 'subtotal')}</span>
                  <div className="text-right">
                    <div className="text-lg font-semibold text-neutral-900 font-mono-num">{dualSubtotal.primary}</div>
                    <div className="text-xs text-neutral-500 font-mono-num">{dualSubtotal.secondary}</div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={selectedCount === 0}
                  onClick={() => {
                    setCartOpen(false);
                    navigate('/checkout');
                  }}
                  className="w-full py-3 px-4 text-sm font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-neutral-300 transition-colors"
                >
                  {t(lang, 'checkout')} ({selectedCount})
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
