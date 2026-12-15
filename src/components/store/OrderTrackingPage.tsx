import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, PackageCheck, Printer, Search, Truck } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { optionalAuthFetch } from '../../lib/firebase.ts';
import { formatDualPrice, t } from '../../lib/i18n.ts';
import type { Order } from '../../types/marketplace.ts';

const NORMAL_FLOW = [
  'PENDING',
  'AWAITING_PAYMENT',
  'PAID',
  'CONFIRMED',
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export function OrderTrackingPage({ initialOrderNumber }: { initialOrderNumber?: string }) {
  const { lang, currency, path, navigate, notify } = useMarketplace();
  const queryPhone = new URLSearchParams(path.split('?')[1] || '').get('phone') || '';

  const [orderNumberInput, setOrderNumberInput] = useState(initialOrderNumber || '');
  const [phoneInput, setPhoneInput] = useState(queryPhone);
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(Boolean(initialOrderNumber));

  const fetchOrder = async (ordNo: string, phone: string) => {
    if (!ordNo.trim()) return;
    setLoading(true);
    try {
      const qs = phone.trim() ? `?phone=${encodeURIComponent(phone.trim())}` : '';
      const res = await optionalAuthFetch(`/api/v1/orders/${encodeURIComponent(ordNo.trim())}${qs}`);
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        setOrder(null);
        notify(data.error || 'Order not found', 'error');
        return;
      }
      setOrder(data.order);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrderNumber) {
      void fetchOrder(initialOrderNumber, queryPhone);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOrderNumber]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderNumberInput.trim()) return;
    const qs = phoneInput.trim() ? `?phone=${encodeURIComponent(phoneInput.trim())}` : '';
    navigate(`/orders/${encodeURIComponent(orderNumberInput.trim())}${qs}`);
    void fetchOrder(orderNumberInput, phoneInput);
  };

  const currentIdx = order ? NORMAL_FLOW.indexOf(order.status) : -1;

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-4 print:hidden">
        <h1 className="font-display text-2xl font-bold text-neutral-900">{t(lang, 'orderTracking')}</h1>
        <form onSubmit={handleLookup} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="text"
            required
            value={orderNumberInput}
            onChange={(e) => setOrderNumberInput(e.target.value)}
            placeholder="AM-261215-XXXXX"
            className="sm:col-span-5 px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg font-mono-num"
          />
          <input
            type="text"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder={lang === 'km' ? 'លេខទូរស័ព្ទ (សម្រាប់ភ្ញៀវ)' : 'Phone number (required for guest lookup)'}
            className="sm:col-span-5 px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg"
          />
          <button
            type="submit"
            className="sm:col-span-2 px-4 py-2 text-sm font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 inline-flex items-center justify-center gap-1.5"
          >
            <Search className="w-4 h-4" />
            <span>{lang === 'km' ? 'ស្វែងរក' : 'Track'}</span>
          </button>
        </form>
      </div>

      {loading && <div className="h-64 bg-white border border-[#E5E5E0] rounded-2xl animate-pulse" />}

      {order && !loading && (
        <div className="space-y-6">
          {/* Header & Print Receipt */}
          <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs text-neutral-500 font-mono-num">
                {new Date(order.createdAt).toLocaleString()}
              </div>
              <h2 className="font-display text-xl font-bold text-neutral-900 font-mono-num">{order.orderNumber}</h2>
              <div className="text-sm text-neutral-600 mt-1">
                Status: <span className="font-semibold text-green-600">{order.status}</span>
                {order.payment?.bakongTxHash && (
                  <span className="ml-3 text-xs text-neutral-500 font-mono-num">
                    Bakong Tx: {order.payment.bakongTxHash}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 text-xs font-medium border border-[#E5E5E0] rounded-lg hover:bg-[#F9F9F7] inline-flex items-center gap-2 print:hidden"
            >
              <Printer className="w-4 h-4" />
              <span>{lang === 'km' ? 'បោះពុម្ពវិក្កយបត្រ' : 'Print Receipt'}</span>
            </button>
          </div>

          {/* Visual 12-status pipeline */}
          <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-5">
            <h3 className="font-semibold text-neutral-900">
              {lang === 'km' ? 'ដំណាក់កាលដឹកជញ្ជូន' : 'Fulfillment Progress'}
            </h3>

            {['CANCELLED', 'REFUNDED', 'PAYMENT_FAILED'].includes(order.status) ? (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 font-medium">
                {lang === 'km' ? `ស្ថានភាពបច្ចុប្បន្ន៖ ${order.status}` : `Order Status: ${order.status}`}
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-9 gap-2">
                {NORMAL_FLOW.map((st, idx) => {
                  const done = currentIdx >= idx;
                  return (
                    <div
                      key={st}
                      className={`p-2.5 rounded-lg border text-center space-y-1 ${
                        done ? 'border-green-600 bg-green-600/5 text-green-600' : 'border-[#E5E5E0] text-neutral-400'
                      }`}
                    >
                      <div className="flex justify-center">
                        {done ? (
                          st === 'DELIVERED' ? (
                            <PackageCheck className="w-4 h-4" />
                          ) : st === 'SHIPPED' || st === 'OUT_FOR_DELIVERY' ? (
                            <Truck className="w-4 h-4" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )
                        ) : (
                          <Clock className="w-4 h-4" />
                        )}
                      </div>
                      <div className="text-base font-semibold leading-tight break-words">{st.replace(/_/g, ' ')}</div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Detailed Audit History */}
            {order.history && order.history.length > 0 && (
              <div className="pt-4 border-t border-neutral-100 space-y-3">
                <div className="text-xs font-semibold text-neutral-600">
                  {lang === 'km' ? 'កំណត់ត្រាស្ថានភាព' : 'Timeline Events'}
                </div>
                <div className="space-y-2.5">
                  {order.history.map((h) => (
                    <div key={h.id} className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-neutral-900">{h.newStatus}</span>
                        <span className="text-neutral-500"> · {h.reason}</span>
                      </div>
                      <span className="text-neutral-400 font-mono-num">
                        {new Date(h.createdAt).toLocaleString()} · {h.changedByName}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Items & Address */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-7 bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-4">
              <h3 className="font-semibold text-neutral-900">{lang === 'km' ? 'បញ្ជីទំនិញ' : 'Order Items'}</h3>
              <div className="divide-y divide-neutral-100">
                {order.items?.map((item) => (
                  <div key={item.id} className="py-3 flex justify-between gap-3 text-sm">
                    <div>
                      <div className="font-medium text-neutral-900">
                        {lang === 'km' ? item.productNameKm : item.productNameEn}
                      </div>
                      <div className="text-xs text-neutral-500 font-mono-num">
                        {item.sku} {item.variantLabel ? `· ${item.variantLabel}` : ''} · Qty {item.quantity}
                      </div>
                    </div>
                    <div className="font-mono-num font-medium">
                      {formatDualPrice(item.lineTotalKhr, currency).primary}
                    </div>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-neutral-200 space-y-1.5 text-sm">
                <div className="flex justify-between text-neutral-600">
                  <span>{t(lang, 'subtotal')}</span>
                  <span className="font-mono-num">{formatDualPrice(order.subtotalKhr, currency).primary}</span>
                </div>
                {order.discountKhr > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>{t(lang, 'discount')}</span>
                    <span className="font-mono-num">-{formatDualPrice(order.discountKhr, currency).primary}</span>
                  </div>
                )}
                <div className="flex justify-between text-neutral-600">
                  <span>{t(lang, 'deliveryFee')}</span>
                  <span className="font-mono-num">{formatDualPrice(order.deliveryFeeKhr, currency).primary}</span>
                </div>
                <div className="flex justify-between font-bold text-neutral-900 pt-2 border-t border-neutral-100">
                  <span>{t(lang, 'total')}</span>
                  <span className="font-mono-num">{formatDualPrice(order.totalKhr, currency).primary}</span>
                </div>
              </div>
            </div>

            <div className="md:col-span-5 bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-3 text-sm">
              <h3 className="font-semibold text-neutral-900">
                {lang === 'km' ? 'អាសយដ្ឋានដឹកជញ្ជូន' : 'Delivery Destination'}
              </h3>
              <div className="space-y-1 text-neutral-600">
                <div className="font-medium text-neutral-900">{order.shippingAddressJson.fullName}</div>
                <div className="font-mono-num">{order.shippingAddressJson.phone}</div>
                <div>{order.shippingAddressJson.streetAddress}</div>
                <div>
                  {[
                    order.shippingAddressJson.village,
                    order.shippingAddressJson.commune,
                    order.shippingAddressJson.district,
                    order.shippingAddressJson.province,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </div>
                {order.shippingAddressJson.deliveryInstructions && (
                  <div className="text-xs text-neutral-500 pt-2">
                    Note: {order.shippingAddressJson.deliveryInstructions}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
