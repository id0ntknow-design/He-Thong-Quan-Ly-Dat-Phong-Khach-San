-- Truy vấn đối chiếu đơn đặt phòng & thanh toán (Long): Q03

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
