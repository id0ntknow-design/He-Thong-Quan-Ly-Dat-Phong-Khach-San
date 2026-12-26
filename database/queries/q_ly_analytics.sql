-- Truy vấn thống kê, phân tích & kiểm toán (Ly): Q06, Q13, Q14, Q20

-- === Q06: Xếp hạng khách sạn theo số đêm phòng hoàn thành lưu trú trong thành phố (DENSE_RANK) ===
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
    SELECT lp.province_name,
           h.code,
           h.name,
           COALESCE(SUM(bnr.quantity) FILTER (WHERE b.status = 'COMPLETED'), 0) AS completed_room_nights
      FROM hotels h
      JOIN loc_province lp ON lp.id = h.location_id
      LEFT JOIN bookings b ON b.hotel_id = h.id
      LEFT JOIN booking_night_rates bnr ON bnr.booking_id = b.id
     WHERE h.approval_status = 'APPROVED'
     GROUP BY lp.province_name, h.id, h.code, h.name
)
SELECT province_name,
       code,
       name,
       completed_room_nights,
       DENSE_RANK() OVER (PARTITION BY province_name ORDER BY completed_room_nights DESC) AS city_rank
FROM hotel_room_nights
ORDER BY province_name, city_rank, code;

-- === Q13: Khách sạn có tỷ lệ hủy cao nhất trong kỳ (ít nhất 20 đơn trong 30 ngày qua) ===
WITH hotel_cancel_stats AS (
    SELECT h.id,
           h.code,
           h.name,
           COUNT(b.id) AS total_orders,
           COUNT(b.id) FILTER (WHERE b.status = 'CANCELLED') AS cancelled_orders
      FROM hotels h
      JOIN bookings b ON b.hotel_id = h.id
     WHERE b.created_at >= NOW() - INTERVAL '30 days'
     GROUP BY h.id, h.code, h.name
    HAVING COUNT(b.id) >= 20
)
SELECT code,
       name,
       total_orders,
       cancelled_orders,
       ROUND(cancelled_orders::NUMERIC * 100.0 / NULLIF(total_orders, 0), 2) AS cancel_rate_pct
FROM hotel_cancel_stats
ORDER BY cancel_rate_pct DESC, total_orders DESC, code;

-- === Q14: Doanh thu phòng bình quân & giá bán thực tế theo tháng (ADR & RevPAR) ===
WITH monthly_capacity AS (
    SELECT h.id AS hotel_id,
           DATE_TRUNC('month', ri.stay_date)::DATE AS stay_month,
           COALESCE(SUM(ri.total_allotment) FILTER (WHERE ri.is_closed = FALSE), 0) AS open_room_nights
      FROM hotels h
      JOIN room_types rt ON rt.hotel_id = h.id
      JOIN room_inventory ri ON ri.room_type_id = rt.id
     GROUP BY h.id, DATE_TRUNC('month', ri.stay_date)::DATE
),
monthly_revenue AS (
    SELECT b.hotel_id,
           DATE_TRUNC('month', bnr.stay_date)::DATE AS stay_month,
           COALESCE(SUM(bnr.quantity), 0) AS booked_room_nights,
           COALESCE(SUM(bnr.quantity * bnr.nightly_price_snapshot), 0) AS room_revenue
      FROM bookings b
      JOIN booking_night_rates bnr ON bnr.booking_id = b.id
     WHERE b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')
     GROUP BY b.hotel_id, DATE_TRUNC('month', bnr.stay_date)::DATE
)
SELECT h.code AS hotel_code,
       h.name AS hotel_name,
       mc.stay_month,
       mc.open_room_nights,
       COALESCE(mr.booked_room_nights, 0) AS booked_room_nights,
       COALESCE(mr.room_revenue, 0) AS room_revenue,
       COALESCE(ROUND(mr.room_revenue / NULLIF(mr.booked_room_nights, 0), 0), 0) AS adr,
       COALESCE(ROUND(mr.room_revenue / NULLIF(mc.open_room_nights, 0), 0), 0) AS revpar
FROM monthly_capacity mc
JOIN hotels h ON h.id = mc.hotel_id
LEFT JOIN monthly_revenue mr
  ON mr.hotel_id = mc.hotel_id
 AND mr.stay_month = mc.stay_month
ORDER BY mc.stay_month DESC, revpar DESC, h.code;

-- === Q20: Ai đã đổi trạng thái đơn hoặc duyệt khách sạn trong 30 ngày gần nhất (JSONB) ===
SELECT al.id,
       al.created_at,
       COALESCE(u.full_name, 'SYSTEM') AS actor_name,
       u.role AS actor_role,
       al.action,
       al.entity_type,
       al.entity_id,
       COALESCE(al.old_data->>'status', al.old_data->>'approval_status') AS old_state,
       COALESCE(al.new_data->>'status', al.new_data->>'approval_status') AS new_state
FROM audit_logs al
LEFT JOIN users u ON u.id = al.actor_id
WHERE al.created_at >= NOW() - INTERVAL '30 days'
ORDER BY al.created_at DESC, al.id DESC
LIMIT 25;
