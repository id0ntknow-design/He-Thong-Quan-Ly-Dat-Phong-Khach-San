-- Truy vấn thống kê, phân tích & kiểm toán (Ly): Q06, Q07, Q08, Q10, Q13, Q14, Q20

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

-- === Q07: Khách sạn có giá trung bình loại phòng mở bán cao hơn mặt bằng cùng tỉnh/thành phố (Window Function) ===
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
    SELECT h.id AS hotel_id,
           h.code,
           h.name,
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
SELECT code,
       name,
       province_name,
       hotel_avg_base_price,
       province_avg_base_price,
       (hotel_avg_base_price - province_avg_base_price) AS diff_amount
FROM hotel_prices
WHERE hotel_avg_base_price > province_avg_base_price
ORDER BY diff_amount DESC, code;

-- === Q08: Mỗi tháng, từng khách sạn ghi nhận tiền thu, tiền hoàn và chênh lệch ===
WITH booking_pay_agg AS (
    SELECT DATE_TRUNC('month', COALESCE(p.paid_at, p.created_at))::DATE AS pay_month,
           b.hotel_id,
           COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'CHARGE' AND p.status = 'SUCCESS'), 0) AS charged_amt,
           COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'REFUND' AND p.status = 'SUCCESS'), 0) AS refunded_amt
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
     GROUP BY DATE_TRUNC('month', COALESCE(p.paid_at, p.created_at))::DATE, b.hotel_id
)
SELECT bpa.pay_month,
       h.code AS hotel_code,
       h.name AS hotel_name,
       bpa.charged_amt AS total_charged,
       bpa.refunded_amt AS total_refunded,
       (bpa.charged_amt - bpa.refunded_amt) AS net_collected
FROM booking_pay_agg bpa
JOIN hotels h ON h.id = bpa.hotel_id
ORDER BY bpa.pay_month DESC, net_collected DESC, h.code;

-- === Q10: Tiền thu ròng lũy kế theo ngày của từng khách sạn trong kỳ (SUM OVER) ===
WITH daily_hotel_net AS (
    SELECT h.code AS hotel_code,
           DATE_TRUNC('day', COALESCE(p.paid_at, p.created_at))::DATE AS pay_date,
           SUM(CASE WHEN p.payment_type = 'CHARGE' THEN p.amount ELSE -p.amount END) AS daily_net
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
      JOIN hotels h ON h.id = b.hotel_id
     WHERE p.status = 'SUCCESS'
     GROUP BY h.code, DATE_TRUNC('day', COALESCE(p.paid_at, p.created_at))::DATE
)
SELECT hotel_code,
       pay_date,
       daily_net,
       SUM(daily_net) OVER (PARTITION BY hotel_code ORDER BY pay_date ASC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative_net
FROM daily_hotel_net
ORDER BY hotel_code, pay_date;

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
