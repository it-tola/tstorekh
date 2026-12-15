import React, { useEffect, useState } from 'react';
import { Bell, CreditCard, Heart, LogOut, MapPin, MessageSquare, Package, Shield, User } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { CAMBODIA_PROVINCES, formatDualPrice, t } from '../../lib/i18n.ts';
import type { Address, Order, PaymentRecord, Product } from '../../types/marketplace.ts';

type AccountTab = 'profile' | 'addresses' | 'orders' | 'payments' | 'wishlist' | 'notifications' | 'support';

interface SupportTicket {
  id: number;
  ticketNumber: string;
  category: string;
  priority: string;
  status: string;
  subject: string;
  createdAt: string;
  messages: Array<{ id: number; message: string; createdAt: string; senderUserId: number }>;
}

interface NotificationRow {
  id: number;
  titleKm: string;
  titleEn: string;
  bodyKm: string;
  bodyEn: string;
  isRead: boolean;
  linkUrl: string;
  createdAt: string;
}

export function AccountPage() {
  const {
    lang,
    setLang,
    currency,
    setCurrency,
    firebaseUser,
    authReady,
    profileLoading,
    profileError,
    authError,
    dbUser,
    roles,
    isStaff,
    loginWithGoogle,
    logoutUser,
    refreshProfile,
    navigate,
    addToCart,
    notify,
  } = useMarketplace();

  const [tab, setTab] = useState<AccountTab>('profile');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [wishlist, setWishlist] = useState<Array<Product & { imageUrl?: string }>>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const [newAddr, setNewAddr] = useState({
    label: 'Home',
    fullName: '',
    phone: '',
    province: CAMBODIA_PROVINCES[0],
    district: '',
    commune: '',
    streetAddress: '',
  });
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState('ORDER');
  const [ticketMessage, setTicketMessage] = useState('');

  useEffect(() => {
    if (dbUser) {
      setFullName(dbUser.fullName);
      setPhone(dbUser.phone);
    }
  }, [dbUser]);

  const loadAccountData = async () => {
    if (!firebaseUser) return;
    try {
      const safeJson = async (url: string) => {
        const r = await authFetch(url);
        if (!r.ok) return {};
        return r.json();
      };
      const [addrR, ordR, payR, wishR, notifR, suppR] = await Promise.all([
        safeJson('/api/v1/account/addresses'),
        safeJson('/api/v1/orders/my-orders'),
        safeJson('/api/v1/account/payments'),
        safeJson('/api/v1/account/wishlist'),
        safeJson('/api/v1/account/notifications'),
        safeJson('/api/v1/account/support'),
      ]);
      setAddresses((addrR as { addresses?: Address[] }).addresses || []);
      setOrders((ordR as { orders?: Order[] }).orders || []);
      setPayments((payR as { payments?: PaymentRecord[] }).payments || []);
      setWishlist((wishR as { items?: Array<Product & { imageUrl?: string }> }).items || []);
      setNotifications((notifR as { notifications?: NotificationRow[] }).notifications || []);
      setTickets((suppR as { tickets?: SupportTicket[] }).tickets || []);
    } catch (err) {
      console.error('Failed to load account data:', err);
    }
  };

  useEffect(() => {
    void loadAccountData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUser]);

  if (!authReady || profileLoading) {
    return (
      <div className="max-w-[1120px] mx-auto px-4 py-12">
        <div className="h-64 bg-white border border-[#E5E5E0] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-[520px] mx-auto px-4 py-20 text-center space-y-5">
        <div className="bg-white border border-[#E5E5E0] rounded-2xl p-8 space-y-4">
          <User className="w-10 h-10 text-green-600 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-neutral-900">
            {lang === 'km' ? 'ចូលគណនី AngkorMart របស់អ្នក' : 'Sign in to Your Account'}
          </h1>
          <p className="text-sm text-neutral-600">
            {lang === 'km'
              ? 'គ្រប់គ្រងអាសយដ្ឋាន ការបញ្ជាទិញ វិក្កយបត្រ Bakong និងជំនួយអតិថិជន។'
              : 'Access your Cambodian address book, order timeline, Bakong receipts, wishlist, and support tickets.'}
          </p>
          {authError && (
            <div className="p-3 text-xs text-left bg-red-50 border border-red-200 text-red-800 rounded-lg">
              {authError}
            </div>
          )}
          <button
            type="button"
            onClick={() => void loginWithGoogle()}
            className="w-full py-3 px-4 text-sm font-medium bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            {lang === 'km' ? 'ចូលគណនីតាម Google' : 'Continue with Google'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="text-xs text-neutral-500 hover:text-neutral-900 underline"
          >
            {lang === 'km' ? 'ចូលផ្ទាំងគ្រប់គ្រងសម្រាប់បុគ្គលិក (/admin)' : 'Staff Admin Portal (/admin)'}
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/v1/account/profile', {
      method: 'PATCH',
      body: JSON.stringify({ fullName, phone, preferredLanguage: lang, preferredCurrency: currency }),
    });
    if (res.ok) {
      await refreshProfile();
      notify(lang === 'km' ? 'បានរក្សាទុកព័ត៌មានគណនី' : 'Profile updated', 'success');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/v1/account/addresses', {
      method: 'POST',
      body: JSON.stringify(newAddr),
    });
    if (res.ok) {
      setNewAddr({
        label: 'Home',
        fullName: '',
        phone: '',
        province: CAMBODIA_PROVINCES[0],
        district: '',
        commune: '',
        streetAddress: '',
      });
      notify(lang === 'km' ? 'បានបន្ថែមអាសយដ្ឋានថ្មី' : 'Address saved', 'success');
      await loadAccountData();
    }
  };

  const handleDeleteAddress = async (id: number) => {
    await authFetch(`/api/v1/account/addresses/${id}`, { method: 'DELETE' });
    await loadAccountData();
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/v1/account/support', {
      method: 'POST',
      body: JSON.stringify({ subject: ticketSubject, category: ticketCategory, message: ticketMessage }),
    });
    if (res.ok) {
      setTicketSubject('');
      setTicketMessage('');
      notify(lang === 'km' ? 'បានបញ្ជូនសំណើជំនួយ' : 'Support ticket submitted', 'success');
      await loadAccountData();
    }
  };

  const unreadNotifs = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
      <aside className="lg:col-span-3 bg-white border border-[#E5E5E0] rounded-2xl p-4 h-fit space-y-1">
        <div className="p-3 border-b border-neutral-100 mb-2">
          <div className="font-semibold text-sm text-neutral-900 truncate">{dbUser?.fullName || firebaseUser.email}</div>
          <div className="text-xs text-neutral-500 truncate">{firebaseUser.email}</div>
          <div className="text-base text-green-600 mt-1 font-mono-num">{roles.join(', ') || 'CUSTOMER'}</div>
          {isStaff && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="mt-2.5 w-full py-2 px-3 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors"
            >
              {lang === 'km' ? 'បើកផ្ទាំងគ្រប់គ្រង Admin' : 'Open Admin Dashboard'}
            </button>
          )}
        </div>

        {(
          [
            ['profile', lang === 'km' ? 'ព័ត៌មានផ្ទាល់ខ្លួន' : 'Profile & Security', User],
            ['addresses', lang === 'km' ? 'សៀវភៅអាសយដ្ឋាន' : 'Address Book', MapPin],
            ['orders', lang === 'km' ? 'ប្រវត្តិការបញ្ជាទិញ' : 'Order History', Package],
            ['payments', lang === 'km' ? 'ប្រវត្តិទូទាត់ Bakong' : 'Payments & Receipts', CreditCard],
            ['wishlist', lang === 'km' ? 'បញ្ជីប្រាថ្នា' : 'Wishlist', Heart],
            ['notifications', `${lang === 'km' ? 'ការជូនដំណឹង' : 'Notifications'} (${unreadNotifs})`, Bell],
            ['support', lang === 'km' ? 'ជំនួយអតិថិជន' : 'Support Tickets', MessageSquare],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`w-full px-3 py-2.5 text-sm rounded-lg flex items-center gap-2.5 text-left transition-colors ${
              tab === key ? 'bg-green-600 text-white font-medium' : 'text-neutral-700 hover:bg-[#F9F9F7]'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={() => void logoutUser()}
          className="w-full px-3 py-2.5 text-sm rounded-lg flex items-center gap-2.5 text-red-600 hover:bg-red-50 mt-3"
        >
          <LogOut className="w-4 h-4" />
          <span>{t(lang, 'signOut')}</span>
        </button>
      </aside>

      <main className="lg:col-span-9 bg-white border border-[#E5E5E0] rounded-2xl p-6 sm:p-8 space-y-6">
        {profileError && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
            <span>Account sync notice: {profileError}</span>
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="px-3 py-1.5 bg-amber-900 text-white rounded-lg font-medium"
            >
              Retry Sync
            </button>
          </div>
        )}
        {isStaff && (
          <div className="p-4 bg-slate-900 text-white rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              <div className="font-semibold text-sm">
                {lang === 'km' ? 'សិទ្ធិអ្នកគ្រប់គ្រងប្រព័ន្ធត្រូវបានបើក' : 'Administrator Access Active'} ({roles.join(', ')})
              </div>
              <div className="text-slate-300 mt-0.5">{firebaseUser.email}</div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="px-4 py-2 text-xs font-semibold bg-white text-slate-900 rounded-lg hover:bg-slate-100"
            >
              {lang === 'km' ? 'ចូលផ្ទាំងគ្រប់គ្រង Admin →' : 'Open Admin Dashboard →'}
            </button>
          </div>
        )}
        {tab === 'profile' && (
          <div className="space-y-6">
            <h2 className="font-display text-xl font-bold text-neutral-900">
              {lang === 'km' ? 'ព័ត៌មានគណនី និងសុវត្ថិភាព' : 'Profile & Session Security'}
            </h2>
            <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Full Name</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Phone</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Language</label>
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value === 'en' ? 'en' : 'km')}
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg bg-white"
                >
                  <option value="km">ខ្មែរ (Khmer)</option>
                  <option value="en">English</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Display Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value === 'USD' ? 'USD' : 'KHR')}
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E0] rounded-lg bg-white"
                >
                  <option value="KHR">KHR (៛)</option>
                  <option value="USD">USD ($)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className="px-5 py-2.5 text-sm font-medium bg-green-600 text-white rounded-lg">
                  {lang === 'km' ? 'រក្សាទុកការផ្លាស់ប្តូរ' : 'Save Changes'}
                </button>
              </div>
            </form>

            <div className="pt-6 border-t border-neutral-100 space-y-2 text-sm">
              <div className="flex items-center gap-2 font-semibold text-neutral-900">
                <Shield className="w-4 h-4 text-green-600" />
                <span>{lang === 'km' ? 'សម័យប្រើប្រាស់បច្ចុប្បន្ន' : 'Active Verified Session'}</span>
              </div>
              <p className="text-xs text-neutral-600 font-mono-num">
                Provider: Google Identity / Firebase Auth · UID: {firebaseUser.uid.slice(0, 12)}...
              </p>
            </div>
          </div>
        )}

        {tab === 'addresses' && (
          <div className="space-y-6">
            <h2 className="font-display text-xl font-bold text-neutral-900">
              {lang === 'km' ? 'សៀវភៅអាសយដ្ឋានកម្ពុជា' : 'Cambodian Address Book'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {addresses.map((a) => (
                <div key={a.id} className="p-4 border border-[#E5E5E0] rounded-xl flex justify-between gap-3 text-sm">
                  <div className="space-y-1">
                    <div className="font-semibold text-neutral-900">{a.label} · {a.fullName}</div>
                    <div className="text-xs text-neutral-600 font-mono-num">{a.phone}</div>
                    <div className="text-xs text-neutral-600">{a.streetAddress}, {a.district}, {a.province}</div>
                  </div>
                  <button type="button" onClick={() => void handleDeleteAddress(a.id)} className="text-xs text-red-600 h-fit">
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddAddress} className="p-5 bg-[#F9F9F7] border border-[#E5E5E0] rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Label (Home / Office)"
                value={newAddr.label}
                onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                className="px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg"
              />
              <input
                required
                placeholder="Full Name"
                value={newAddr.fullName}
                onChange={(e) => setNewAddr({ ...newAddr, fullName: e.target.value })}
                className="px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg"
              />
              <input
                required
                placeholder="Phone"
                value={newAddr.phone}
                onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })}
                className="px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg"
              />
              <select
                value={newAddr.province}
                onChange={(e) => setNewAddr({ ...newAddr, province: e.target.value })}
                className="px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg"
              >
                {CAMBODIA_PROVINCES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <input
                required
                placeholder="District / Khan"
                value={newAddr.district}
                onChange={(e) => setNewAddr({ ...newAddr, district: e.target.value })}
                className="px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg"
              />
              <input
                required
                placeholder="Street Address"
                value={newAddr.streetAddress}
                onChange={(e) => setNewAddr({ ...newAddr, streetAddress: e.target.value })}
                className="px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg"
              />
              <div className="sm:col-span-2">
                <button type="submit" className="px-4 py-2 text-xs font-medium bg-neutral-900 text-white rounded-lg">
                  Save New Address
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === 'orders' && (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-neutral-900">{lang === 'km' ? 'ការបញ្ជាទិញរបស់ខ្ញុំ' : 'Order History'}</h2>
            {orders.length === 0 ? (
              <p className="text-sm text-neutral-500">No orders placed yet.</p>
            ) : (
              <div className="divide-y divide-neutral-100">
                {orders.map((o) => (
                  <div key={o.id} className="py-4 flex flex-wrap items-center justify-between gap-4 text-sm">
                    <div>
                      <div className="font-semibold font-mono-num text-neutral-900">{o.orderNumber}</div>
                      <div className="text-xs text-neutral-500 font-mono-num">
                        {new Date(o.createdAt).toLocaleString()} · {o.status}
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-mono-num font-semibold">{formatDualPrice(o.totalKhr, currency).primary}</span>
                      <button
                        type="button"
                        onClick={() => navigate(`/orders/${o.orderNumber}`)}
                        className="px-3 py-1.5 text-xs font-medium border border-[#E5E5E0] rounded-lg hover:border-green-600"
                      >
                        Track & Receipt
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'payments' && (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-neutral-900">Bakong KHQR Payments</h2>
            {payments.length === 0 ? (
              <p className="text-sm text-neutral-500">No payment transactions yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-neutral-200 text-xs text-neutral-500">
                    <tr>
                      <th className="py-2">Payment Ref</th>
                      <th className="py-2">Order</th>
                      <th className="py-2">Status</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 font-mono-num text-xs">{p.paymentRef}</td>
                        <td className="py-3 font-mono-num text-xs">{p.orderNumber}</td>
                        <td className="py-3 text-xs font-semibold">{p.status}</td>
                        <td className="py-3 text-right font-mono-num">{p.amountKhr.toLocaleString()} ៛</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'wishlist' && (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-neutral-900">{lang === 'km' ? 'បញ្ជីប្រាថ្នា' : 'Saved Wishlist'}</h2>
            {wishlist.length === 0 ? (
              <p className="text-sm text-neutral-500">Your wishlist is empty.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {wishlist.map((p) => (
                  <div key={p.id} className="p-4 border border-[#E5E5E0] rounded-xl flex items-center justify-between gap-3">
                    <div>
                      <button type="button" onClick={() => navigate(`/product/${p.slug}`)} className="font-medium text-sm text-left hover:text-green-600">
                        {lang === 'km' ? p.nameKm : p.nameEn}
                      </button>
                      <div className="text-xs font-mono-num text-neutral-600">{formatDualPrice(p.priceKhr, currency).primary}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void addToCart(p.id, null, 1, true)}
                      className="px-3 py-1.5 text-xs bg-green-600 text-white rounded-lg shrink-0"
                    >
                      Add to Bag
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'notifications' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-neutral-900">Notifications</h2>
              <button
                type="button"
                onClick={async () => {
                  await authFetch('/api/v1/account/notifications/read', { method: 'POST' });
                  await loadAccountData();
                }}
                className="text-xs text-green-600 hover:underline"
              >
                Mark all read
              </button>
            </div>
            <div className="divide-y divide-neutral-100">
              {notifications.length === 0 && <p className="text-sm text-neutral-500">No notifications yet.</p>}
              {notifications.map((n) => (
                <div key={n.id} className="py-3 space-y-1">
                  <div className="text-sm font-semibold text-neutral-900">{lang === 'km' ? n.titleKm : n.titleEn}</div>
                  <div className="text-xs text-neutral-600">{lang === 'km' ? n.bodyKm : n.bodyEn}</div>
                  <div className="text-base text-neutral-400 font-mono-num">{new Date(n.createdAt).toLocaleString()}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'support' && (
          <div className="space-y-6">
            <h2 className="font-display text-xl font-bold text-neutral-900">Customer Support Center</h2>
            <form onSubmit={handleCreateTicket} className="p-4 bg-[#F9F9F7] border border-[#E5E5E0] rounded-xl space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={ticketCategory}
                  onChange={(e) => setTicketCategory(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg"
                >
                  <option value="ORDER">Order Inquiry</option>
                  <option value="PAYMENT">Bakong Payment Inquiry</option>
                  <option value="COMPLAINT">Product / Delivery Complaint</option>
                </select>
                <input
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="Subject"
                  className="sm:col-span-2 px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg"
                />
              </div>
              <textarea
                required
                rows={3}
                value={ticketMessage}
                onChange={(e) => setTicketMessage(e.target.value)}
                placeholder="Describe your order number or question..."
                className="w-full px-3 py-2 text-sm bg-white border border-[#E5E5E0] rounded-lg"
              />
              <button type="submit" className="px-4 py-2 text-xs font-medium bg-green-600 text-white rounded-lg">
                Submit Ticket
              </button>
            </form>

            <div className="space-y-3">
              {tickets.map((tkt) => (
                <div key={tkt.id} className="p-4 border border-[#E5E5E0] rounded-xl space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-num font-semibold text-neutral-900">{tkt.ticketNumber} · {tkt.subject}</span>
                    <span className="text-green-600 font-semibold">{tkt.status}</span>
                  </div>
                  {tkt.messages.map((m) => (
                    <p key={m.id} className="text-xs text-neutral-600 bg-[#F9F9F7] p-2.5 rounded-lg">{m.message}</p>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
