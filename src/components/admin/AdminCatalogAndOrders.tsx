import React, { useEffect, useState } from 'react';
import { Download, Plus, Printer, RefreshCw } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { formatKhr } from '../../lib/i18n.ts';
import type { Category, Order, Product } from '../../types/marketplace.ts';

export function AdminProductsView() {
  const { notify } = useMarketplace();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({
    sku: '',
    nameEn: '',
    nameKm: '',
    categoryId: 1,
    priceKhr: 100000,
    stockQty: 10,
    discountPercent: 0,
    descriptionEn: '',
    imageUrl: '/src/assets/images/cat_electronics_tech_1797355233424.jpg',
    isFeatured: true,
    isTrending: false,
    isFlashSale: false,
  });

  const load = async () => {
    const res = await authFetch('/api/v1/admin/products');
    if (res.ok) {
      const data = (await res.json()) as { products: Product[]; categories: Category[] };
      setProducts(data.products || []);
      setCategories(data.categories || []);
      if (data.categories?.[0] && !editing) {
        setForm((f) => ({ ...f, categoryId: data.categories[0].id }));
      }
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editing ? `/api/v1/admin/products/${editing.id}` : '/api/v1/admin/products';
    const method = editing ? 'PUT' : 'POST';
    const res = await authFetch(url, { method, body: JSON.stringify(form) });
    if (res.ok) {
      notify(editing ? 'Product updated' : 'Product created', 'success');
      setShowForm(false);
      setEditing(null);
      await load();
    } else {
      const err = (await res.json()) as { error?: string };
      notify(err.error || 'Failed to save product', 'error');
    }
  };

  const toggleActive = async (p: Product) => {
    const res = await authFetch(`/api/v1/admin/products/${p.id}`, {
      method: 'PUT',
      body: JSON.stringify({ isActive: !p.isActive }),
    });
    if (res.ok) {
      notify(`Product ${p.isActive ? 'deactivated' : 'activated'}`, 'info');
      await load();
    }
  };

  const exportCsv = () => {
    const headers = ['SKU', 'Name (EN)', 'Price KHR', 'Stock', 'Sold', 'Active'];
    const rows = products.map((p) => [p.sku, `"${p.nameEn.replace(/"/g, '""')}"`, p.priceKhr, p.stockQty, p.soldCount, p.isActive]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `angkormart-products-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const filtered = products.filter(
    (p) =>
      p.nameEn.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Product & Inventory Catalog</h1>
          <p className="text-xs text-slate-500">{products.length} total SKUs across 20 categories</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="px-3 py-2 text-xs font-medium border border-slate-200 bg-white rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setForm({
                sku: `AM-NEW-${Date.now().toString().slice(-4)}`,
                nameEn: '',
                nameKm: '',
                categoryId: categories[0]?.id || 1,
                priceKhr: 100000,
                stockQty: 10,
                discountPercent: 0,
                descriptionEn: '',
                imageUrl: '/src/assets/images/cat_electronics_tech_1797355233424.jpg',
                isFeatured: true,
                isTrending: false,
                isFlashSale: false,
              });
              setShowForm(true);
            }}
            className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> New Product
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <input
            required
            placeholder="SKU"
            value={form.sku}
            onChange={(e) => setForm({ ...form, sku: e.target.value })}
            disabled={Boolean(editing)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num"
          />
          <input
            required
            placeholder="Product Name (English)"
            value={form.nameEn}
            onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <input
            placeholder="Product Name (Khmer)"
            value={form.nameKm}
            onChange={(e) => setForm({ ...form, nameKm: e.target.value })}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <select
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.nameEn}</option>
            ))}
          </select>
          <input
            required
            type="number"
            placeholder="Price (KHR)"
            value={form.priceKhr}
            onChange={(e) => setForm({ ...form, priceKhr: Number(e.target.value) })}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num"
          />
          <input
            required
            type="number"
            placeholder="Stock Quantity"
            value={form.stockQty}
            onChange={(e) => setForm({ ...form, stockQty: Number(e.target.value) })}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num"
          />
          <input
            placeholder="Image Path"
            value={form.imageUrl}
            onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
            className="sm:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <input
            type="number"
            placeholder="Discount %"
            value={form.discountPercent}
            onChange={(e) => setForm({ ...form, discountPercent: Number(e.target.value) })}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num"
          />
          <textarea
            rows={2}
            placeholder="Description (English)"
            value={form.descriptionEn}
            onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })}
            className="sm:col-span-3 px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <div className="sm:col-span-3 flex items-center justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs border border-slate-200 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg">
              {editing ? 'Update Product' : 'Create Product'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by SKU or product name..."
            className="w-full max-w-sm px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2.5">SKU</th>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5 text-right">Price (KHR)</th>
                <th className="px-4 py-2.5 text-right">Stock</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono-num text-xs text-slate-600">{p.sku}</td>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{p.nameEn}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{p.category?.nameEn}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num">{formatKhr(p.priceKhr)}</td>
                  <td className={`px-4 py-2.5 text-right font-mono-num font-semibold ${p.stockQty <= 0 ? 'text-red-600' : p.stockQty <= p.lowStockThreshold ? 'text-amber-600' : 'text-slate-900'}`}>
                    {p.stockQty}
                  </td>
                  <td className="px-4 py-2.5 text-xs">{p.isActive ? 'Active' : 'Inactive'}</td>
                  <td className="px-4 py-2.5 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(p);
                        setForm({
                          sku: p.sku,
                          nameEn: p.nameEn,
                          nameKm: p.nameKm,
                          categoryId: p.categoryId,
                          priceKhr: p.priceKhr,
                          stockQty: p.stockQty,
                          discountPercent: p.discountPercent,
                          descriptionEn: p.descriptionEn,
                          imageUrl: p.images?.[0]?.url || '',
                          isFeatured: p.isFeatured,
                          isTrending: p.isTrending,
                          isFlashSale: p.isFlashSale,
                        });
                        setShowForm(true);
                      }}
                      className="text-xs text-slate-700 hover:text-slate-950 underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleActive(p)}
                      className="text-xs text-slate-500 hover:text-slate-900"
                    >
                      {p.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminCategoriesView() {
  const { notify } = useMarketplace();
  const [categories, setCategories] = useState<Category[]>([]);
  const [nameEn, setNameEn] = useState('');
  const [nameKm, setNameKm] = useState('');

  const load = async () => {
    const res = await authFetch('/api/v1/admin/categories');
    if (res.ok) {
      const data = (await res.json()) as { categories: Category[] };
      setCategories(data.categories || []);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/v1/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ nameEn, nameKm: nameKm || nameEn, sortOrder: categories.length + 1 }),
    });
    if (res.ok) {
      setNameEn('');
      setNameKm('');
      notify('Category added', 'success');
      await load();
    }
  };

  const toggleCat = async (c: Category) => {
    await authFetch(`/api/v1/admin/categories/${c.id}`, {
      method: 'PUT',
      body: JSON.stringify({ isActive: !c.isActive }),
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-slate-900">Category Directory</h1>
      <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3">
        <input
          required
          placeholder="Category Name (English)"
          value={nameEn}
          onChange={(e) => setNameEn(e.target.value)}
          className="flex-1 min-w-[200px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
        />
        <input
          placeholder="Category Name (Khmer)"
          value={nameKm}
          onChange={(e) => setNameKm(e.target.value)}
          className="flex-1 min-w-[200px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
        />
        <button type="submit" className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg">
          Add Category
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Order</th>
              <th className="px-4 py-2.5">English Name</th>
              <th className="px-4 py-2.5">Khmer Name</th>
              <th className="px-4 py-2.5">Slug</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {categories.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-2.5 font-mono-num text-xs">{c.sortOrder}</td>
                <td className="px-4 py-2.5 font-medium text-slate-900">{c.nameEn}</td>
                <td className="px-4 py-2.5 text-slate-700">{c.nameKm}</td>
                <td className="px-4 py-2.5 font-mono-num text-xs text-slate-500">{c.slug}</td>
                <td className="px-4 py-2.5 text-xs">{c.isActive ? 'Active' : 'Disabled'}</td>
                <td className="px-4 py-2.5 text-right">
                  <button type="button" onClick={() => void toggleCat(c)} className="text-xs underline text-slate-700">
                    {c.isActive ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminOrdersView() {
  const { notify } = useMarketplace();
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [nextStatus, setNextStatus] = useState('CONFIRMED');
  const [reason, setReason] = useState('');

  const load = async () => {
    const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
    const res = await authFetch(`/api/v1/admin/orders${qs}`);
    if (res.ok) {
      const data = (await res.json()) as { orders: Order[] };
      setOrders(data.orders || []);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const res = await authFetch(`/api/v1/admin/orders/${selectedOrder.id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus, reason }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(data.error || 'Status update rejected', 'error');
      return;
    }
    notify(`Order ${selectedOrder.orderNumber} updated to ${nextStatus}`, 'success');
    setReason('');
    setSelectedOrder(null);
    await load();
  };

  const exportCsv = () => {
    const headers = ['Order Number', 'Customer', 'Phone', 'Province', 'Status', 'Total KHR', 'Created'];
    const rows = orders.map((o) => [
      o.orderNumber,
      `"${o.customerName}"`,
      o.customerPhone,
      `"${o.shippingAddressJson.province}"`,
      o.status,
      o.totalKhr,
      o.createdAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `angkormart-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-bold text-slate-900">Order Fulfillment & Tracking</h1>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="">All Statuses</option>
            {['AWAITING_PAYMENT', 'PAID', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REFUNDED'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={exportCsv}
            className="px-3 py-2 text-xs font-medium border border-slate-200 bg-white rounded-lg inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="p-2 border border-slate-200 bg-white rounded-lg"
            aria-label="Refresh orders"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {selectedOrder && (
        <div className="bg-white border border-slate-300 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-900 font-mono-num">
                Manage {selectedOrder.orderNumber} ({selectedOrder.status})
              </h2>
              <p className="text-xs text-slate-500">
                {selectedOrder.customerName} · {selectedOrder.customerPhone} · {selectedOrder.shippingAddressJson.province}
              </p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => window.print()} className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg inline-flex items-center gap-1">
                <Printer className="w-3.5 h-3.5" /> Print Invoice
              </button>
              <button type="button" onClick={() => setSelectedOrder(null)} className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg">
                Close
              </button>
            </div>
          </div>

          <form onSubmit={handleUpdateStatus} className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-slate-100">
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="sm:col-span-3 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              {['CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REFUNDED'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Mandatory audit reason (e.g., Dispatched via Virak Buntham #VB9821)"
              className="sm:col-span-7 px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <button type="submit" className="sm:col-span-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg">
              Update Status
            </button>
          </form>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Order No.</th>
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-4 py-2.5">Province</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Total (KHR)</th>
                <th className="px-4 py-2.5 text-right">Created</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No orders found for this filter.
                  </td>
                </tr>
              )}
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono-num text-xs font-semibold text-slate-900">{o.orderNumber}</td>
                  <td className="px-4 py-2.5 text-xs">{o.customerName}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{o.shippingAddressJson.province}</td>
                  <td className="px-4 py-2.5 text-xs font-medium">{o.status}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num">{formatKhr(o.totalKhr)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-xs text-slate-500">
                    {new Date(o.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(o)}
                      className="text-xs text-slate-800 underline"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
