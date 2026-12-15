import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, authFetch, logOut, optionalAuthFetch, signInWithGoogle } from '../lib/firebase.ts';
import { getGuestToken } from '../lib/i18n.ts';
import type { CartItem, Currency, Language, Product, UserProfile } from '../types/marketplace.ts';

interface ToastMessage {
  id: string;
  text: string;
  type: 'info' | 'success' | 'error';
}

interface MarketplaceContextValue {
  path: string;
  navigate: (to: string) => void;
  lang: Language;
  setLang: (lang: Language) => void;
  currency: Currency;
  setCurrency: (currency: Currency) => void;
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  profileLoading: boolean;
  profileError: string | null;
  authError: string | null;
  dbUser: UserProfile | null;
  roles: string[];
  permissions: string[];
  isStaff: boolean;
  loginWithGoogle: () => Promise<void>;
  logoutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  cartItems: CartItem[];
  cartSubtotalKhr: number;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  refreshCart: () => Promise<void>;
  addToCart: (productId: number, variantId?: number | null, quantity?: number, openDrawer?: boolean) => Promise<void>;
  updateCartItem: (itemId: number, patch: { quantity?: number; selected?: boolean }) => Promise<void>;
  removeCartItem: (itemId: number) => Promise<void>;
  recentlyViewed: Product[];
  recordRecentlyViewed: (product: Product) => void;
  notify: (text: string, type?: 'info' | 'success' | 'error') => void;
}

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);

const STAFF_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'MANAGER',
  'PRODUCT_MANAGER',
  'ORDER_MANAGER',
  'FINANCE',
  'CUSTOMER_SUPPORT',
  'INVENTORY_MANAGER',
  'AUDITOR',
];

