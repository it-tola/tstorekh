import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, QrCode, RefreshCw, ShieldCheck } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { authFetch, optionalAuthFetch } from '../../lib/firebase.ts';
import { CAMBODIA_PROVINCES, formatDualPrice, getGuestToken, t } from '../../lib/i18n.ts';
import type { Address, Order, PaymentRecord } from '../../types/marketplace.ts';

export function CheckoutAndPaymentPage() {
  const { lang, currency, firebaseUser, dbUser, cartItems, refreshCart, navigate, notify } = useMarketplace();

  const selectedItems = cartItems.filter((i) => i.selected);
  const [step, setStep] = useState<'address' | 'summary' | 'khqr'>('address');

  const [fullName, setFullName] = useState(dbUser?.fullName || firebaseUser?.displayName || '');
  const [phone, setPhone] = useState(dbUser?.phone || '');
  const [email, setEmail] = useState(dbUser?.email || firebaseUser?.email || '');
  const [province, setProvince] = useState(CAMBODIA_PROVINCES[0]);
  const [district, setDistrict] = useState('');
  const [commune, setCommune] = useState('');
  const [village, setVillage] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [shippingMethod, setShippingMethod] = useState<'STANDARD' | 'EXPRESS'>('STANDARD');
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountKhr: number } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [payment, setPayment] = useState<PaymentRecord | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [gatewayConfigured, setGatewayConfigured] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (dbUser) {
      if (!fullName) setFullName(dbUser.fullName);
      if (!phone) setPhone(dbUser.phone);
      if (!email) setEmail(dbUser.email);
    }
  }, [dbUser, email, fullName, phone]);

  useEffect(() => {
    if (!firebaseUser) return;
    authFetch('/api/v1/account/addresses')
      .then((r) => r.json())
      .then((data: { addresses: Address[] }) => setSavedAddresses(data.addresses || []))
      .catch(() => {});
  }, [firebaseUser]);

  // Countdown timer for active KHQR
  useEffect(() => {
    if (!payment || payment.status !== 'PENDING') return;
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((new Date(payment.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateTimer();
    const id = setInterval(updateTimer, 1000);
    return () => clearInterval(id);
  }, [payment]);

  const subtotalKhr = selectedItems.reduce((sum, i) => sum + i.unitPriceKhr * i.quantity, 0);
  const isPhnomPenh = province.toLowerCase().includes('phnom penh');
  const discountKhr = appliedCoupon?.discountKhr || 0;
  const freeThreshold = 400000;
  const deliveryFeeKhr =
    subtotalKhr - discountKhr >= freeThreshold
      ? 0
      : shippingMethod === 'EXPRESS'
        ? 12000
        : isPhnomPenh
          ? 6000
          : 10000;
  const totalKhr = Math.max(100, subtotalKhr - discountKhr + deliveryFeeKhr);

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    const res = await fetch('/api/v1/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: couponInput.trim(), subtotalKhr }),
    });
    const data = (await res.json()) as { valid?: boolean; coupon?: { code: string; discountKhr: number }; error?: string };
    if (!res.ok || !data.coupon) {
      notify(data.error || 'Invalid coupon', 'error');
      setAppliedCoupon(null);
      return;
    }
    setAppliedCoupon(data.coupon);
    notify(`Coupon ${data.coupon.code} applied`, 'success');
  };

  const handleCreateOrderAndKhqr = async () => {
    setSubmitting(true);
    setVerifyMsg(null);
    try {
      const res = await optionalAuthFetch('/api/v1/orders', {
        method: 'POST',
        headers: { 'x-guest-token': getGuestToken() },
        body: JSON.stringify({
          items: selectedItems.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
          shippingAddress: {
            fullName,
            phone,
            email,
            province,
            district,
            commune,
            village,
            streetAddress,
            deliveryInstructions,
          },
          shippingMethod,
          couponCode: appliedCoupon?.code || null,
        }),
      });
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        notify(data.error || 'Unable to place order', 'error');
        return;
      }
      setOrder(data.order);
      await refreshCart();

      // Generate official Bakong KHQR on backend
      const qrRes = await optionalAuthFetch('/api/v1/payments/khqr', {
        method: 'POST',
        body: JSON.stringify({
          orderNumber: data.order.orderNumber,
          idempotencyKey: `KHQR-${data.order.orderNumber}`,
        }),
      });
      const qrData = (await qrRes.json()) as { payment?: PaymentRecord; error?: string };
      if (!qrRes.ok || !qrData.payment) {
        notify(qrData.error || 'Failed to generate Bakong KHQR', 'error');
        return;
      }
      setPayment(qrData.payment);
      setStep('khqr');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!payment) return;
    setVerifying(true);
    setVerifyMsg(null);
    try {
      const res = await optionalAuthFetch(`/api/v1/payments/${payment.id}/verify`, { method: 'POST' });
      const data = (await res.json()) as {
        verified?: boolean;
        gatewayConfigured?: boolean;
        status?: string;
        message?: string;
        payment?: PaymentRecord;
      };
      setGatewayConfigured(data.gatewayConfigured !== false);
      setVerifyMsg(data.message || 'Checked Bakong status');
      if (data.payment) setPayment((prev) => (prev ? { ...prev, ...data.payment } : prev));
      if (data.verified && order) {
        notify(lang === 'km' ? 'ការទូទាត់បានជោគជ័យ!' : 'Bakong payment verified!', 'success');
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleRegenerateKhqr = async () => {
    if (!order) return;
    const qrRes = await optionalAuthFetch('/api/v1/payments/khqr', {
      method: 'POST',
      body: JSON.stringify({
        orderNumber: order.orderNumber,
        idempotencyKey: `KHQR-${order.orderNumber}-${Date.now()}`,
      }),
    });
    const qrData = (await qrRes.json()) as { payment?: PaymentRecord };
    if (qrRes.ok && qrData.payment) {
      setPayment(qrData.payment);
      setVerifyMsg(null);
    }
  };

  const handleCancelPayment = async () => {
    if (!payment) return;
    await optionalAuthFetch(`/api/v1/payments/${payment.id}/cancel`, { method: 'POST' });
    setPayment((p) => (p ? { ...p, status: 'FAILED' } : p));
    notify(lang === 'km' ? 'ការទូទាត់ត្រូវបានបោះបង់' : 'Payment cancelled', 'info');
  };

  if (step !== 'khqr' && selectedItems.length === 0) {
    return (
      <div className="max-w-[900px] mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-neutral-900">
          {lang === 'km' ? 'មិនមានទំនិញសម្រាប់ទូទាត់' : 'No items selected for checkout'}
        </h1>
        <button type="button" onClick={() => navigate('/shop')} className="px-5 py-2.5 text-sm bg-green-600 text-white rounded-lg">
          {t(lang, 'shopNow')}
        </button>
      </div>
    );
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Stepper */}
      <div className="flex items-center justify-between border-b border-[#E5E5E0] pb-4 text-xs sm:text-sm">
        <div className={`font-semibold ${step === 'address' ? 'text-green-600' : 'text-neutral-500'}`}>
          01. {lang === 'km' ? 'ព័ត៌មាន និងអាសយដ្ឋានដឹកជញ្ជូន' : 'Customer & Delivery Address'}
        </div>
        <div className={`font-semibold ${step === 'summary' ? 'text-green-600' : 'text-neutral-500'}`}>
          02. {lang === 'km' ? 'វិធីសាស្ត្រដឹកជញ្ជូន និងសង្ខេប' : 'Shipping & Review'}
        </div>
        <div className={`font-semibold ${step === 'khqr' ? 'text-green-600' : 'text-neutral-500'}`}>
          03. {lang === 'km' ? 'ទូទាត់តាម Bakong KHQR' : 'Bakong KHQR Settlement'}
        </div>
      </div>

      {step === 'address' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-5">
            <h2 className="font-display text-xl font-bold text-neutral-900">
              {lang === 'km' ? 'អាសយដ្ឋានដឹកជញ្ជូននៅកម្ពុជា' : 'Cambodia Delivery Information'}
            </h2>

            {savedAddresses.length > 0 && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-600">
                  {lang === 'km' ? 'ប្រើអាសយដ្ឋានដែលបានរក្សាទុក' : 'Saved Addresses'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {savedAddresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => {
                        setFullName(addr.fullName);
                        setPhone(addr.phone);
                        setProvince(addr.province);
                        setDistrict(addr.district);
                        setCommune(addr.commune);
                        setVillage(addr.village);
                        setStreetAddress(addr.streetAddress);
                        setDeliveryInstructions(addr.deliveryInstructions);
                      }}
                      className="px-3 py-1.5 text-xs border border-[#E5E5E0] rounded-lg hover:border-green-600"
                    >
                      {addr.label} · {addr.district}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {lang === 'km' ? 'ឈ្មោះពេញ *' : 'Full Name *'}
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {lang === 'km' ? 'លេខទូរស័ព្ទ *' : 'Phone Number *'}
                </label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="012 345 678"
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {lang === 'km' ? 'រាជធានី / ខេត្ត *' : 'Province / Municipality *'}
                </label>
                <select
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg bg-white"
                >
                  {CAMBODIA_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {lang === 'km' ? 'ខណ្ឌ / ស្រុក *' : 'District / Khan *'}
                </label>
                <input
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="Daun Penh / Chamkarmon"
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {lang === 'km' ? 'សង្កាត់ / ឃុំ' : 'Commune / Sangkat'}
                </label>
                <input
                  value={commune}
                  onChange={(e) => setCommune(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {lang === 'km' ? 'ភូមិ' : 'Village'}
                </label>
                <input
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {lang === 'km' ? 'អាសយដ្ឋានផ្លូវ និងលេខផ្ទះ *' : 'Street Address & House No. *'}
                </label>
                <input
                  required
                  value={streetAddress}
                  onChange={(e) => setStreetAddress(e.target.value)}
                  placeholder="St. 240, House 18B"
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {lang === 'km' ? 'ការណែនាំសម្រាប់អ្នកដឹកជញ្ជូន' : 'Delivery Instructions'}
                </label>
                <textarea
                  rows={2}
                  value={deliveryInstructions}
                  onChange={(e) => setDeliveryInstructions(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!fullName.trim() || !phone.trim() || !district.trim() || !streetAddress.trim()) {
                  notify(lang === 'km' ? 'សូមបំពេញព័ត៌មានចាំបាច់ទាំងអស់' : 'Please fill all required address fields', 'error');
                  return;
                }
                setStep('summary');
              }}
              className="w-full py-3 px-4 text-sm font-medium bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              {lang === 'km' ? 'បន្តទៅការពិនិត្យការបញ្ជាទិញ' : 'Continue to Shipping & Summary'}
            </button>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-4 h-fit">
            <h3 className="font-semibold text-neutral-900">
              {lang === 'km' ? 'សង្ខេបទំនិញ' : 'Order Items'} ({selectedItems.length})
            </h3>
            <div className="divide-y divide-neutral-100">
              {selectedItems.map((it) => (
                <div key={it.id} className="py-3 flex justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium text-neutral-900 truncate">{lang === 'km' ? it.nameKm : it.nameEn}</div>
                    <div className="text-xs text-neutral-500 font-mono-num">Qty {it.quantity}</div>
                  </div>
                  <div className="font-mono-num font-medium shrink-0">
                    {formatDualPrice(it.unitPriceKhr * it.quantity, currency).primary}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {step === 'summary' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-6">
            <h2 className="font-display text-xl font-bold text-neutral-900">
              {lang === 'km' ? 'ជ្រើសរើសការដឹកជញ្ជូន' : 'Select Shipping Method'}
            </h2>

            <div className="space-y-3">
              <label className="flex items-center justify-between p-4 border border-[#E5E5E0] rounded-xl cursor-pointer hover:border-green-600">
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="shipping"
                    checked={shippingMethod === 'STANDARD'}
                    onChange={() => setShippingMethod('STANDARD')}
                  />
                  <div>
                    <div className="text-sm font-semibold text-neutral-900">
                      {isPhnomPenh
                        ? lang === 'km'
                          ? 'ដឹកជញ្ជូនស្តង់ដារភ្នំពេញ (១ ថ្ងៃ)'
                          : 'Phnom Penh Standard Courier (24h)'
                        : lang === 'km'
                          ? 'ដឹកជញ្ជូនតាមខេត្ត (២៤-៤៨ ម៉ោង)'
                          : 'Provincial Express Courier (24–48h)'}
                    </div>
                    <div className="text-xs text-neutral-500">
                      {lang === 'km' ? 'ឥតគិតថ្លៃសម្រាប់ការទិញលើស ៤០០,០០០ ៛' : 'Free for orders over 400,000 ៛'}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num text-sm font-semibold">
                  {subtotalKhr - discountKhr >= freeThreshold ? 'FREE' : isPhnomPenh ? '6,000 ៛' : '10,000 ៛'}
                </span>
              </label>

              {isPhnomPenh && (
                <label className="flex items-center justify-between p-4 border border-[#E5E5E0] rounded-xl cursor-pointer hover:border-green-600">
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="shipping"
                      checked={shippingMethod === 'EXPRESS'}
                      onChange={() => setShippingMethod('EXPRESS')}
                    />
                    <div>
                      <div className="text-sm font-semibold text-neutral-900">
                        {lang === 'km' ? 'ដឹកជញ្ជូនរហ័សក្នុងថ្ងៃតែមួយ' : 'Phnom Penh Same-Day Express (3h)'}
                      </div>
                      <div className="text-xs text-neutral-500">
                        {lang === 'km' ? 'ដឹកផ្ទាល់ដល់ទីតាំងក្នុងរាជធានីភ្នំពេញ' : 'Direct rider dispatch within Phnom Penh'}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-num text-sm font-semibold">
                    {subtotalKhr - discountKhr >= freeThreshold ? 'FREE' : '12,000 ៛'}
                  </span>
                </label>
              )}
            </div>

            <div className="p-4 bg-[#F9F9F7] border border-[#E5E5E0] rounded-xl space-y-2 text-sm">
              <div className="flex items-center gap-2 font-semibold text-neutral-900">
                <QrCode className="w-4 h-4 text-green-600" />
                <span>{lang === 'km' ? 'វិធីសាស្ត្រទូទាត់៖ Bakong KHQR តែប៉ុណ្ណោះ' : 'Payment Method: Bakong KHQR Exclusive'}</span>
              </div>
              <p className="text-xs text-neutral-600">
                {lang === 'km'
                  ? 'យើងទទួលការទូទាត់តាមរយៈ Bakong KHQR ប៉ុណ្ណោះ (មិនទទួលកាត ឬទូទាត់ពេលទទួលទំនិញទេ)។'
                  : 'All marketplace orders settle exclusively via Cambodia’s official Bakong KHQR system.'}
              </p>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep('address')}
                className="px-4 py-3 text-sm border border-[#E5E5E0] rounded-lg"
              >
                {lang === 'km' ? 'ត្រឡប់ក្រោយ' : 'Back'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCreateOrderAndKhqr()}
                className="flex-1 py-3 px-4 text-sm font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-neutral-300"
              >
                {submitting
                  ? lang === 'km'
                    ? 'កំពុងបង្កើត KHQR...'
                    : 'Generating Official KHQR...'
                  : lang === 'km'
                    ? 'បញ្ជាក់ការបញ្ជាទិញ និងបង្កើត Bakong KHQR'
                    : 'Confirm Order & Generate Bakong KHQR'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-4 h-fit">
            <h3 className="font-semibold text-neutral-900">{lang === 'km' ? 'សង្ខេបទឹកប្រាក់' : 'Financial Summary'}</h3>

            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="ANGKOR10 / PHNOM8000"
                className="flex-1 px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg uppercase"
              />
              <button
                type="button"
                onClick={() => void handleApplyCoupon()}
                className="px-4 py-2 text-xs font-medium bg-neutral-900 text-white rounded-lg"
              >
                {lang === 'km' ? 'ប្រើកូដ' : 'Apply'}
              </button>
            </div>

            <div className="space-y-2 text-sm border-t border-neutral-100 pt-3">
              <div className="flex justify-between">
                <span className="text-neutral-600">{t(lang, 'subtotal')}</span>
                <span className="font-mono-num">{formatDualPrice(subtotalKhr, currency).primary}</span>
              </div>
              {discountKhr > 0 && (
                <div className="flex justify-between text-green-600">
                  <span>
                    {t(lang, 'discount')} ({appliedCoupon?.code})
                  </span>
                  <span className="font-mono-num">-{formatDualPrice(discountKhr, currency).primary}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-neutral-600">{t(lang, 'deliveryFee')}</span>
                <span className="font-mono-num">{formatDualPrice(deliveryFeeKhr, currency).primary}</span>
              </div>
              <div className="flex justify-between pt-3 border-t border-neutral-200 font-bold text-base">
                <span>{t(lang, 'total')}</span>
                <div className="text-right">
                  <div className="font-mono-num text-neutral-900">{formatDualPrice(totalKhr, currency).primary}</div>
                  <div className="text-xs font-normal text-neutral-500 font-mono-num">
                    {formatDualPrice(totalKhr, currency).secondary}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 'khqr' && order && payment && (
        <div className="max-w-3xl mx-auto bg-white border border-[#E5E5E0] rounded-2xl overflow-hidden">
          <div className="bg-[#D9232E] text-white px-6 py-4 flex items-center justify-between">
            <div>
              <div className="font-display text-lg font-bold tracking-tight">KHQR · Bakong Payment</div>
              <div className="text-xs text-white/90">
                {order.orderNumber} · {payment.paymentRef}
              </div>
            </div>
            <div className="text-right font-mono-num">
              <div className="text-xs text-white/80">{lang === 'km' ? 'ទឹកប្រាក់ត្រូវបង់' : 'Amount Due'}</div>
              <div className="text-xl font-bold">{payment.amountKhr.toLocaleString()} ៛</div>
            </div>
          </div>

          <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-6 flex flex-col items-center justify-center p-5 bg-[#F9F9F7] border border-[#E5E5E0] rounded-xl space-y-3">
              {payment.status === 'PAID' ? (
                <div className="py-10 text-center space-y-3">
                  <CheckCircle2 className="w-14 h-14 text-green-600 mx-auto" />
                  <div className="font-display text-lg font-bold text-green-600">
                    {lang === 'km' ? 'ទូទាត់ប្រាក់ជោគជ័យ!' : 'Payment Verified & Settled'}
                  </div>
                  <p className="text-xs text-neutral-600 font-mono-num">
                    Bakong Ref: {payment.bakongTxHash || payment.khqrMd5}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(`/orders/${order.orderNumber}?phone=${encodeURIComponent(order.customerPhone)}`)}
                    className="px-5 py-2.5 text-sm font-medium bg-green-600 text-white rounded-lg"
                  >
                    {lang === 'km' ? 'មើលវិក្កយបត្រ និងតាមដានការដឹកជញ្ជូន' : 'View Receipt & Track Order'}
                  </button>
                </div>
              ) : (
                <>
                  <div className="text-xs font-semibold text-neutral-800">{payment.merchantName}</div>
                  {payment.qrSvgDataUrl && (
                    <img
                      src={payment.qrSvgDataUrl}
                      alt="Official Bakong KHQR Code"
                      className="w-60 h-60 rounded-lg border border-neutral-200 bg-white p-2"
                    />
                  )}
                  <div className="text-base text-neutral-500 font-mono-num text-center">
                    {payment.merchantAccount} · MD5: {payment.khqrMd5.slice(0, 12)}...
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-mono-num text-neutral-700">
                    <Clock className="w-3.5 h-3.5 text-[#D9232E]" />
                    <span>
                      {payment.status === 'EXPIRED' || secondsLeft === 0
                        ? lang === 'km'
                          ? 'កូដ QR បានផុតកំណត់'
                          : 'QR Expired'
                        : `${lang === 'km' ? 'ផុតកំណត់ក្នុង' : 'Expires in'} ${mm}:${ss}`}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="md:col-span-6 space-y-5">
              <div className="space-y-2">
                <h3 className="font-display text-lg font-bold text-neutral-900">
                  {lang === 'km' ? 'របៀបទូទាត់ប្រាក់តាម Bakong KHQR' : 'How to Pay with Bakong KHQR'}
                </h3>
                <ol className="text-sm text-neutral-600 space-y-2 list-decimal pl-5">
                  <li>
                    {lang === 'km'
                      ? 'បើកកម្មវិធីធនាគារនៅកម្ពុជា (Bakong, ABA, ACLEDA, Wing, Sathapana, Canadia)។'
                      : 'Open your Cambodian banking app (Bakong, ABA, ACLEDA, Wing, Sathapana, or Canadia).'}
                  </li>
                  <li>
                    {lang === 'km'
                      ? 'ជ្រើសរើស Scan KHQR រួចស្កេនកូដ QR ខាងឆ្វេង។'
                      : 'Select KHQR Scan and scan the generated QR code.'}
                  </li>
                  <li>
                    {lang === 'km'
                      ? 'ផ្ទៀងផ្ទាត់ឈ្មោះ AngkorMart Cambodia និងចំនួនប្រាក់ជាប្រាក់រៀល រួចបញ្ជាក់ការបង់ប្រាក់។'
                      : 'Confirm merchant AngkorMart Cambodia and exact KHR amount, then authorize payment.'}
                  </li>
                  <li>
                    {lang === 'km'
                      ? 'ចុចប៊ូតុង “ផ្ទៀងផ្ទាត់ការទូទាត់” ខាងក្រោមដើម្បីបញ្ជាក់ជាមួយម៉ាស៊ីនមេ NBC។'
                      : 'Click "Verify Payment Status" below to run server-side NBC Bakong API settlement verification.'}
                  </li>
                </ol>
              </div>

              {verifyMsg && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                    !gatewayConfigured
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : payment.status === 'PAID'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-neutral-50 border-neutral-200 text-neutral-700'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{verifyMsg}</span>
                </div>
              )}

              {payment.status !== 'PAID' && (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={verifying || payment.status === 'EXPIRED' || secondsLeft === 0}
                    onClick={() => void handleVerifyPayment()}
                    className="w-full py-3 px-4 text-sm font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-neutral-300 inline-flex items-center justify-center gap-2"
                  >
                    <RefreshCw className={`w-4 h-4 ${verifying ? 'animate-spin' : ''}`} />
                    <span>{verifying ? (lang === 'km' ? 'កំពុងផ្ទៀងផ្ទាត់...' : 'Checking Bakong API...') : t(lang, 'verifyPayment')}</span>
                  </button>

                  {(payment.status === 'EXPIRED' || secondsLeft === 0) && (
                    <button
                      type="button"
                      onClick={() => void handleRegenerateKhqr()}
                      className="w-full py-2.5 px-4 text-xs font-medium border border-green-600 text-green-600 rounded-lg"
                    >
                      {lang === 'km' ? 'បង្កើត KHQR ថ្មី' : 'Generate Fresh KHQR'}
                    </button>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleCancelPayment()}
                      className="text-xs text-red-600 hover:underline"
                    >
                      {t(lang, 'cancelPayment')}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/orders/${order.orderNumber}?phone=${encodeURIComponent(order.customerPhone)}`)}
                      className="text-xs text-neutral-600 hover:text-neutral-900 underline"
                    >
                      {t(lang, 'orderTracking')}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 text-base text-neutral-500 pt-2 border-t border-neutral-100">
                <ShieldCheck className="w-4 h-4 text-green-600 shrink-0" />
                <span>
                  {lang === 'km'
                    ? 'ការទូទាត់ត្រូវបានផ្ទៀងផ្ទាត់តែតាមម៉ាស៊ីនមេ Bakong Open API ប៉ុណ្ណោះ។'
                    : 'Zero client-side trust: payment status updates strictly via server-side NBC Bakong API verification.'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
