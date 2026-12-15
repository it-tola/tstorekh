import React, { useState } from 'react';
import { Package, ShoppingBag, Star } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { formatDualPrice, t } from '../../lib/i18n.ts';
import type { Product } from '../../types/marketplace.ts';

interface ProductCardProps {
  product: Product;
  layout?: 'grid' | 'list';
}

export function ProductCard({ product, layout = 'grid' }: ProductCardProps) {
  const { lang, currency, navigate, addToCart } = useMarketplace();
  const [imgError, setImgError] = useState(false);

  const primaryImage = product.images?.find((i) => i.isPrimary)?.url || product.images?.[0]?.url || '';
  const title = lang === 'km' ? product.nameKm : product.nameEn;
  const catName = product.category ? (lang === 'km' ? product.category.nameKm : product.category.nameEn) : '';
  const { primary, secondary } = formatDualPrice(product.priceKhr, currency);
  const inStock = product.stockQty > 0;

  if (layout === 'list') {
    return (
      <div className="flex flex-col sm:flex-row gap-5 p-4 bg-white border border-[#E5E5E0] rounded-xl hover:border-neutral-300 transition-colors">
        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          className="w-full sm:w-52 aspect-[4/3] rounded-lg overflow-hidden bg-[#F2F2EE] shrink-0 relative group"
        >
          {primaryImage && !imgError ? (
            <img
              src={primaryImage}
              alt={title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 gap-2 p-3">
              <Package className="w-8 h-8 stroke-[1.5]" />
              <span className="text-xs text-center line-clamp-1">{product.sku}</span>
            </div>
          )}
        </button>

        <div className="flex-1 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-neutral-500 mb-1">
              {product.brand && <span>{product.brand.name}</span>}
              {product.brand && catName && <span aria-hidden="true">·</span>}
              {catName && <span>{catName}</span>}
              {product.discountPercent > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-green-600 font-medium">-{product.discountPercent}%</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => navigate(`/product/${product.slug}`)}
              className="text-left text-base font-semibold text-neutral-900 hover:text-green-600 transition-colors"
            >
              {title}
            </button>
            <p className="text-sm text-neutral-600 mt-1.5 line-clamp-2">
              {lang === 'km' ? product.descriptionKm : product.descriptionEn}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-neutral-100">
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-lg font-semibold text-neutral-900 font-mono-num">{primary}</span>
                <span className="text-xs text-neutral-500 font-mono-num">{secondary}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-neutral-500 mt-0.5">
                <span className="inline-flex items-center gap-1 text-amber-600 font-medium">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  {product.ratingAvg}
                </span>
                <span aria-hidden="true">·</span>
                <span>{inStock ? `${product.stockQty} ${t(lang, 'inStock')}` : t(lang, 'outOfStock')}</span>
              </div>
            </div>
            <button
              type="button"
              disabled={!inStock}
              onClick={() => void addToCart(product.id, product.variants?.[0]?.id ?? null, 1, true)}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:bg-neutral-200 disabled:text-neutral-500 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              {inStock ? t(lang, 'addToCart') : t(lang, 'outOfStock')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <article className="group bg-white border border-[#E5E5E0] rounded-xl overflow-hidden flex flex-col hover:border-neutral-300 hover:-translate-y-0.5 transition-all duration-200">
      <button
        type="button"
        onClick={() => navigate(`/product/${product.slug}`)}
        className="w-full aspect-[4/3] bg-[#F2F2EE] overflow-hidden relative block text-left"
      >
        {primaryImage && !imgError ? (
          <img
            src={primaryImage}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 gap-2 p-4">
            <Package className="w-9 h-9 stroke-[1.5]" />
            <span className="text-xs font-medium text-neutral-500 text-center line-clamp-1">{catName || product.sku}</span>
          </div>
        )}
      </button>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-neutral-500 mb-1 truncate">
            {product.brand && <span className="truncate">{product.brand.name}</span>}
            {product.brand && catName && <span aria-hidden="true">·</span>}
            {catName && <span className="truncate">{catName}</span>}
          </div>

          <button
            type="button"
            onClick={() => navigate(`/product/${product.slug}`)}
            className="text-left text-base leading-snug font-semibold text-neutral-900 hover:text-green-600 transition-colors line-clamp-2"
          >
            {title}
          </button>
        </div>

        <div className="space-y-3 pt-1">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-base font-semibold text-neutral-900 font-mono-num">{primary}</span>
                {product.discountPercent > 0 && (
                  <span className="text-xs font-medium text-green-600 font-mono-num">-{product.discountPercent}%</span>
                )}
              </div>
              <div className="text-xs text-neutral-500 font-mono-num">{secondary}</div>
            </div>

            <div className="flex items-center gap-1 text-xs text-neutral-600 tabular-nums">
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              <span>{product.ratingAvg}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={!inStock}
            onClick={() => void addToCart(product.id, product.variants?.[0]?.id ?? null, 1, true)}
            className="w-full py-2 px-3 text-xs font-medium rounded-lg border border-[#E5E5E0] bg-[#F9F9F7] text-neutral-900 hover:bg-green-600 hover:text-white hover:border-green-600 disabled:opacity-50 disabled:hover:bg-[#F9F9F7] disabled:hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            {inStock ? t(lang, 'addToCart') : t(lang, 'outOfStock')}
          </button>
        </div>
      </div>
    </article>
  );
}
