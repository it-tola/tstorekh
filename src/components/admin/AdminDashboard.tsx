import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CreditCard,
  Download,
  FileText,
  FolderTree,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Printer,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { formatKhr } from '../../lib/i18n.ts';
import { AdminCategoriesView, AdminOrdersView, AdminProductsView } from './AdminCatalogAndOrders.tsx';
import { AdminCustomersView, AdminPaymentsView, AdminUsersRbacView } from './AdminFinanceAndUsers.tsx';

type AdminSection =
  | 'overview'
  | 'products'
  | 'categories'
  | 'orders'
  | 'payments'
  | 'customers'
  | 'users'
  | 'reports'
  | 'audit-logs'
  | 'support'
  | 'settings';

interface OverviewPayload {
  kpis: {
    totalRevenueKhr: number;
    todayRevenueKhr: number;
    monthlyRevenueKhr: number;
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    totalCustomers: number;
    newCustomers: number;
    totalProducts: number;
    lowStockProducts: number;
    outOfStockProducts: number;
    successfulPayments: number;
    failedPayments: number;
    pendingPayments: number;
    refundTotalKhr: number;
  };
  charts: {
    dailySeries: Array<{ date: string; revenueKhr: number; orders: number }>;
    ordersByStatus: Array<{ status: string; count: number }>;
    revenueByCategory: Array<{ category: string; revenueKhr: number }>;
  };
  topProducts: Array<{ id: number; sku: string; nameEn: string; priceKhr: number; soldCount: number; stockQty: number }>;
  lowStockAlerts: Array<{ id: number; sku: string; nameEn: string; stockQty: number; threshold: number }>;
  notifications: Array<{ id: number; titleEn: string; bodyEn: string; createdAt: string }>;
}

