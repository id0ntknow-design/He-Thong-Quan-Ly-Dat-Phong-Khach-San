import { Prisma } from '@prisma/client';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { assertHotelOwnership } from '../../middlewares/auth.js';
import {
  parseAuditBoundaryDate,
  type AdminAuditLogsQuery,
  type AdminUsersQuery,
  type PartnerHotelReportQuery,
  type PartnerOccupancyQuery,
} from './reports.schema.js';

interface DailyOccupancyRow {
  hotel_id: bigint;
  hotel_code: string;
  hotel_name: string;
  stay_date: Date;
  total_allotment: number;
  booked_count: number;
  held_count: number;
  available_rooms: number;
  occupancy_rate_pct: Prisma.Decimal | number | string | null;
  avg_nightly_price: Prisma.Decimal | number | string | null;
  estimated_daily_revenue: Prisma.Decimal | number | string | null;
  daily_revpar: Prisma.Decimal | number | string | null;
}

interface SoldOutRoomTypeRow {
  hotel_id: bigint;
  hotel_code: string;
  room_type_id: bigint;
  room_type_code: string;
  room_type_name: string;
  sold_out_days: number;
}

interface PaymentSummaryViewRow {
  hotel_id: bigint;
  hotel_code: string;
  hotel_name: string;
  partner_id: bigint;
  active_or_completed_bookings: number;
  total_charged: Prisma.Decimal | number | string;
  total_refunded: Prisma.Decimal | number | string;
  net_collected: Prisma.Decimal | number | string;
}

interface MonthlyPaymentRow {
  pay_month: Date;
  hotel_id: bigint;
  hotel_code: string;
  hotel_name: string;
  total_charged: Prisma.Decimal | number | string;
  total_refunded: Prisma.Decimal | number | string;
  net_collected: Prisma.Decimal | number | string;
}

interface DailyCumulativeRow {
  hotel_id: bigint;
  hotel_code: string;
  pay_date: Date;
  daily_net: Prisma.Decimal | number | string;
  cumulative_net: Prisma.Decimal | number | string;
}

interface CancelStatsRow {
  hotel_id: bigint;
  hotel_code: string;
  hotel_name: string;
  total_orders: number;
  cancelled_orders: number;
  cancel_rate_pct: Prisma.Decimal | number | string | null;
}

interface MonthlyAdrRevparRow {
  hotel_id: bigint;
  hotel_code: string;
  hotel_name: string;
  stay_month: Date;
  open_room_nights: number;
  booked_room_nights: number;
  room_revenue: Prisma.Decimal | number | string;
  adr: Prisma.Decimal | number | string;
  revpar: Prisma.Decimal | number | string;
}

interface ReviewDistributionRow {
  hotel_id: bigint;
  hotel_code: string;
  hotel_name: string;
  review_count: number;
  avg_rating: Prisma.Decimal | number | string;
  star_5: number;
  star_4: number;
  star_3: number;
  star_2: number;
  star_1: number;
  positive_rate_pct: Prisma.Decimal | number | string;
}

function buildHotelFilter(column: string, hotelId?: bigint): Prisma.Sql {
  if (hotelId === undefined) return Prisma.empty;
  return Prisma.sql`AND ${Prisma.raw(column)} = ${hotelId}::bigint`;
}

