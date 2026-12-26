import { CheckCircle2, Lock, RefreshCw, Search, Unlock, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ApiClientError } from '../../api/client.ts';
import { api } from '../../api/endpoints.ts';
import type { AdminUserItem, UserRole } from '../../api/types.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { formatDateVi, formatVnd } from '../../lib/format.ts';

const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMER: 'Khách hàng',
  PARTNER: 'Đối tác',
  ADMIN: 'Quản trị',
};

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  CUSTOMER: 'bg-teal-50 text-teal-800 border-teal-200',
  PARTNER: 'bg-amber-50 text-amber-800 border-amber-200',
  ADMIN: 'bg-stone-100 text-stone-800 border-stone-200',
};

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [items, setItems] = useState<AdminUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [roleFilter, setRoleFilter] = useState<'' | UserRole>('');
  const [searchText, setSearchText] = useState('');

  async function loadUsers() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminUsers({
        role: roleFilter || undefined,
        q: searchText.trim() || undefined,
      });
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Không thể tải danh sách người dùng.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadUsers();
  }, [roleFilter]);

  const summary = useMemo(() => {
    let customers = 0;
    let partners = 0;
    let locked = 0;
    for (const u of items) {
      if (u.role === 'CUSTOMER') customers += 1;
      if (u.role === 'PARTNER') partners += 1;
      if (!u.isActive) locked += 1;
    }
    return { total: items.length, customers, partners, locked };
  }, [items]);

  async function handleToggleActive(target: AdminUserItem) {
    setBusyId(target.id);
    setBanner(null);
    setError(null);
    try {
      const next = !target.isActive;
      await api.updateAdminUserStatus(target.id, next);
      setBanner(
        next
          ? `Đã mở khóa tài khoản ${target.fullName} (${target.email}).`
          : `Đã khóa tài khoản ${target.fullName} (${target.email}).`,
      );
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Không thể cập nhật trạng thái tài khoản.',
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-stone-900">
            Quản lý người dùng
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Theo dõi hoạt động đặt phòng của khách hàng, danh sách đối tác và quản lý trạng thái tài khoản.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadUsers()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-bold text-stone-700 shadow-sm transition-colors hover:bg-stone-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {/* Role Summary KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-stone-500">Tổng tài khoản</p>
          <p className="mt-1.5 text-2xl font-extrabold text-stone-900 tabular-nums">{summary.total}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-stone-500">Khách đặt phòng</p>
          <p className="mt-1.5 text-2xl font-extrabold text-primary tabular-nums">{summary.customers}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-stone-500">Đối tác khách sạn</p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-700 tabular-nums">{summary.partners}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-stone-500">Tài khoản đang khóa</p>
          <p className="mt-1.5 text-2xl font-extrabold text-rose-700 tabular-nums">{summary.locked}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['', 'Tất cả'],
              ['CUSTOMER', 'Khách hàng'],
              ['PARTNER', 'Đối tác'],
              ['ADMIN', 'Quản trị'],
            ] as Array<['' | UserRole, string]>
          ).map(([val, label]) => (
            <button
              key={val || 'ALL'}
              type="button"
              onClick={() => setRoleFilter(val)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                roleFilter === val
                  ? 'bg-primary text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void loadUsers();
            }}
            placeholder="Tìm theo họ tên hoặc email..."
            className="w-full rounded-xl border border-stone-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => void loadUsers()}
          className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-hover"
        >
          Tìm kiếm
        </button>
      </div>

      {banner && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {banner}
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          <h2 className="text-base font-extrabold text-stone-900">
            Danh sách tài khoản ({items.length})
          </h2>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-stone-500">Đang tải danh sách...</p>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-stone-500">Không tìm thấy tài khoản nào phù hợp.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                <tr>
                  <th className="px-3 py-2.5">Thành viên</th>
                  <th className="px-3 py-2.5">Vai trò</th>
                  <th className="px-3 py-2.5">Hoạt động trên sàn</th>
                  <th className="px-3 py-2.5">Ngày tham gia</th>
                  <th className="px-3 py-2.5 text-center">Trạng thái</th>
                  <th className="px-3 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {items.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  const initials = u.fullName
                    .split(' ')
                    .filter(Boolean)
                    .slice(-2)
                    .map((w) => w[0]?.toUpperCase())
                    .join('');
                  return (
                    <tr key={u.id} className="hover:bg-stone-50/80">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xs font-extrabold text-teal-900">
                            {initials || 'U'}
                          </span>
                          <div>
                            <p className="font-bold text-stone-900">{u.fullName}</p>
                            <p className="text-[11px] text-stone-500">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${ROLE_BADGE_STYLES[u.role]}`}
                        >
                          {ROLE_LABELS[u.role]}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-stone-700 tabular-nums">
                        {u.role === 'CUSTOMER' && (
                          <span>
                            <strong>{u.totalBookings}</strong> đơn · <span className="font-mono font-semibold">{formatVnd(u.totalSpent)}</span>
                          </span>
                        )}
                        {u.role === 'PARTNER' && (
                          <span>
                            <strong>{u.activeHotels}/{u.totalHotels}</strong> khách sạn đang mở bán
                          </span>
                        )}
                        {u.role === 'ADMIN' && <span className="text-stone-400">Quản trị hệ thống</span>}
                      </td>
                      <td className="px-3 py-3 text-stone-600">
                        {formatDateVi(u.createdAt.slice(0, 10))}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            u.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {u.isActive ? 'Đang hoạt động' : 'Đã khóa'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          disabled={isSelf || busyId === u.id}
                          onClick={() => void handleToggleActive(u)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-bold transition-colors disabled:opacity-40 ${
                            u.isActive
                              ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          {u.isActive ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                          {isSelf ? 'Tài khoản bạn' : u.isActive ? 'Khóa' : 'Mở khóa'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
