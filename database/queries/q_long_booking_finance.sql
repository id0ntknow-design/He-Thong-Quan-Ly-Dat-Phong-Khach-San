-- Truy vấn đối chiếu đơn đặt phòng & thanh toán (Long): Q03, Q08, Q10

-- === Q03: Một đơn đã chốt giá bao nhiêu cho từng loại phòng/đêm và đã thu/hoàn bao nhiêu ===
WITH pay_summary AS (
    SELECT p.booking_id,
           COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'SUCCESS' AND p.payment_type = 'CHARGE'), 0) AS total_charged,
           COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'SUCCESS' AND p.payment_type = 'REFUND'), 0) AS total_refunded
      FROM payments p
     GROUP BY p.booking_id
),
item_counts AS (
    SELECT bi.booking_id,
           bi.room_type_id,
           COUNT(*) AS room_count
      FROM booking_items bi
     GROUP BY bi.booking_id, bi.room_type_id
)
SELECT b.booking_code,
       b.status,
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
JOIN booking_night_rates bnr ON bnr.booking_id = b.id AND bnr.room_type_id = ic.room_type_id
LEFT JOIN pay_summary ps ON ps.booking_id = b.id
WHERE b.booking_code = 'BK-DEMO-REF01'
GROUP BY b.id, b.booking_code, b.status, u.full_name, h.name, rt.name, ic.room_count, ps.total_charged, ps.total_refunded;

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
