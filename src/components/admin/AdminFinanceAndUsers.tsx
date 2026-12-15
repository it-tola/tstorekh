import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, ShieldAlert } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { formatKhr } from '../../lib/i18n.ts';
import type { PaymentRecord } from '../../types/marketplace.ts';

export function AdminPaymentsView() {
  const { notify } = useMarketplace();
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [reconciling, setReconciling] = useState<PaymentRecord | null>(null);
  const [externalRef, setExternalRef] = useState('');
  const [targetStatus, setTargetStatus] = useState<'PAID' | 'REFUNDED' | 'FAILED'>('PAID');
  const [notes, setNotes] = useState('');

  const load = async () => {
    const res = await authFetch('/api/v1/admin/payments');
    if (res.ok) {
      const data = (await res.json()) as { payments: PaymentRecord[] };
      setPayments(data.payments || []);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleLiveVerify = async (p: PaymentRecord) => {
    const res = await authFetch(`/api/v1/admin/payments/${p.id}/verify`, { method: 'POST' });
    const data = (await res.json()) as { message?: string; verified?: boolean };
    notify(data.message || 'Bakong API checked', data.verified ? 'success' : 'info');
    await load();
  };

  const handleReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconciling) return;
    const res = await authFetch(`/api/v1/admin/payments/${reconciling.id}/reconcile`, {
      method: 'POST',
      body: JSON.stringify({ externalRef, status: targetStatus, notes }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(data.error || 'Reconciliation failed', 'error');
      return;
    }
    notify(`Payment ${reconciling.paymentRef} reconciled with audit trail`, 'success');
    setReconciling(null);
    setExternalRef('');
    setNotes('');
    await load();
  };

  const exportCsv = () => {
    const headers = ['Payment Ref', 'Order No', 'Customer', 'Amount KHR', 'Status', 'Bakong MD5', 'Bakong Tx Hash', 'Created'];
    const rows = payments.map((p) => [
      p.paymentRef,
      p.orderNumber || '',
      `"${p.customerName || ''}"`,
      p.amountKhr,
      p.status,
      p.khqrMd5,
      p.bakongTxHash || '',
      p.createdAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `angkormart-khqr-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const filtered = statusFilter ? payments.filter((p) => p.status === statusFilter) : payments;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Bakong KHQR Payments & Reconciliation</h1>
          <p className="text-xs text-slate-500">All settlements verified against NBC Open API or Finance-audited reconciliation</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="PAID">PAID</option>
            <option value="EXPIRED">EXPIRED</option>
            <option value="FAILED">FAILED</option>
            <option value="REFUNDED">REFUNDED</option>
          </select>
          <button
            type="button"
            onClick={exportCsv}
            className="px-3 py-2 text-xs font-medium border border-slate-200 bg-white rounded-lg inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button type="button" onClick={() => void load()} className="p-2 border border-slate-200 bg-white rounded-lg">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {reconciling && (
        <form onSubmit={handleReconcile} className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start gap-2 text-sm text-amber-950 font-semibold">
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
            <span>Audited Finance Reconciliation — {reconciling.paymentRef} ({formatKhr(reconciling.amountKhr)})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              value={externalRef}
              onChange={(e) => setExternalRef(e.target.value)}
              placeholder="Verified Bank / Bakong Settlement Ref *"
              className="px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg font-mono-num"
            />
            <select
              value={targetStatus}
              onChange={(e) => setTargetStatus(e.target.value as 'PAID' | 'REFUNDED' | 'FAILED')}
              className="px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg"
            >
              <option value="PAID">Reconcile as PAID</option>
              <option value="REFUNDED">Mark REFUNDED</option>
              <option value="FAILED">Mark FAILED</option>
            </select>
            <input
              required
              minLength={8}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Audit reason (min 8 characters) *"
              className="px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg"
            />
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setReconciling(null)} className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg">
              Commit Audited Reconciliation
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Payment Ref</th>
                <th className="px-4 py-2.5">Order</th>
                <th className="px-4 py-2.5">MD5 Hash</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No Bakong KHQR payment records yet.
                  </td>
                </tr>
              )}
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono-num text-xs font-semibold">{p.paymentRef}</td>
                  <td className="px-4 py-2.5 font-mono-num text-xs">{p.orderNumber}</td>
                  <td className="px-4 py-2.5 font-mono-num text-xs text-slate-500">{p.khqrMd5.slice(0, 14)}...</td>
                  <td className="px-4 py-2.5 text-right font-mono-num">{formatKhr(p.amountKhr)}</td>
                  <td className="px-4 py-2.5 text-xs font-semibold">{p.status}</td>
                  <td className="px-4 py-2.5 text-right space-x-3 whitespace-nowrap">
                    <button type="button" onClick={() => void handleLiveVerify(p)} className="text-xs text-slate-700 underline">
                      Check NBC API
                    </button>
                    <button type="button" onClick={() => setReconciling(p)} className="text-xs text-amber-700 underline">
                      Reconcile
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

interface AdminCustomerRow {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  status: string;
  roles?: string[];
  orderCount: number;
  totalSpentKhr: number;
  createdAt: string;
}

export function AdminCustomersView() {
  const { dbUser, notify } = useMarketplace();
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [search, setSearch] = useState('');

  const load = async () => {
    const res = await authFetch('/api/v1/admin/customers');
    if (res.ok) {
      const data = (await res.json()) as { customers: AdminCustomerRow[] };
      setCustomers(data.customers || []);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const toggleStatus = async (c: AdminCustomerRow) => {
    const next = c.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const res = await authFetch(`/api/v1/admin/customers/${c.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) {
      notify(`Customer account set to ${next}`, 'info');
      await load();
    } else {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      notify(err.error || 'Could not update account status', 'error');
    }
  };

  const filtered = customers.filter(
    (c) =>
      c.email.toLowerCase().includes(search.toLowerCase()) ||
      c.fullName.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-slate-900">Customer Directory</h1>
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers by name or email..."
            className="w-full max-w-sm px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5 text-right">Orders</th>
                <th className="px-4 py-2.5 text-right">Total Spend</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => {
                const isProtected = c.id === dbUser?.id || Boolean(c.roles?.includes('SUPER_ADMIN'));
                return (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{c.fullName || '—'}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{c.email}</td>
                    <td className="px-4 py-2.5 text-right font-mono-num">{c.orderCount}</td>
                    <td className="px-4 py-2.5 text-right font-mono-num">{formatKhr(c.totalSpentKhr)}</td>
                    <td className="px-4 py-2.5 text-xs font-semibold">{c.status}</td>
                    <td className="px-4 py-2.5 text-right">
                      {isProtected && c.status === 'ACTIVE' ? (
                        <span className="text-xs text-slate-400">Protected</span>
                      ) : (
                        <button type="button" onClick={() => void toggleStatus(c)} className="text-xs underline text-slate-700">
                          {c.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface RbacUserRow {
  id: number;
  email: string;
  fullName: string;
  status: string;
  roles: string[];
}

export function AdminUsersRbacView() {
  const { notify } = useMarketplace();
  const [users, setUsers] = useState<RbacUserRow[]>([]);
  const [roles, setRoles] = useState<Array<{ code: string; name: string; description: string }>>([]);

  const load = async () => {
    const res = await authFetch('/api/v1/admin/users');
    if (res.ok) {
      const data = (await res.json()) as {
        users: RbacUserRow[];
        roles: Array<{ code: string; name: string; description: string }>;
      };
      setUsers(data.users || []);
      setRoles(data.roles || []);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAssignRole = async (userId: number, roleCode: string) => {
    const res = await authFetch(`/api/v1/admin/users/${userId}/roles`, {
      method: 'PUT',
      body: JSON.stringify({ roles: [roleCode] }),
    });
    if (res.ok) {
      notify(`Role updated to ${roleCode}`, 'success');
      await load();
    } else {
      const err = (await res.json()) as { error?: string };
      notify(err.error || 'Permission denied', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">User & Role-Based Access Control (RBAC)</h1>
        <p className="text-xs text-slate-500">Enforced server-side across all 10 marketplace and operations roles</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Account</th>
              <th className="px-4 py-2.5">Email</th>
              <th className="px-4 py-2.5">Assigned Role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-2.5 font-medium text-slate-900">{u.fullName || u.email}</td>
                <td className="px-4 py-2.5 text-xs text-slate-600">{u.email}</td>
                <td className="px-4 py-2.5">
                  <select
                    value={u.roles[0] || 'CUSTOMER'}
                    onChange={(e) => void handleAssignRole(u.id, e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white font-mono-num"
                  >
                    {roles.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.code} — {r.name}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