export function MarketplaceProvider({ children }: { children: React.ReactNode }) {
  const [path, setPath] = useState<string>(() => window.location.pathname + window.location.search);
  const [lang, setLangState] = useState<Language>(() => (localStorage.getItem('am_lang') === 'en' ? 'en' : 'km'));
  const [currency, setCurrencyState] = useState<Currency>(() =>
    localStorage.getItem('am_currency') === 'USD' ? 'USD' : 'KHR',
  );
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [dbUser, setDbUser] = useState<UserProfile | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const refreshInFlightRef = useRef<Promise<void> | null>(null);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [cartSubtotalKhr, setCartSubtotalKhr] = useState(0);
  const [cartOpen, setCartOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<Product[]>(() => {
    try {
      const raw = localStorage.getItem('am_recently_viewed');
      return raw ? (JSON.parse(raw) as Product[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string) => {
    if (to === window.location.pathname + window.location.search) return;
    window.history.pushState({}, '', to);
    setPath(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    localStorage.setItem('am_lang', next);
  }, []);

  const setCurrency = useCallback((next: Currency) => {
    setCurrencyState(next);
    localStorage.setItem('am_currency', next);
  }, []);

  const notify = useCallback((text: string, type: 'info' | 'success' | 'error' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) {
      setDbUser(null);
      setRoles([]);
      setPermissions([]);
      setProfileError(null);
      return;
    }
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }
    setProfileLoading(true);
    setProfileError(null);
    const run = (async () => {
      try {
        const res = await authFetch('/api/v1/auth/me');
        if (res.ok) {
          const data = (await res.json()) as {
            user: UserProfile;
            roles: string[];
            permissions: string[];
          };
          setDbUser(data.user);
          setRoles(data.roles || []);
          setPermissions(data.permissions || []);
          setProfileError(null);
        } else {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          const msg = errBody.error || `Profile sync failed (HTTP ${res.status})`;
          console.error('Profile sync returned HTTP', res.status, msg);
          setProfileError(msg);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to sync account profile';
        console.error('Failed to sync profile:', err);
        setProfileError(msg);
      } finally {
        refreshInFlightRef.current = null;
        setProfileLoading(false);
      }
    })();
    refreshInFlightRef.current = run;
    return run;
  }, []);

  const refreshCart = useCallback(async () => {
    try {
      const res = await optionalAuthFetch('/api/v1/cart', {
        headers: { 'x-guest-token': getGuestToken() },
      });
      if (res.ok) {
        const data = (await res.json()) as { items: CartItem[]; subtotalKhr: number };
        setCartItems(data.items || []);
        setCartSubtotalKhr(data.subtotalKhr || 0);
      }
    } catch (err) {
      console.error('Failed to load cart:', err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await refreshProfile();
      } else {
        setDbUser(null);
        setRoles([]);
        setPermissions([]);
        setProfileError(null);
      }
      setAuthReady(true);
      await refreshCart();
    });
    return () => unsub();
  }, [refreshProfile, refreshCart]);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
      await refreshProfile();
      await refreshCart();
      notify(lang === 'km' ? 'បានចូលគណនីដោយជោគជ័យ' : 'Signed in successfully', 'success');
    } catch (err) {
      console.error('Google sign in error:', err);
      const code = (err as { code?: string })?.code || '';
      const msg =
        code === 'auth/popup-blocked'
          ? 'Browser blocked the Google sign-in popup. Please allow popups for this site and try again.'
          : code === 'auth/popup-closed-by-user'
            ? 'Google sign-in popup was closed before finishing.'
            : err instanceof Error
              ? err.message
              : 'Sign in was cancelled or failed';
      setAuthError(msg);
      notify(lang === 'km' ? 'មិនអាចចូលគណនីបានទេ' : msg, 'error');
    }
  }, [lang, notify, refreshCart, refreshProfile]);

  const logoutUser = useCallback(async () => {
    await logOut();
    setDbUser(null);
    setRoles([]);
    setPermissions([]);
    setProfileError(null);
    setAuthError(null);
    await refreshCart();
    notify(lang === 'km' ? 'បានចាកចេញពីគណនី' : 'Signed out', 'info');
  }, [lang, notify, refreshCart]);

  const addToCart = useCallback(
    async (productId: number, variantId: number | null = null, quantity = 1, openDrawer = true) => {
      const res = await optionalAuthFetch('/api/v1/cart/items', {
        method: 'POST',
        headers: { 'x-guest-token': getGuestToken() },
        body: JSON.stringify({ productId, variantId, quantity }),
      });
      const data = (await res.json()) as { items?: CartItem[]; subtotalKhr?: number; error?: string };
      if (!res.ok) {
        notify(data.error || 'Could not add item to bag', 'error');
        return;
      }
      setCartItems(data.items || []);
      setCartSubtotalKhr(data.subtotalKhr || 0);
      if (openDrawer) setCartOpen(true);
      notify(lang === 'km' ? 'បានបន្ថែមទៅក្នុងកន្ត្រក' : 'Added to your shopping bag', 'success');
    },
    [lang, notify],
  );

  const updateCartItem = useCallback(async (itemId: number, patch: { quantity?: number; selected?: boolean }) => {
    const res = await optionalAuthFetch(`/api/v1/cart/items/${itemId}`, {
      method: 'PATCH',
      headers: { 'x-guest-token': getGuestToken() },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = (await res.json()) as { items: CartItem[]; subtotalKhr: number };
      setCartItems(data.items || []);
      setCartSubtotalKhr(data.subtotalKhr || 0);
    }
  }, []);

  const removeCartItem = useCallback(async (itemId: number) => {
    const res = await optionalAuthFetch(`/api/v1/cart/items/${itemId}`, {
      method: 'DELETE',
      headers: { 'x-guest-token': getGuestToken() },
    });
    if (res.ok) {
      const data = (await res.json()) as { items: CartItem[]; subtotalKhr: number };
      setCartItems(data.items || []);
      setCartSubtotalKhr(data.subtotalKhr || 0);
    }
  }, []);

  const recordRecentlyViewed = useCallback((product: Product) => {
    setRecentlyViewed((prev) => {
      const next = [product, ...prev.filter((p) => p.id !== product.id)].slice(0, 8);
      localStorage.setItem('am_recently_viewed', JSON.stringify(next));
      return next;
    });
  }, []);

  const isStaff = roles.some((r) => STAFF_ROLES.includes(r));

  return (
    <MarketplaceContext.Provider
      value={{
        path,
        navigate,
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
        permissions,
        isStaff,
        loginWithGoogle,
        logoutUser,
        refreshProfile,
        cartItems,
        cartSubtotalKhr,
        cartOpen,
        setCartOpen,
        refreshCart,
        addToCart,
        updateCartItem,
        removeCartItem,
        recentlyViewed,
        recordRecentlyViewed,
        notify,
      }}
    >
      {children}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`px-4 py-3 rounded-lg text-sm font-medium border shadow-sm transition-all ${
                toast.type === 'error'
                  ? 'bg-red-50 text-red-900 border-red-200'
                  : toast.type === 'success'
                    ? 'bg-green-600 text-white border-green-600'
                    : 'bg-white text-neutral-900 border-neutral-200'
              }`}
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}
    </MarketplaceContext.Provider>
  );
}

export function useMarketplace() {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) throw new Error('useMarketplace must be used inside MarketplaceProvider');
  return ctx;
}
