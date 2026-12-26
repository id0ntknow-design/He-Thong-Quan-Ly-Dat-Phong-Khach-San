import {
  AlertTriangle,
  Award,
  CheckCircle2,
  EyeOff,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiClientError } from '../../api/client.ts';
import { api } from '../../api/endpoints.ts';
import type { AdminAnalyticsOverview, AdminBookingFinance } from '../../api/types.ts';
import { formatDateVi, formatVnd } from '../../lib/format.ts';

type AdminTab = 'finance' | 'dormant' | 'market';

const BOOKING_STATUS_VI: Record<string, string> = {
  HOLD: 'Đang giữ chỗ',
  PENDING_PAYMENT: 'Chờ thanh toán',
  CONFIRMED: 'Đã xác nhận',
  CHECKED_IN: 'Đang lưu trú',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
  EXPIRED: 'Hết hạn',
};

export function AdminAnalyticsPage() {
  const [data, setData] = useState<AdminAnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyHotelId, setBusyHotelId] = useState<string | null>(null);
  const [releasing, setReleasing] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('finance');

  const [lookupCode, setLookupCode] = useState('');
  const [financeDetail, setFinanceDetail] = useState<AdminBookingFinance | null>(null);
  const [financeError, setFinanceError] = useState<string | null>(null);
  const [financeLoading, setFinanceLoading] = useState(false);

  async function loadOverview() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminAnalyticsOverview();
      setData(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Không thể tải dữ liệu tổng quan.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, []);

  async function handleHideHotel(hotelId: string, hotelName: string) {
    setBusyHotelId(hotelId);
    setBanner(null);
    try {
      await api.updateAdminHotelApproval(hotelId, { approvalStatus: 'APPROVED', isActive: false });
      setBanner(`Đã tạm ẩn khách sạn "${hotelName}" khỏi kết quả tìm kiếm.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Không thể cập nhật trạng thái khách sạn.');
    } finally {
      setBusyHotelId(null);
    }
  }

  async function handleReleaseExpired() {
    setReleasing(true);
    setBanner(null);
    try {
      const res = await api.releaseExpiredHolds();
      setBanner(
        res.releasedCount > 0
          ? `Đã giải phóng ${res.releasedCount} đơn giữ chỗ quá hạn về quỹ phòng.`
          : 'Hiện không có đơn giữ chỗ nào quá hạn cần giải phóng.',
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Không thể giải phóng đơn quá hạn.');
    } finally {
      setReleasing(false);
    }
  }

  async function lookupBookingFinance(code: string) {
    const trimmed = code.trim();
    if (!trimmed) return;
    setFinanceLoading(true);
    setFinanceError(null);
    setFinanceDetail(null);
    try {
      const detail = await api.getAdminBookingFinance(trimmed);
      setFinanceDetail(detail);
    } catch (err) {
      setFinanceError(
        err instanceof ApiClientError ? err.message : `Không tìm thấy thông tin cho mã đơn ${trimmed}.`,
      );
    } finally {
      setFinanceLoading(false);
    }
  }

  function handleLookupSubmit(e: FormEvent) {
    e.preventDefault();
    void lookupBookingFinance(lookupCode);
  }

  const mismatchCount = data?.amountMismatches.length ?? 0;
  const dormantCount = data?.dormantHotels.length ?? 0;
  const rankedCount = data?.rankings.length ?? 0;
  const aboveAvgCount = data?.aboveAveragePricing.length ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-stone-900">
            Tổng quan &amp; Đối soát hệ thống
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Theo dõi sức khỏe tài chính, tình trạng hoạt động khách sạn và mặt bằng giá toàn sàn.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void handleReleaseExpired()}
            disabled={releasing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${releasing ? 'animate-spin' : ''}`} />
            Giải phóng phòng giữ quá hạn
          </button>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-bold text-stone-700 shadow-sm transition-colors hover:bg-stone-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
        </div>
      </div>

      {banner && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {banner}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setActiveTab('finance')}
          className={`rounded-2xl border p-5 text-left transition-all ${
            activeTab === 'finance'
              ? 'border-primary bg-teal-50/50 shadow-sm'
              : 'border-stone-200 bg-white hover:border-stone-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500">Đối soát tài chính</span>
            <ShieldCheck className={`h-4 w-4 ${mismatchCount === 0 ? 'text-emerald-600' : 'text-rose-600'}`} />
          </div>
          <p className={`mt-2 text-2xl font-extrabold ${mismatchCount === 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            {mismatchCount === 0 ? 'Khớp 100%' : `${mismatchCount} đơn lệch`}
          </p>
          <p className="mt-1 text-xs text-stone-500">So khớp tổng đơn và chi tiết đêm</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('dormant')}
          className={`rounded-2xl border p-5 text-left transition-all ${
            activeTab === 'dormant'
              ? 'border-primary bg-teal-50/50 shadow-sm'
              : 'border-stone-200 bg-white hover:border-stone-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500">Chưa có đơn 30 ngày</span>
            <EyeOff className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-stone-900 tabular-nums">
            {dormantCount} <span className="text-sm font-semibold text-stone-500">khách sạn</span>
          </p>
          <p className="mt-1 text-xs text-stone-500">Cần nhắc đối tác hoặc tạm ẩn</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('market')}
          className={`rounded-2xl border p-5 text-left transition-all ${
            activeTab === 'market'
              ? 'border-primary bg-teal-50/50 shadow-sm'
              : 'border-stone-200 bg-white hover:border-stone-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500">Khách sạn đang xếp hạng</span>
            <Award className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-stone-900 tabular-nums">
            {rankedCount}
          </p>
          <p className="mt-1 text-xs text-stone-500">Theo số đêm hoàn thành từng tỉnh</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('market')}
          className="rounded-2xl border border-stone-200 bg-white p-5 text-left transition-all hover:border-stone-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500">Giá trên mặt bằng tỉnh</span>
            <TrendingUp className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-stone-900 tabular-nums">
            {aboveAvgCount} <span className="text-sm font-semibold text-stone-500">khách sạn</span>
          </p>
          <p className="mt-1 text-xs text-stone-500">Cao hơn giá trung bình khu vực</p>
        </button>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {(
          [
            ['finance', 'Đối soát & Tra cứu đơn'],
            ['dormant', `Khách sạn cần chú ý (${dormantCount})`],
            ['market', 'Xếp hạng & Mặt bằng giá'],
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
              activeTab === key
                ? 'bg-primary text-white shadow-sm'
                : 'bg-white text-stone-600 hover:bg-stone-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
          Đang tải dữ liệu tổng quan...
        </div>
      ) : (
        <>
          {activeTab === 'finance' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                  {mismatchCount === 0 ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 text-rose-600" />
                  )}
                  <h2 className="text-base font-extrabold text-stone-900">
                    Kiểm tra lệch tiền đơn đặt phòng
                  </h2>
                </div>
                {mismatchCount === 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">
                    <p className="font-bold">Tất cả đơn đặt phòng đều khớp số liệu.</p>
                    <p className="mt-1 text-xs text-emerald-700">
                      Tổng tiền ghi nhận trên đơn trùng khớp hoàn toàn với tổng giá từng đêm đã chốt.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                        <tr>
                          <th className="px-3 py-2.5">Mã đơn</th>
                          <th className="px-3 py-2.5 text-right">Tổng đơn</th>
                          <th className="px-3 py-2.5 text-right">Tổng đêm</th>
                          <th className="px-3 py-2.5 text-right">Chênh lệch</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 font-mono">
                        {data?.amountMismatches.map((m) => (
                          <tr key={m.bookingId} className="hover:bg-stone-50">
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setLookupCode(m.bookingCode);
                                  void lookupBookingFinance(m.bookingCode);
                                }}
                                className="font-bold text-primary underline"
                              >
                                {m.bookingCode}
                              </button>
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums">
                              {formatVnd(m.totalAmount)}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums">
                              {formatVnd(m.sumNightRates)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-rose-700 tabular-nums">
                              {formatVnd(m.diffAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                  <Search className="h-5 w-5 text-primary" />
                  <h2 className="text-base font-extrabold text-stone-900">
                    Tra cứu chi tiết thu &amp; hoàn theo mã đơn
                  </h2>
                </div>
                <form onSubmit={handleLookupSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value)}
                    placeholder="Nhập mã đơn (ví dụ: BK-DEMO-REF01)"
                    className="flex-1 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm focus:border-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={financeLoading}
                    className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
                  >
                    {financeLoading ? 'Đang tìm...' : 'Tra cứu'}
                  </button>
                </form>
                {financeError && (
                  <p className="mt-3 text-xs font-semibold text-rose-700">{financeError}</p>
                )}
                {financeDetail && (
                  <div className="mt-4 space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-stone-900">
                          {financeDetail.bookingCode}
                        </span>
                        <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
                          {BOOKING_STATUS_VI[financeDetail.status] ?? financeDetail.status}
                        </span>
                      </div>
                      <span className="font-mono text-sm font-bold text-primary tabular-nums">
                        {formatVnd(financeDetail.totalAmount)}
                      </span>
                    </div>
                    <p className="text-stone-600">
                      Khách: <strong>{financeDetail.customerName}</strong> · {financeDetail.hotelName} ({formatDateVi(financeDetail.checkInDate)} → {formatDateVi(financeDetail.checkOutDate)})
                    </p>
                    <div className="flex flex-wrap gap-4 rounded-lg bg-white px-3 py-2 font-mono tabular-nums">
                      <span>
                        Đã thu: <strong className="text-emerald-700">{formatVnd(financeDetail.totalCharged)}</strong>
                      </span>
                      <span>
                        Đã hoàn: <strong className="text-amber-700">{formatVnd(financeDetail.totalRefunded)}</strong>
                      </span>
                    </div>
                    {financeDetail.items.map((item, idx) => (
                      <div key={idx} className="rounded-lg border border-stone-200 bg-white p-3">
                        <p className="font-bold text-stone-800">
                          {item.roomTypeName} ({item.roomCount} phòng)
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[11px] text-stone-600">
                          {item.nightRates.map((nr, i) => (
                            <span key={i} className="rounded-md bg-stone-100 px-2 py-0.5">
                              {nr.stay_date}: {nr.qty} × {formatVnd(nr.price)}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'dormant' && (
            <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <EyeOff className="h-5 w-5 text-amber-600" />
                <h2 className="text-base font-extrabold text-stone-900">
                  Khách sạn chưa phát sinh đơn trong 30 ngày qua
                </h2>
              </div>
              {dormantCount === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm font-semibold text-emerald-800">
                  Tất cả khách sạn đang mở bán đều có đơn đặt phòng trong 30 ngày qua.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                      <tr>
                        <th className="px-3 py-2.5">Khách sạn</th>
                        <th className="px-3 py-2.5">Đối tác phụ trách</th>
                        <th className="px-3 py-2.5 text-center">Hạng sao</th>
                        <th className="px-3 py-2.5 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {data?.dormantHotels.map((h) => (
                        <tr key={h.hotelId} className="hover:bg-stone-50">
                          <td className="px-3 py-3">
                            <p className="font-bold text-stone-900">{h.hotelName}</p>
                            <p className="font-mono text-[11px] text-stone-500">{h.hotelCode}</p>
                          </td>
                          <td className="px-3 py-3 text-stone-700">{h.partnerName}</td>
                          <td className="px-3 py-3 text-center font-semibold text-amber-600">
                            {h.starRating}★
                          </td>
                          <td className="px-3 py-3 text-right">
                            <button
                              type="button"
                              disabled={busyHotelId === h.hotelId}
                              onClick={() => void handleHideHotel(h.hotelId, h.hotelName)}
                              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 font-bold text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-60"
                            >
                              {busyHotelId === h.hotelId ? 'Đang xử lý...' : 'Tạm ẩn khỏi sàn'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeTab === 'market' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                  <Award className="h-5 w-5 text-primary" />
                  <h2 className="text-base font-extrabold text-stone-900">
                    Bảng xếp hạng theo số đêm hoàn thành
                  </h2>
                </div>
                <div className="max-h-96 overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                      <tr>
                        <th className="px-3 py-2.5">Khu vực</th>
                        <th className="px-3 py-2.5 text-center">Hạng</th>
                        <th className="px-3 py-2.5">Khách sạn</th>
                        <th className="px-3 py-2.5 text-right">Đêm hoàn thành</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {(data?.rankings ?? []).map((r) => (
                        <tr key={r.hotelId} className="hover:bg-stone-50">
                          <td className="px-3 py-2.5 text-stone-600">{r.provinceName}</td>
                          <td className="px-3 py-2.5 text-center">
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-teal-50 font-mono text-[11px] font-bold text-primary">
                              {r.cityRank}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-stone-800">{r.hotelName}</td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-stone-900 tabular-nums">
                            {r.completedRoomNights}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-accent" />
                  <h2 className="text-base font-extrabold text-stone-900">
                    Khách sạn có giá cao hơn mặt bằng tỉnh/thành
                  </h2>
                </div>
                {aboveAvgCount === 0 ? (
                  <p className="text-sm text-stone-500">Chưa có khách sạn nào vượt mặt bằng giá chung.</p>
                ) : (
                  <div className="max-h-96 overflow-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                        <tr>
                          <th className="px-3 py-2.5">Khách sạn</th>
                          <th className="px-3 py-2.5">Khu vực</th>
                          <th className="px-3 py-2.5 text-right">Giá TB</th>
                          <th className="px-3 py-2.5 text-right">TB Khu vực</th>
                          <th className="px-3 py-2.5 text-right">Chênh lệch</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 font-mono">
                        {data?.aboveAveragePricing.map((p) => (
                          <tr key={p.hotelId} className="hover:bg-stone-50">
                            <td className="px-3 py-2.5 font-sans font-semibold text-stone-800">
                              {p.hotelName}
                            </td>
                            <td className="px-3 py-2.5 font-sans text-stone-600">{p.provinceName}</td>
                            <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                              {formatVnd(p.hotelAvgBasePrice)}
                            </td>
                            <td className="px-3 py-2.5 text-right text-stone-500 tabular-nums">
                              {formatVnd(p.provinceAvgBasePrice)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-accent tabular-nums">
                              +{formatVnd(p.diffAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