/** Returns partner daily performance metrics from `v_hotel_daily_performance` + `Q09` (BR01). */
export async function getPartnerOccupancyReport(
  partnerId: bigint,
  query: PartnerOccupancyQuery,
) {
  if (query.hotelId !== undefined) {
    await assertHotelOwnership(partnerId, query.hotelId);
  }

  const hotelFilter = buildHotelFilter('h.id', query.hotelId);
  const fromFilter =
    query.from !== undefined ? Prisma.sql`AND v.stay_date >= ${query.from}::date` : Prisma.empty;
  const toFilter =
    query.to !== undefined ? Prisma.sql`AND v.stay_date <= ${query.to}::date` : Prisma.empty;

  const [dailyRows, soldOutRows] = await Promise.all([
    prisma.$queryRaw<DailyOccupancyRow[]>`
      SELECT
        v.hotel_id,
        v.hotel_code,
        v.hotel_name,
        v.stay_date,
        v.total_allotment,
        v.booked_count,
        v.held_count,
        v.available_rooms,
        v.occupancy_rate_pct,
        v.avg_nightly_price,
        v.estimated_daily_revenue,
        v.daily_revpar
      FROM v_hotel_daily_performance v
      JOIN hotels h ON h.id = v.hotel_id
      WHERE h.partner_id = ${partnerId}::bigint
        ${hotelFilter}
        ${fromFilter}
        ${toFilter}
      ORDER BY v.stay_date ASC, v.hotel_code ASC
    `,
    prisma.$queryRaw<SoldOutRoomTypeRow[]>`
      SELECT
        h.id AS hotel_id,
        h.code AS hotel_code,
        rt.id AS room_type_id,
        rt.code AS room_type_code,
        rt.name AS room_type_name,
        COUNT(*) FILTER (
          WHERE ri.is_closed = FALSE
            AND ri.total_allotment > 0
            AND ri.booked_count = ri.total_allotment
        )::int AS sold_out_days
      FROM room_inventory ri
      JOIN room_types rt ON rt.id = ri.room_type_id
      JOIN hotels h ON h.id = rt.hotel_id
      WHERE h.partner_id = ${partnerId}::bigint
        ${hotelFilter}
        AND ri.stay_date >= DATE_TRUNC('month', CURRENT_DATE)::date
        AND ri.stay_date < (DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month')::date
      GROUP BY h.id, h.code, rt.id, rt.code, rt.name
      ORDER BY sold_out_days DESC, h.code ASC, rt.code ASC
    `,
  ]);

  return {
    dailyOccupancy: dailyRows.map((row) => ({
      hotelId: row.hotel_id.toString(),
      hotelCode: row.hotel_code,
      hotelName: row.hotel_name,
      stayDate: row.stay_date.toISOString().slice(0, 10),
      totalAllotment: Number(row.total_allotment),
      bookedCount: Number(row.booked_count),
      heldCount: Number(row.held_count),
      availableRooms: Number(row.available_rooms),
      occupancyRatePct:
        row.occupancy_rate_pct !== null ? Number(row.occupancy_rate_pct) : 0,
      avgNightlyPrice:
        row.avg_nightly_price !== null ? Number(row.avg_nightly_price) : 0,
      estimatedDailyRevenue:
        row.estimated_daily_revenue !== null ? Number(row.estimated_daily_revenue) : 0,
      dailyRevpar: row.daily_revpar !== null ? Number(row.daily_revpar) : 0,
    })),
    soldOutRoomTypes: soldOutRows.map((row) => ({
      hotelId: row.hotel_id.toString(),
      hotelCode: row.hotel_code,
      roomTypeId: row.room_type_id.toString(),
      roomTypeCode: row.room_type_code,
      roomTypeName: row.room_type_name,
      soldOutDays: Number(row.sold_out_days),
    })),
  };
}

