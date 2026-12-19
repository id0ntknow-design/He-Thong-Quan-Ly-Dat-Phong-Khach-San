-- Truy vấn đối chiếu đơn đặt phòng, hủy & thanh toán (Long): Q03, Q10, Q13, Q18

-- === Q03: Một đơn đã chốt giá bao nhiêu cho từng loại phòng/đêm và đã thu/hoàn bao nhiêu ===
WITH pay_summary AS (
    SELECT p.booking_id,
           COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'SUCCESS' AND p.payment_type = 'CHARGE'), 0) AS total_charged,
           COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'SUCCESS' AND p.payment_type = 'REFUND'), 0) AS total_refunded
      FROM payments p
     GROUP BY p.booking_id
)
SELECT b.booking_code,
       b.status,
       u.full_name AS customer_name,
       h.name AS hotel_name,
       rt.name AS room_type_name,
       COUNT(DISTINCT bi.line_no) AS room_count,
       JSONB_AGG(DISTINCT JSONB_BUILD_OBJECT('stay_date', bnr.stay_date, 'qty', bnr.quantity, 'price', bnr.nightly_price_snapshot)) AS night_rates,
       COALESCE(ps.total_charged, 0) AS total_charged,
       COALESCE(ps.total_refunded, 0) AS total_refunded
FROM bookings b
JOIN users u ON u.id = b.customer_id
JOIN hotels h ON h.id = b.hotel_id
JOIN booking_items bi ON bi.booking_id = b.id
JOIN room_types rt ON rt.id = bi.room_type_id
JOIN booking_night_rates bnr ON bnr.booking_id = b.id AND bnr.room_type_id = bi.room_type_id
LEFT JOIN pay_summary ps ON ps.booking_id = b.id
WHERE b.booking_code = 'BK-DEMO-REF01'
GROUP BY b.id, b.booking_code, b.status, u.full_name, h.name, rt.name, ps.total_charged, ps.total_refunded;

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

-- === Q18: Đối chiếu chênh lệch bookings.total_amount và tổng booking_night_rates ===
SELECT b.id,
       b.booking_code,
       b.total_amount,
       COALESCE(SUM(bnr.quantity * bnr.nightly_price_snapshot), 0) AS sum_night_rates
FROM bookings b
JOIN booking_night_rates bnr ON bnr.booking_id = b.id
GROUP BY b.id, b.booking_code, b.total_amount
HAVING b.total_amount <> COALESCE(SUM(bnr.quantity * bnr.nightly_price_snapshot), 0);
