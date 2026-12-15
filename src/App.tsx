import React from 'react';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';
import { AccountPage } from './components/store/AccountPage.tsx';
import { CheckoutAndPaymentPage } from './components/store/CheckoutAndPaymentPage.tsx';
import { HomePage } from './components/store/HomePage.tsx';
import { OrderTrackingPage } from './components/store/OrderTrackingPage.tsx';
import { ProductDetailPage } from './components/store/ProductDetailPage.tsx';
import { ShopPage } from './components/store/ShopPage.tsx';
import { StoreHeaderAndCart } from './components/store/StoreHeaderAndCart.tsx';
import { MarketplaceProvider, useMarketplace } from './context/MarketplaceContext.tsx';

function StoreFooter() {
  const { lang, navigate } = useMarketplace();
  return (
    <footer className="border-t border-[#E5E5E0] bg-white mt-16 print:hidden">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
        <div className="space-y-2">
          <div className="font-display font-bold text-lg text-neutral-900">AngkorMart</div>
          <p className="text-xs text-neutral-600 leading-relaxed">
            {lang === 'km'
              ? 'ផ្សារទំនើបអនឡាញកម្ពុជា ជាមួយការទូទាត់ Bakong KHQR និងការដឹកជញ្ជូន ២៥ ខេត្ត-ក្រុង។'
              : 'Cambodia’s universal marketplace with dual KHR/USD pricing and NBC-verified Bakong KHQR payments.'}
          </p>
        </div>

        <div className="space-y-2">
          <div className="font-semibold text-neutral-900 text-xs uppercase tracking-wider">Marketplace</div>
          <ul className="space-y-1.5 text-xs text-neutral-600">
            <li><button type="button" onClick={() => navigate('/shop')} className="hover:text-neutral-900">Catalog</button></li>
            <li><button type="button" onClick={() => navigate('/orders')} className="hover:text-neutral-900">Order Tracking</button></li>
            <li><button type="button" onClick={() => navigate('/account')} className="hover:text-neutral-900">Customer Account</button></li>
          </ul>
        </div>

        <div className="space-y-2">
          <div className="font-semibold text-neutral-900 text-xs uppercase tracking-wider">Phnom Penh Support</div>
          <ul className="space-y-1.5 text-xs text-neutral-600">
            <li>No. 42 Preah Norodom Blvd, Phnom Penh</li>
            <li className="font-mono-num">+855 23 998 400</li>
            <li>support@angkormart.kh</li>
          </ul>
        </div>

        <div className="space-y-2">
          <div className="font-semibold text-neutral-900 text-xs uppercase tracking-wider">Operations</div>
          <ul className="space-y-1.5 text-xs text-neutral-600">
            <li><button type="button" onClick={() => navigate('/admin')} className="hover:text-neutral-900">Staff Admin Portal (/admin)</button></li>
            <li>Bakong KHQR Exclusive Settlement</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-[#EEEEEA] py-4 px-4 text-center text-xs text-neutral-500">
        © {new Date().getFullYear()} AngkorMart Cambodia. All rights reserved.
      </div>
    </footer>
  );
}

function AppRouter() {
  const { path } = useMarketplace();
  const cleanPath = path.split('?')[0];

  // Completely separated Admin Application (/admin)
  if (cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
    return <AdminDashboard />;
  }

  // Customer Application (/)
  let page: React.ReactNode;
  if (cleanPath === '/' || cleanPath === '') {
    page = <HomePage />;
  } else if (cleanPath === '/shop') {
    page = <ShopPage />;
  } else if (cleanPath.startsWith('/product/')) {
    const slug = decodeURIComponent(cleanPath.slice('/product/'.length));
    page = <ProductDetailPage slug={slug} />;
  } else if (cleanPath === '/checkout') {
    page = <CheckoutAndPaymentPage />;
  } else if (cleanPath === '/orders') {
    page = <OrderTrackingPage />;
  } else if (cleanPath.startsWith('/orders/')) {
    const ordNo = decodeURIComponent(cleanPath.slice('/orders/'.length));
    page = <OrderTrackingPage initialOrderNumber={ordNo} />;
  } else if (cleanPath === '/account') {
    page = <AccountPage />;
  } else {
    page = <HomePage />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F9F7] text-[#171717]">
      <StoreHeaderAndCart />
      <main className="flex-1">{page}</main>
      <StoreFooter />
    </div>
  );
}

export default function App() {
  return (
    <MarketplaceProvider>
      <AppRouter />
    </MarketplaceProvider>
  );
}