/** Returns partner payment summaries from `v_hotel_payment_summary` + `Q08` + `Q10` (BR01). */
export async function getPartnerPaymentsReport(
  partnerId: bigint,
  query: PartnerHotelReportQuery,
) {
  if (query.hotelId !== undefined) {
    await assertHotelOwnership(partnerId, query.hotelId);
  }

  const viewHotelFilter = buildHotelFilter('hotel_id', query.hotelId);
  const hotelFilter = buildHotelFilter('h.id', query.hotelId);

  const [summaryRows, monthlyRows, cumulativeRows] = await Promise.all([
    prisma.$queryRaw<PaymentSummaryViewRow[]>`
      SELECT
        hotel_id,
        hotel_code,
        hotel_name,
        partner_id,
        active_or_completed_bookings::int,
        total_charged,
        total_refunded,
        net_collected
      FROM v_hotel_payment_summary
      WHERE partner_id = ${partnerId}::bigint
        ${viewHotelFilter}
      ORDER BY net_collected DESC, hotel_code ASC
    `,
    prisma.$queryRaw<MonthlyPaymentRow[]>`
      WITH booking_pay_agg AS (
        SELECT
          DATE_TRUNC('month', COALESCE(p.paid_at, p.created_at))::date AS pay_month,
          b.hotel_id,
          COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'CHARGE' AND p.status = 'SUCCESS'), 0)::numeric(18, 0) AS charged_amt,
          COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'REFUND' AND p.status = 'SUCCESS'), 0)::numeric(18, 0) AS refunded_amt
        FROM payments p
        JOIN bookings b ON b.id = p.booking_id
        GROUP BY DATE_TRUNC('month', COALESCE(p.paid_at, p.created_at))::date, b.hotel_id
      )
      SELECT
        bpa.pay_month,
        h.id AS hotel_id,
        h.code AS hotel_code,
        h.name AS hotel_name,
        bpa.charged_amt AS total_charged,
        bpa.refunded_amt AS total_refunded,
        (bpa.charged_amt - bpa.refunded_amt) AS net_collected
      FROM booking_pay_agg bpa
      JOIN hotels h ON h.id = bpa.hotel_id
      WHERE h.partner_id = ${partnerId}::bigint
        ${hotelFilter}
      ORDER BY bpa.pay_month DESC, net_collected DESC, h.code ASC
    `,
    prisma.$queryRaw<DailyCumulativeRow[]>`
      WITH daily_hotel_net AS (
        SELECT
          h.id AS hotel_id,
          h.code AS hotel_code,
          DATE_TRUNC('day', COALESCE(p.paid_at, p.created_at))::date AS pay_date,
          SUM(CASE WHEN p.payment_type = 'CHARGE' THEN p.amount ELSE -p.amount END)::numeric(18, 0) AS daily_net
        FROM payments p
        JOIN bookings b ON b.id = p.booking_id
        JOIN hotels h ON h.id = b.hotel_id
        WHERE p.status = 'SUCCESS'
          AND h.partner_id = ${partnerId}::bigint
          ${hotelFilter}
        GROUP BY h.id, h.code, DATE_TRUNC('day', COALESCE(p.paid_at, p.created_at))::date
      )
      SELECT
        hotel_id,
        hotel_code,
        pay_date,
        daily_net,
        SUM(daily_net) OVER (
          PARTITION BY hotel_id
          ORDER BY pay_date ASC
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        )::numeric(18, 0) AS cumulative_net
      FROM daily_hotel_net
      ORDER BY hotel_code ASC, pay_date ASC
    `,
  ]);

  return {
    hotelSummaries: summaryRows.map((row) => ({
      hotelId: row.hotel_id.toString(),
      hotelCode: row.hotel_code,
      hotelName: row.hotel_name,
      partnerId: row.partner_id.toString(),
      activeOrCompletedBookings: Number(row.active_or_completed_bookings),
      totalCharged: Number(row.total_charged),
      totalRefunded: Number(row.total_refunded),
      netCollected: Number(row.net_collected),
    })),
    monthlyBreakdown: monthlyRows.map((row) => ({
      payMonth: row.pay_month.toISOString().slice(0, 10),
      hotelId: row.hotel_id.toString(),
      hotelCode: row.hotel_code,
      hotelName: row.hotel_name,
      totalCharged: Number(row.total_charged),
      totalRefunded: Number(row.total_refunded),
      netCollected: Number(row.net_collected),
    })),
    dailyCumulative: cumulativeRows.map((row) => ({
      hotelId: row.hotel_id.toString(),
      hotelCode: row.hotel_code,
      payDate: row.pay_date.toISOString().slice(0, 10),
      dailyNet: Number(row.daily_net),
      cumulativeNet: Number(row.cumulative_net),
    })),
  };
}