function AdminOverviewView() {
  const [range, setRange] = useState('30d');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setErrorMsg(null);
    const qs = new URLSearchParams({ range });
    if (range === 'custom' && fromDate && toDate) {
      qs.set('from', fromDate);
      qs.set('to', toDate);
    }
    authFetch(`/api/v1/admin/overview?${qs.toString()}`)
      .then(async (r) => {
        const payload = (await r.json()) as OverviewPayload & { error?: string };
        if (!active) return;
        if (!r.ok || !payload.kpis) {
          setErrorMsg(payload.error || 'Failed to load executive overview');
          return;
        }
        setData(payload);
      })
      .catch((err) => {
        console.error('Overview load error:', err);
        if (active) setErrorMsg('Network error loading executive overview');
      });
    return () => {
      active = false;
    };
  }, [range, fromDate, toDate]);

  if (errorMsg) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-900">
        {errorMsg}
      </div>
    );
  }

  if (!data) {
    return <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  const maxRev = Math.max(1, ...data.charts.dailySeries.map((d) => d.revenueKhr));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Executive Operations Overview</h1>
          <p className="text-xs text-slate-500">Real-time PostgreSQL revenue, orders, stock, and Bakong KHQR telemetry</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="month">This Month</option>
            <option value="last_month">Last Month</option>
            <option value="all">All Time</option>
            <option value="custom">Custom Range</option>
          </select>
          {range === 'custom' && (
            <>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white" />
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white" />
            </>
          )}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Revenue (Period)', val: formatKhr(data.kpis.totalRevenueKhr), sub: `Today: ${formatKhr(data.kpis.todayRevenueKhr)}` },
          { label: 'Monthly Revenue', val: formatKhr(data.kpis.monthlyRevenueKhr), sub: `Refunds: ${formatKhr(data.kpis.refundTotalKhr)}` },
          { label: 'Total Orders', val: String(data.kpis.totalOrders), sub: `Pending: ${data.kpis.pendingOrders} · Completed: ${data.kpis.completedOrders}` },
          { label: 'Bakong Settlements', val: `${data.kpis.successfulPayments} Paid`, sub: `Pending: ${data.kpis.pendingPayments} · Failed: ${data.kpis.failedPayments}` },
          { label: 'Total Customers', val: String(data.kpis.totalCustomers), sub: `New in period: ${data.kpis.newCustomers}` },
          { label: 'Catalog SKUs', val: String(data.kpis.totalProducts), sub: `Low stock: ${data.kpis.lowStockProducts} · Out: ${data.kpis.outOfStockProducts}` },
          { label: 'Cancelled Orders', val: String(data.kpis.cancelledOrders), sub: 'Audited cancellations' },
          {
            label: 'Payment Success Rate',
            val:
              data.kpis.successfulPayments + data.kpis.failedPayments > 0
                ? `${Math.round((data.kpis.successfulPayments / (data.kpis.successfulPayments + data.kpis.failedPayments)) * 100)}%`
                : '—',
            sub: 'Verified via Bakong MD5',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
            <div className="text-xs text-slate-500">{kpi.label}</div>
            <div className="text-xl font-bold text-slate-900 font-mono-num">{kpi.val}</div>
            <div className="text-base text-slate-500 font-mono-num">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm text-slate-900">Daily Revenue Trend (KHR)</h2>
            <span className="text-xs text-slate-500 font-mono-num">{data.charts.dailySeries.length} active days</span>
          </div>
          {data.charts.dailySeries.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-500">
              No revenue events recorded in this date range yet.
            </div>
          ) : (
            <div className="h-48 flex items-end gap-2 pt-4 border-b border-slate-100">
              {data.charts.dailySeries.map((d) => {
                const heightPct = Math.max(6, Math.round((d.revenueKhr / maxRev) * 100));
                return (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1 group min-w-[20px]">
                    <div
                      title={`${d.date}: ${formatKhr(d.revenueKhr)} (${d.orders} orders)`}
                      style={{ height: `${heightPct}%` }}
                      className="w-full max-w-[36px] bg-slate-900 hover:bg-green-600 rounded-t transition-colors"
                    />
                    <span className="text-base text-slate-400 font-mono-num truncate max-w-full">
                      {d.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-semibold text-sm text-slate-900">Orders by Status</h2>
          {data.charts.ordersByStatus.length === 0 ? (
            <p className="text-xs text-slate-500">No orders in selected range.</p>
          ) : (
            <div className="space-y-2.5">
              {data.charts.ordersByStatus.map((s) => (
                <div key={s.status} className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium">{s.status}</span>
                  <span className="font-mono-num font-semibold text-slate-900">{s.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top Selling & Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-sm text-slate-900">Top-Selling Products</h2>
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2">SKU</th>
                <th className="py-2">Product</th>
                <th className="py-2 text-right">Units Sold</th>
                <th className="py-2 text-right">Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.topProducts.map((p) => (
                <tr key={p.id}>
                  <td className="py-2 font-mono-num text-slate-500">{p.sku}</td>
                  <td className="py-2 font-medium text-slate-900">{p.nameEn}</td>
                  <td className="py-2 text-right font-mono-num">{p.soldCount}</td>
                  <td className="py-2 text-right font-mono-num">{formatKhr(p.priceKhr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-sm text-slate-900">Low & Out-of-Stock Alerts</h2>
          {data.lowStockAlerts.length === 0 ? (
            <p className="text-xs text-slate-500">All SKUs are adequately stocked.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {data.lowStockAlerts.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900">{item.nameEn}</div>
                    <div className="font-mono-num text-slate-500">{item.sku}</div>
                  </div>
                  <span className={`font-mono-num font-bold ${item.stockQty <= 0 ? 'text-red-600' : 'text-amber-600'}`}>
                    {item.stockQty} left
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AdminReportsView() {
  const [range, setRange] = useState('30d');
  const [report, setReport] = useState<{
    financial: Record<string, number>;
    inventory: Record<string, number>;
  } | null>(null);

  useEffect(() => {
    authFetch(`/api/v1/admin/reports?range=${encodeURIComponent(range)}`)
      .then((r) => r.json())
      .then((d) => setReport(d))
      .catch(() => {});
  }, [range]);

  const exportCsv = () => {
    if (!report) return;
    const rows = [
      ['Section', 'Metric', 'Value'],
      ...Object.entries(report.financial).map(([k, v]) => ['Financial', k, String(v)]),
      ...Object.entries(report.inventory).map(([k, v]) => ['Inventory', k, String(v)]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `angkormart-financial-report-${range}.csv`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Financial & Inventory Statements</h1>
          <p className="text-xs text-slate-500">Strict separation of Gross Order Value, Recognized Revenue, and Settled Bakong Receipts</p>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <select value={range} onChange={(e) => setRange(e.target.value)} className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="month">This Month</option>
            <option value="all">All Time</option>
          </select>
          <button type="button" onClick={exportCsv} className="px-3 py-2 text-xs font-medium border border-slate-200 bg-white rounded-lg inline-flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> CSV / Excel
          </button>
          <button type="button" onClick={() => window.print()} className="px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg inline-flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5" /> PDF / Print
          </button>
        </div>
      </div>

      {report && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="font-semibold text-sm text-slate-900">Financial Reconciliation Statement (KHR)</h2>
            <dl className="divide-y divide-slate-100 text-sm">
              {[
                ['Gross Order Value', report.financial['grossOrderValueKhr']],
                ['Customer Discounts Applied', -report.financial['totalDiscountsKhr']],
                ['Delivery Fees Billed', report.financial['totalDeliveryFeesKhr']],
                ['Net Order Value', report.financial['netOrderValueKhr']],
                ['Recognized Revenue (Paid/Fulfilled)', report.financial['recognizedRevenueKhr']],
                ['Actual Settled Bakong KHQR Receipts', report.financial['actualReceivedPaymentsKhr']],
                ['Pending KHQR Settlements', report.financial['pendingPaymentsKhr']],
                ['Failed / Expired KHQR Attempts', report.financial['failedPaymentsKhr']],
                ['Refunded Total', report.financial['refundedAmountKhr']],
              ].map(([label, val]) => (
                <div key={String(label)} className="py-2.5 flex justify-between">
                  <dt className="text-slate-600">{label}</dt>
                  <dd className="font-mono-num font-semibold text-slate-900">{formatKhr(Number(val || 0))}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="font-semibold text-sm text-slate-900">Inventory Valuation Summary</h2>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Total Active & Inactive SKUs</dt>
                <dd className="font-mono-num font-semibold">{report.inventory['totalSkus']}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Total Physical Units On Hand</dt>
                <dd className="font-mono-num font-semibold">{report.inventory['totalUnitsInStock']}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Retail Inventory Valuation</dt>
                <dd className="font-mono-num font-semibold">{formatKhr(report.inventory['inventoryValuationKhr'] || 0)}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Low Stock SKUs</dt>
                <dd className="font-mono-num font-semibold text-amber-600">{report.inventory['lowStockCount']}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Out of Stock SKUs</dt>
                <dd className="font-mono-num font-semibold text-red-600">{report.inventory['outOfStockCount']}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}

function AdminAuditLogsView() {
  const [logs, setLogs] = useState<
    Array<{
      id: number;
      eventId: string;
      username: string;
      role: string;
      action: string;
      resourceType: string;
      resourceId: string;
      reason: string;
      ipAddress: string;
      result: string;
      createdAt: string;
    }>
  >([]);

  useEffect(() => {
    authFetch('/api/v1/admin/audit-logs?limit=150')
      .then((r) => r.json())
      .then((d: { logs: typeof logs }) => setLogs(d.logs || []))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Immutable Audit Logs</h1>
        <p className="text-xs text-slate-500">Append-only security, RBAC, order, and payment verification trail</p>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Event ID</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Resource</th>
                <th className="px-4 py-2.5">Reason / Note</th>
                <th className="px-4 py-2.5 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No audit events logged yet.
                  </td>
                </tr>
              )}
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 font-mono-num text-slate-500">{l.eventId}</td>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{l.username}</td>
                  <td className="px-4 py-2.5 font-mono-num">{l.role}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{l.action}</td>
                  <td className="px-4 py-2.5 font-mono-num">{l.resourceType} #{l.resourceId}</td>
                  <td className="px-4 py-2.5 text-slate-600">{l.reason || '—'}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-slate-500">
                    {new Date(l.createdAt).toLocaleString()}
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

function AdminSupportView() {
  const { notify } = useMarketplace();
  const [tickets, setTickets] = useState<
    Array<{
      id: number;
      ticketNumber: string;
      subject: string;
      status: string;
      priority: string;
      customer?: { email: string } | null;
      messages: Array<{ id: number; message: string; isInternalNote: boolean }>;
    }>
  >([]);
  const [replyText, setReplyText] = useState<Record<number, string>>({});

  const load = async () => {
    const res = await authFetch('/api/v1/admin/support');
    if (res.ok) {
      const d = (await res.json()) as { tickets: typeof tickets };
      setTickets(d.tickets || []);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const sendReply = async (ticketId: number, isInternalNote: boolean) => {
    const msg = (replyText[ticketId] || '').trim();
    if (!msg) return;
    await authFetch(`/api/v1/admin/support/${ticketId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message: msg, isInternalNote }),
    });
    setReplyText((prev) => ({ ...prev, [ticketId]: '' }));
    notify(isInternalNote ? 'Internal note added' : 'Reply sent to customer', 'success');
    await load();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-slate-900">Customer Support Queue</h1>
      {tickets.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          No active support tickets.
        </div>
      )}
      <div className="space-y-4">
        {tickets.map((t) => (
          <div key={t.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono-num text-xs font-bold text-slate-900">{t.ticketNumber}</span>
                <span className="mx-2 text-slate-300">|</span>
                <span className="text-sm font-semibold text-slate-900">{t.subject}</span>
                <span className="ml-2 text-xs text-slate-500">({t.customer?.email})</span>
              </div>
              <select
                value={t.status}
                onChange={async (e) => {
                  await authFetch(`/api/v1/admin/support/${t.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ status: e.target.value, priority: t.priority }),
                  });
                  await load();
                }}
                className="px-2.5 py-1 text-xs border border-slate-200 rounded bg-white"
              >
                <option value="OPEN">OPEN</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="RESOLVED">RESOLVED</option>
                <option value="CLOSED">CLOSED</option>
              </select>
            </div>
            <div className="space-y-1.5">
              {t.messages.map((m) => (
                <div key={m.id} className={`p-2.5 rounded-lg text-xs ${m.isInternalNote ? 'bg-amber-50 text-amber-900 border border-amber-200' : 'bg-slate-50 text-slate-800'}`}>
                  {m.isInternalNote && <span className="font-semibold mr-1">[Internal Note]</span>}
                  {m.message}
                </div>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <input
                value={replyText[t.id] || ''}
                onChange={(e) => setReplyText({ ...replyText, [t.id]: e.target.value })}
                placeholder="Write response or internal note..."
                className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
              <button type="button" onClick={() => void sendReply(t.id, false)} className="px-3 py-1.5 text-xs bg-slate-900 text-white rounded-lg">
                Reply
              </button>
              <button type="button" onClick={() => void sendReply(t.id, true)} className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg">
                Internal Note
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AdminSettingsView() {
  const { notify } = useMarketplace();
  const [storeInfo, setStoreInfo] = useState<Record<string, unknown>>({});
  const [bakongInfo, setBakongInfo] = useState<Record<string, unknown>>({});
  const [deliveryInfo, setDeliveryInfo] = useState<Record<string, unknown>>({});

  useEffect(() => {
    authFetch('/api/v1/admin/settings')
      .then((r) => r.json())
      .then((d: { settings: Record<string, Record<string, unknown>> }) => {
        setStoreInfo(d.settings['store_info'] || {});
        setBakongInfo(d.settings['bakong_merchant'] || {});
        setDeliveryInfo(d.settings['delivery_settings'] || {});
      })
      .catch(() => {});
  }, []);

  const saveKey = async (key: string, value: Record<string, unknown>) => {
    const res = await authFetch(`/api/v1/admin/settings/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ value }),
    });
    if (res.ok) notify(`Saved ${key} configuration`, 'success');
    else notify('Permission denied or save failed', 'error');
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-slate-900">System & Bakong Merchant Settings</h1>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-semibold text-sm text-slate-900">Store Profile & Exchange Rate</h2>
          <div className="space-y-3 text-xs">
            <input
              value={String(storeInfo['storeName'] || '')}
              onChange={(e) => setStoreInfo({ ...storeInfo, storeName: e.target.value })}
              placeholder="Store Name"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
            <input
              value={String(storeInfo['supportPhone'] || '')}
              onChange={(e) => setStoreInfo({ ...storeInfo, supportPhone: e.target.value })}
              placeholder="Support Phone"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
            <input
              value={String(storeInfo['address'] || '')}
              onChange={(e) => setStoreInfo({ ...storeInfo, address: e.target.value })}
              placeholder="Business Address"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
            <button type="button" onClick={() => void saveKey('store_info', storeInfo)} className="px-4 py-2 bg-slate-900 text-white rounded-lg">
              Save Store Info
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-semibold text-sm text-slate-900">Bakong KHQR Merchant Identity</h2>
          <div className="space-y-3 text-xs">
            <input
              value={String(bakongInfo['bakongAccountId'] || '')}
              onChange={(e) => setBakongInfo({ ...bakongInfo, bakongAccountId: e.target.value })}
              placeholder="Bakong Account ID (e.g. angkormart@aclb)"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
            />
            <input
              value={String(bakongInfo['merchantName'] || '')}
              onChange={(e) => setBakongInfo({ ...bakongInfo, merchantName: e.target.value })}
              placeholder="Merchant Name"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
            <input
              value={String(bakongInfo['acquiringBank'] || '')}
              onChange={(e) => setBakongInfo({ ...bakongInfo, acquiringBank: e.target.value })}
              placeholder="Acquiring Bank"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
            <button type="button" onClick={() => void saveKey('bakong_merchant', bakongInfo)} className="px-4 py-2 bg-slate-900 text-white rounded-lg">
              Save Bakong Merchant Config
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-semibold text-sm text-slate-900">Cambodia Delivery Tariffs (KHR)</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Phnom Penh Standard</label>
              <input
                type="number"
                value={Number(deliveryInfo['phnomPenhFeeKhr'] || 6000)}
                onChange={(e) => setDeliveryInfo({ ...deliveryInfo, phnomPenhFeeKhr: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Provincial Standard</label>
              <input
                type="number"
                value={Number(deliveryInfo['provinceFeeKhr'] || 10000)}
                onChange={(e) => setDeliveryInfo({ ...deliveryInfo, provinceFeeKhr: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
          </div>
          <button type="button" onClick={() => void saveKey('delivery_settings', deliveryInfo)} className="px-4 py-2 text-xs bg-slate-900 text-white rounded-lg">
            Save Delivery Settings
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminDashboard() {
  const {
    path,
    navigate,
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
  } = useMarketplace();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const subPath = path.replace(/^\/admin\/?/, '').split('?')[0] as AdminSection | '';
  const activeSection: AdminSection =
    subPath === '' ? 'overview' : (subPath as AdminSection);

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl p-8 space-y-5 text-center">
          <Lock className="w-10 h-10 text-slate-900 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-slate-900">AngkorMart Operations Console</h1>
          <p className="text-sm text-slate-600">
            Authorized staff sign-in required. Sign in with your staff Google account to access /admin.
          </p>
          {authError && (
            <div className="p-3 text-xs text-left bg-red-50 border border-red-200 text-red-800 rounded-lg">
              {authError}
            </div>
          )}
          <button
            type="button"
            onClick={() => void loginWithGoogle()}
            className="w-full py-3 px-4 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
          >
            Sign in with Staff Account
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-xs text-slate-500 hover:text-slate-900 underline"
          >
            Return to Customer Storefront
          </button>
        </div>
      </div>
    );
  }

  if (!isStaff && profileError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <ShieldCheck className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="font-display text-xl font-bold text-slate-900">Staff Session Verification Error</h1>
          <p className="text-sm text-slate-600">
            Signed in as <span className="font-mono-num">{firebaseUser.email}</span>, but permission verification failed:
          </p>
          <div className="p-3 text-xs text-left bg-amber-50 border border-amber-200 text-amber-900 rounded-lg">
            {profileError}
          </div>
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="w-full py-2.5 px-4 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              Retry Verification
            </button>
            <button
              type="button"
              onClick={async () => {
                await logoutUser();
                await loginWithGoogle();
              }}
              className="w-full py-2 px-4 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Switch Google Account
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs text-slate-500 hover:text-slate-900 underline pt-1"
            >
              Back to Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <ShieldCheck className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="font-display text-xl font-bold text-slate-900">Administrator Access Restricted</h1>
          <p className="text-sm text-slate-600">
            Signed in as <span className="font-mono-num">{firebaseUser.email}</span> (Role: {roles.join(', ') || 'CUSTOMER'}). Staff privileges are required for /admin.
          </p>
          {authError && (
            <div className="p-3 text-xs text-left bg-red-50 border border-red-200 text-red-800 rounded-lg">
              {authError}
            </div>
          )}
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={async () => {
                await logoutUser();
                await loginWithGoogle();
              }}
              className="w-full py-2.5 px-4 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              Switch to Staff Google Account
            </button>
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="w-full py-2 px-4 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Refresh Permissions
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs text-slate-500 hover:text-slate-900 underline pt-1"
            >
              Back to Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ key: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'products', label: 'Products', icon: Package },
    { key: 'categories', label: 'Categories', icon: FolderTree },
    { key: 'orders', label: 'Orders', icon: ShoppingCart },
    { key: 'payments', label: 'Bakong Payments', icon: CreditCard },
    { key: 'customers', label: 'Customers', icon: Users },
    { key: 'users', label: 'Users & RBAC', icon: ShieldCheck },
    { key: 'reports', label: 'Reports', icon: BarChart3 },
    { key: 'audit-logs', label: 'Audit Logs', icon: FileText },
    { key: 'support', label: 'Support', icon: MessageSquare },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  const goSection = (key: AdminSection) => {
    setSidebarOpen(false);
    navigate(key === 'overview' ? '/admin' : `/admin/${key}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Dark Slate Admin Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-slate-950 text-slate-200 flex flex-col justify-between transition-transform lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-800 flex items-center justify-between">
            <span className="font-display font-bold text-white tracking-tight">AngkorMart Admin</span>
            <button type="button" onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-400">
              <X className="w-5 h-5" />
            </button>
          </div>
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => goSection(item.key)}
                  className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-3 transition-colors ${
                    active ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 space-y-2 text-xs">
          <div className="text-slate-400 truncate">{dbUser?.email}</div>
          <div className="font-mono-num text-base text-emerald-400">{roles.join(', ')}</div>
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-slate-300 hover:text-white inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Storefront
            </button>
            <button
              type="button"
              onClick={() => void logoutUser()}
              className="text-red-400 hover:text-red-300 inline-flex items-center gap-1 ml-auto"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Operations Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-lg border border-slate-200">
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-slate-500">
              Admin Console <span className="mx-1.5">/</span>
              <span className="font-semibold text-slate-900 capitalize">{activeSection.replace('-', ' ')}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            View Customer Store
          </button>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {activeSection === 'overview' && <AdminOverviewView />}
          {activeSection === 'products' && <AdminProductsView />}
          {activeSection === 'categories' && <AdminCategoriesView />}
          {activeSection === 'orders' && <AdminOrdersView />}
          {activeSection === 'payments' && <AdminPaymentsView />}
          {activeSection === 'customers' && <AdminCustomersView />}
          {activeSection === 'users' && <AdminUsersRbacView />}
          {activeSection === 'reports' && <AdminReportsView />}
          {activeSection === 'audit-logs' && <AdminAuditLogsView />}
          {activeSection === 'support' && <AdminSupportView />}
          {activeSection === 'settings' && <AdminSettingsView />}
        </main>
      </div>
    </div>
  );
}