/** Returns partner operational overview (`Q13` cancel rate, `Q14` monthly ADR/RevPAR, `Q17` review star distribution) (BR01). */
export async function getPartnerOverviewReport(
  partnerId: bigint,
  query: PartnerHotelReportQuery,
) {
  if (query.hotelId !== undefined) {
    await assertHotelOwnership(partnerId, query.hotelId);
  }

  const hotelFilter = buildHotelFilter('h.id', query.hotelId);

  const [cancelRows, adrRevparRows, reviewDistRows] = await Promise.all([
    prisma.$queryRaw<CancelStatsRow[]>`
      WITH hotel_cancel_stats AS (
        SELECT
          h.id AS hotel_id,
          h.code AS hotel_code,
          h.name AS hotel_name,
          COUNT(b.id)::int AS total_orders,
          COUNT(b.id) FILTER (WHERE b.status = 'CANCELLED')::int AS cancelled_orders
        FROM hotels h
        JOIN bookings b ON b.hotel_id = h.id
        WHERE h.partner_id = ${partnerId}::bigint
          ${hotelFilter}
        GROUP BY h.id, h.code, h.name
        HAVING COUNT(b.id) >= 1
      )
      SELECT
        hotel_id,
        hotel_code,
        hotel_name,
        total_orders,
        cancelled_orders,
        ROUND(cancelled_orders::numeric * 100.0 / NULLIF(total_orders, 0), 2) AS cancel_rate_pct
      FROM hotel_cancel_stats
      ORDER BY cancel_rate_pct DESC, total_orders DESC, hotel_code ASC
    `,
    prisma.$queryRaw<MonthlyAdrRevparRow[]>`
      WITH monthly_capacity AS (
        SELECT
          h.id AS hotel_id,
          DATE_TRUNC('month', ri.stay_date)::date AS stay_month,
          COALESCE(SUM(ri.total_allotment) FILTER (WHERE ri.is_closed = FALSE), 0)::int AS open_room_nights
        FROM hotels h
        JOIN room_types rt ON rt.hotel_id = h.id
        JOIN room_inventory ri ON ri.room_type_id = rt.id
        WHERE h.partner_id = ${partnerId}::bigint
          ${hotelFilter}
        GROUP BY h.id, DATE_TRUNC('month', ri.stay_date)::date
      ),
      monthly_revenue AS (
        SELECT
          b.hotel_id,
          DATE_TRUNC('month', bnr.stay_date)::date AS stay_month,
          COALESCE(SUM(bnr.quantity), 0)::int AS booked_room_nights,
          COALESCE(SUM(bnr.quantity * bnr.nightly_price_snapshot), 0) AS room_revenue
        FROM bookings b
        JOIN hotels h ON h.id = b.hotel_id
        JOIN booking_night_rates bnr ON bnr.booking_id = b.id
        WHERE h.partner_id = ${partnerId}::bigint
          ${hotelFilter}
          AND b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')
        GROUP BY b.hotel_id, DATE_TRUNC('month', bnr.stay_date)::date
      )
      SELECT
        h.id AS hotel_id,
        h.code AS hotel_code,
        h.name AS hotel_name,
        mc.stay_month,
        mc.open_room_nights,
        COALESCE(mr.booked_room_nights, 0)::int AS booked_room_nights,
        COALESCE(mr.room_revenue, 0) AS room_revenue,
        COALESCE(ROUND(mr.room_revenue / NULLIF(mr.booked_room_nights, 0), 0), 0) AS adr,
        COALESCE(ROUND(mr.room_revenue / NULLIF(mc.open_room_nights, 0), 0), 0) AS revpar
      FROM monthly_capacity mc
      JOIN hotels h ON h.id = mc.hotel_id
      LEFT JOIN monthly_revenue mr
        ON mr.hotel_id = mc.hotel_id
       AND mr.stay_month = mc.stay_month
      ORDER BY mc.stay_month DESC, revpar DESC, h.code ASC
    `,
    prisma.$queryRaw<ReviewDistributionRow[]>`
      SELECT
        h.id AS hotel_id,
        h.code AS hotel_code,
        h.name AS hotel_name,
        COUNT(r.id)::int AS review_count,
        COALESCE(ROUND(AVG(r.rating), 2), 0.00) AS avg_rating,
        COUNT(r.id) FILTER (WHERE r.rating = 5)::int AS star_5,
        COUNT(r.id) FILTER (WHERE r.rating = 4)::int AS star_4,
        COUNT(r.id) FILTER (WHERE r.rating = 3)::int AS star_3,
        COUNT(r.id) FILTER (WHERE r.rating = 2)::int AS star_2,
        COUNT(r.id) FILTER (WHERE r.rating = 1)::int AS star_1,
        COALESCE(
          ROUND(COUNT(r.id) FILTER (WHERE r.rating >= 4)::numeric * 100.0 / NULLIF(COUNT(r.id), 0), 1),
          0.0
        ) AS positive_rate_pct
      FROM hotels h
      LEFT JOIN reviews r ON r.hotel_id = h.id
      WHERE h.partner_id = ${partnerId}::bigint
        ${hotelFilter}
      GROUP BY h.id, h.code, h.name
      ORDER BY avg_rating DESC, review_count DESC, h.code ASC
    `,
  ]);

  return {
    cancellationStats: cancelRows.map((row) => ({
      hotelId: row.hotel_id.toString(),
      hotelCode: row.hotel_code,
      hotelName: row.hotel_name,
      totalOrders: Number(row.total_orders),
      cancelledOrders: Number(row.cancelled_orders),
      cancelRatePct: row.cancel_rate_pct !== null ? Number(row.cancel_rate_pct) : 0,
    })),
    monthlyAdrRevpar: adrRevparRows.map((row) => ({
      hotelId: row.hotel_id.toString(),
      hotelCode: row.hotel_code,
      hotelName: row.hotel_name,
      stayMonth: row.stay_month.toISOString().slice(0, 10),
      openRoomNights: Number(row.open_room_nights),
      bookedRoomNights: Number(row.booked_room_nights),
      roomRevenue: Number(row.room_revenue),
      adr: Number(row.adr),
      revpar: Number(row.revpar),
    })),
    reviewDistribution: reviewDistRows.map((row) => ({
      hotelId: row.hotel_id.toString(),
      hotelCode: row.hotel_code,
      hotelName: row.hotel_name,
      reviewCount: Number(row.review_count),
      avgRating: Number(row.avg_rating),
      star5: Number(row.star_5),
      star4: Number(row.star_4),
      star3: Number(row.star_3),
      star2: Number(row.star_2),
      star1: Number(row.star_1),
      positiveRatePct: Number(row.positive_rate_pct),
    })),
  };
}

function extractAuditState(data: Prisma.JsonValue | null): string | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return null;
  }
  const rec = data as Record<string, unknown>;
  if (typeof rec.status === 'string') return rec.status;
  if (typeof rec.approval_status === 'string') return rec.approval_status;
  return null;
}

/** Queries paginated `audit_logs` for ADMIN with entity, actor, action, and date-range filters (`Q20`). */
export async function listAdminAuditLogs(query: AdminAuditLogsQuery) {
  const createdAtFilter: Prisma.DateTimeFilter = {};
  if (query.from !== undefined) {
    createdAtFilter.gte = parseAuditBoundaryDate(query.from, 'start');
  }
  if (query.to !== undefined) {
    createdAtFilter.lte = parseAuditBoundaryDate(query.to, 'end');
  }

  const where: Prisma.audit_logsWhereInput = {
    ...(query.entityType !== undefined ? { entity_type: query.entityType } : {}),
    ...(query.entityId !== undefined ? { entity_id: query.entityId } : {}),
    ...(query.actorId !== undefined ? { actor_id: query.actorId } : {}),
    ...(query.action !== undefined ? { action: query.action.toUpperCase() } : {}),
    ...(query.from !== undefined || query.to !== undefined ? { created_at: createdAtFilter } : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, rows] = await Promise.all([
    prisma.audit_logs.count({ where }),
    prisma.audit_logs.findMany({
      where,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      skip,
      take: query.pageSize,
      include: {
        users: {
          select: {
            full_name: true,
            email: true,
            role: true,
          },
        },
      },
    }),
  ]);

  return {
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
    items: rows.map((row) => ({
      id: row.id.toString(),
      actorId: row.actor_id !== null ? row.actor_id.toString() : null,
      actorName: row.users?.full_name ?? 'SYSTEM',
      actorEmail: row.users?.email ?? null,
      actorRole: row.users?.role ?? null,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      oldState: extractAuditState(row.old_data),
      newState: extractAuditState(row.new_data),
      oldData: row.old_data,
      newData: row.new_data,
      createdAt: row.created_at.toISOString(),
    })),
  };
}

interface AdminRankingRow {
  hotel_id: bigint;
  hotel_code: string;
  hotel_name: string;
  province_name: string;
  completed_room_nights: number;
  city_rank: number;
}

interface AdminAboveAvgPriceRow {
  hotel_id: bigint;
  hotel_code: string;
  hotel_name: string;
  province_name: string;
  hotel_avg_base_price: Prisma.Decimal | number | string;
  province_avg_base_price: Prisma.Decimal | number | string;
  diff_amount: Prisma.Decimal | number | string;
}

interface AdminDormantHotelRow {
  hotel_id: bigint;
  hotel_code: string;
  hotel_name: string;
  star_rating: number;
  partner_name: string;
  is_active: boolean;
}

interface AdminMismatchRow {
  booking_id: bigint;
  booking_code: string;
  status: string;
  total_amount: Prisma.Decimal | number | string;
  sum_night_rates: Prisma.Decimal | number | string;
  diff_amount: Prisma.Decimal | number | string;
}

interface AdminBookingFinanceRow {
  booking_code: string;
  status: string;
  total_amount: Prisma.Decimal | number | string;
  check_in_date: Date;
  check_out_date: Date;
  customer_name: string;
  hotel_name: string;
  room_type_name: string;
  room_count: number;
  night_rates: Prisma.JsonValue;
  total_charged: Prisma.Decimal | number | string;
  total_refunded: Prisma.Decimal | number | string;
}

interface AdminUserRow {
  id: bigint;
  email: string;
  full_name: string;
  phone: string | null;
  role: string;
  is_active: boolean;
  created_at: Date;
  total_bookings: number;
  total_spent: Prisma.Decimal | number | string;
  total_hotels: number;
  active_hotels: number;
}

/** Returns platform-wide admin analytics (`Q06`, `Q07`, `Q12`, `Q18`). */
export async function getAdminAnalyticsOverview() {
  const [rankingRows, priceRows, dormantRows, mismatchRows] = await Promise.all([
    prisma.$queryRaw<AdminRankingRow[]>`
      WITH RECURSIVE loc_province AS (
        SELECT id, parent_id, name, id AS root_province_id, name AS province_name
        FROM locations
        WHERE level = 'PROVINCE'
        UNION ALL
        SELECT c.id, c.parent_id, c.name, lp.root_province_id, lp.province_name
        FROM locations c
        JOIN loc_province lp ON c.parent_id = lp.id
      ),
      hotel_room_nights AS (
        SELECT
          h.id AS hotel_id,
          lp.province_name,
          h.code AS hotel_code,
          h.name AS hotel_name,
          COALESCE(SUM(bnr.quantity) FILTER (WHERE b.status = 'COMPLETED'), 0)::int AS completed_room_nights
        FROM hotels h
        JOIN loc_province lp ON lp.id = h.location_id
        LEFT JOIN bookings b ON b.hotel_id = h.id
        LEFT JOIN booking_night_rates bnr ON bnr.booking_id = b.id
        WHERE h.approval_status = 'APPROVED'
        GROUP BY lp.province_name, h.id, h.code, h.name
      )
      SELECT
        hotel_id,
        hotel_code,
        hotel_name,
        province_name,
        completed_room_nights,
        DENSE_RANK() OVER (PARTITION BY province_name ORDER BY completed_room_nights DESC)::int AS city_rank
      FROM hotel_room_nights
      ORDER BY province_name ASC, city_rank ASC, hotel_code ASC
    `,
    prisma.$queryRaw<AdminAboveAvgPriceRow[]>`
      WITH RECURSIVE loc_province AS (
        SELECT id, parent_id, id AS province_id, name AS province_name
        FROM locations
        WHERE level = 'PROVINCE'
        UNION ALL
        SELECT c.id, c.parent_id, lp.province_id, lp.province_name
        FROM locations c
        JOIN loc_province lp ON c.parent_id = lp.id
      ),
      hotel_prices AS (
        SELECT
          h.id AS hotel_id,
          h.code AS hotel_code,
          h.name AS hotel_name,
          lp.province_id,
          lp.province_name,
          ROUND(AVG(rt.base_price), 0) AS hotel_avg_base_price,
          ROUND(AVG(AVG(rt.base_price)) OVER (PARTITION BY lp.province_id), 0) AS province_avg_base_price
        FROM hotels h
        JOIN loc_province lp ON lp.id = h.location_id
        JOIN room_types rt ON rt.hotel_id = h.id
        WHERE h.approval_status = 'APPROVED'
          AND h.is_active = TRUE
          AND rt.is_active = TRUE
        GROUP BY h.id, h.code, h.name, lp.province_id, lp.province_name
      )
      SELECT
        hotel_id,
        hotel_code,
        hotel_name,
        province_name,
        hotel_avg_base_price,
        province_avg_base_price,
        (hotel_avg_base_price - province_avg_base_price) AS diff_amount
      FROM hotel_prices
      WHERE hotel_avg_base_price > province_avg_base_price
      ORDER BY diff_amount DESC, hotel_code ASC
    `,
    prisma.$queryRaw<AdminDormantHotelRow[]>`
      SELECT
        h.id AS hotel_id,
        h.code AS hotel_code,
        h.name AS hotel_name,
        h.star_rating::int AS star_rating,
        u.full_name AS partner_name,
        h.is_active
      FROM hotels h
      JOIN users u ON u.id = h.partner_id
      WHERE h.approval_status = 'APPROVED'
        AND h.is_active = TRUE
        AND NOT EXISTS (
          SELECT 1
          FROM bookings b
          WHERE b.hotel_id = h.id
            AND b.created_at >= NOW() - INTERVAL '30 days'
            AND b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')
        )
      ORDER BY h.code ASC
    `,
    prisma.$queryRaw<AdminMismatchRow[]>`
      SELECT
        b.id AS booking_id,
        b.booking_code,
        b.status,
        b.total_amount,
        COALESCE(SUM(bnr.quantity * bnr.nightly_price_snapshot), 0) AS sum_night_rates,
        (b.total_amount - COALESCE(SUM(bnr.quantity * bnr.nightly_price_snapshot), 0)) AS diff_amount
      FROM bookings b
      LEFT JOIN booking_night_rates bnr ON bnr.booking_id = b.id
      GROUP BY b.id, b.booking_code, b.status, b.total_amount
      HAVING b.total_amount <> COALESCE(SUM(bnr.quantity * bnr.nightly_price_snapshot), 0)
      ORDER BY ABS(b.total_amount - COALESCE(SUM(bnr.quantity * bnr.nightly_price_snapshot), 0)) DESC, b.id DESC
    `,
  ]);

  return {
    rankings: rankingRows.map((r) => ({
      hotelId: r.hotel_id.toString(),
      hotelCode: r.hotel_code,
      hotelName: r.hotel_name,
      provinceName: r.province_name,
      completedRoomNights: Number(r.completed_room_nights),
      cityRank: Number(r.city_rank),
    })),
    aboveAveragePricing: priceRows.map((r) => ({
      hotelId: r.hotel_id.toString(),
      hotelCode: r.hotel_code,
      hotelName: r.hotel_name,
      provinceName: r.province_name,
      hotelAvgBasePrice: Number(r.hotel_avg_base_price),
      provinceAvgBasePrice: Number(r.province_avg_base_price),
      diffAmount: Number(r.diff_amount),
    })),
    dormantHotels: dormantRows.map((r) => ({
      hotelId: r.hotel_id.toString(),
      hotelCode: r.hotel_code,
      hotelName: r.hotel_name,
      starRating: Number(r.star_rating),
      partnerName: r.partner_name,
      isActive: Boolean(r.is_active),
    })),
    amountMismatches: mismatchRows.map((r) => ({
      bookingId: r.booking_id.toString(),
      bookingCode: r.booking_code,
      status: r.status,
      totalAmount: Number(r.total_amount),
      sumNightRates: Number(r.sum_night_rates),
      diffAmount: Number(r.diff_amount),
    })),
  };
}

/** Returns financial night-rate snapshot & charge/refund breakdown for a booking (`Q03`). */
export async function getAdminBookingFinance(bookingCode: string) {
  const code = bookingCode.trim().toUpperCase();
  const rows = await prisma.$queryRaw<AdminBookingFinanceRow[]>`
    WITH pay_summary AS (
      SELECT
        p.booking_id,
        COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'SUCCESS' AND p.payment_type = 'CHARGE'), 0) AS total_charged,
        COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'SUCCESS' AND p.payment_type = 'REFUND'), 0) AS total_refunded
      FROM payments p
      GROUP BY p.booking_id
    ),
    item_counts AS (
      SELECT
        bi.booking_id,
        bi.room_type_id,
        COUNT(*)::int AS room_count
      FROM booking_items bi
      GROUP BY bi.booking_id, bi.room_type_id
    )
    SELECT
      b.booking_code,
      b.status,
      b.total_amount,
      b.check_in_date,
      b.check_out_date,
      u.full_name AS customer_name,
      h.name AS hotel_name,
      rt.name AS room_type_name,
      ic.room_count,
      JSONB_AGG(
        JSONB_BUILD_OBJECT('stay_date', bnr.stay_date, 'qty', bnr.quantity, 'price', bnr.nightly_price_snapshot)
        ORDER BY bnr.stay_date ASC
      ) AS night_rates,
      COALESCE(ps.total_charged, 0) AS total_charged,
      COALESCE(ps.total_refunded, 0) AS total_refunded
    FROM bookings b
    JOIN users u ON u.id = b.customer_id
    JOIN hotels h ON h.id = b.hotel_id
    JOIN item_counts ic ON ic.booking_id = b.id
    JOIN room_types rt ON rt.id = ic.room_type_id
    LEFT JOIN booking_night_rates bnr ON bnr.booking_id = b.id AND bnr.room_type_id = ic.room_type_id
    LEFT JOIN pay_summary ps ON ps.booking_id = b.id
    WHERE UPPER(b.booking_code) = ${code}
    GROUP BY b.id, b.booking_code, b.status, b.total_amount, b.check_in_date, b.check_out_date, u.full_name, h.name, rt.name, ic.room_count, ps.total_charged, ps.total_refunded
  `;

  if (rows.length === 0) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', `Không tìm thấy đơn đặt phòng ${code}`);
  }

  const head = rows[0]!;
  return {
    bookingCode: head.booking_code,
    status: head.status,
    totalAmount: Number(head.total_amount),
    checkInDate: head.check_in_date.toISOString().slice(0, 10),
    checkOutDate: head.check_out_date.toISOString().slice(0, 10),
    customerName: head.customer_name,
    hotelName: head.hotel_name,
    totalCharged: Number(head.total_charged),
    totalRefunded: Number(head.total_refunded),
    items: rows.map((r) => ({
      roomTypeName: r.room_type_name,
      roomCount: Number(r.room_count),
      nightRates: Array.isArray(r.night_rates) ? r.night_rates : [],
    })),
  };
}

/** Lists platform users with booking/hotel activity stats for ADMIN (`Q15`). */
export async function listAdminUsers(query: AdminUsersQuery) {
  const roleFilter = query.role !== undefined ? Prisma.sql`AND u.role = ${query.role}` : Prisma.empty;
  const activeFilter =
    query.isActive !== undefined ? Prisma.sql`AND u.is_active = ${query.isActive}` : Prisma.empty;
  const searchPattern = query.q ? `%${query.q.toLowerCase()}%` : null;
  const searchFilter = searchPattern
    ? Prisma.sql`AND (LOWER(u.email) LIKE ${searchPattern} OR LOWER(u.full_name) LIKE ${searchPattern})`
    : Prisma.empty;

  const rows = await prisma.$queryRaw<AdminUserRow[]>`
    WITH customer_stats AS (
      SELECT
        b.customer_id AS user_id,
        COUNT(b.id) FILTER (WHERE b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED'))::int AS total_bookings,
        COALESCE(SUM(b.total_amount) FILTER (WHERE b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')), 0) AS total_spent
      FROM bookings b
      GROUP BY b.customer_id
    ),
    partner_stats AS (
      SELECT
        h.partner_id AS user_id,
        COUNT(DISTINCT h.id)::int AS total_hotels,
        COUNT(DISTINCT h.id) FILTER (WHERE h.approval_status = 'APPROVED' AND h.is_active = TRUE)::int AS active_hotels
      FROM hotels h
      GROUP BY h.partner_id
    )
    SELECT
      u.id,
      u.email,
      u.full_name,
      u.phone,
      u.role,
      u.is_active,
      u.created_at,
      COALESCE(cs.total_bookings, 0)::int AS total_bookings,
      COALESCE(cs.total_spent, 0) AS total_spent,
      COALESCE(ps.total_hotels, 0)::int AS total_hotels,
      COALESCE(ps.active_hotels, 0)::int AS active_hotels
    FROM users u
    LEFT JOIN customer_stats cs ON cs.user_id = u.id
    LEFT JOIN partner_stats ps ON ps.user_id = u.id
    WHERE 1 = 1
      ${roleFilter}
      ${activeFilter}
      ${searchFilter}
    ORDER BY u.role ASC, u.is_active DESC, u.created_at DESC
  `;

  return {
    items: rows.map((u) => ({
      id: u.id.toString(),
      email: u.email,
      fullName: u.full_name,
      phone: u.phone,
      role: u.role,
      isActive: Boolean(u.is_active),
      createdAt: u.created_at.toISOString(),
      totalBookings: Number(u.total_bookings),
      totalSpent: Number(u.total_spent),
      totalHotels: Number(u.total_hotels),
      activeHotels: Number(u.active_hotels),
    })),
  };
}

/** Locks or unlocks a user account for ADMIN (prevents self-lock) and writes an audit log entry. */
export async function updateAdminUserStatus(
  adminId: bigint,
  targetUserId: bigint,
  isActive: boolean,
) {
  if (adminId === targetUserId && !isActive) {
    throw new AppError(403, 'CANNOT_LOCK_SELF', 'Không thể tự khóa tài khoản quản trị đang đăng nhập');
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.users.findUnique({
      where: { id: targetUserId },
      select: { id: true, email: true, full_name: true, role: true, is_active: true },
    });
    if (!existing) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản người dùng');
    }

    const updated = await tx.users.update({
      where: { id: targetUserId },
      data: { is_active: isActive },
      select: { id: true, email: true, full_name: true, role: true, is_active: true },
    });

    await tx.audit_logs.create({
      data: {
        actor_id: adminId,
        action: isActive ? 'USER_UNLOCK' : 'USER_LOCK',
        entity_type: 'USER',
        entity_id: targetUserId.toString(),
        old_data: { is_active: existing.is_active, email: existing.email },
        new_data: { is_active: updated.is_active, email: updated.email },
      },
    });

    return {
      id: updated.id.toString(),
      email: updated.email,
      fullName: updated.full_name,
      role: updated.role,
      isActive: updated.is_active,
    };
  });
}
