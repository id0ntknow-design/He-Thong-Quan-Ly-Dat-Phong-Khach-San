-- Truy vấn thống kê & kiểm toán (Ly): Q06, Q07, Q08, Q14, Q20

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

-- === Q07: Khách sạn có giá trung bình loại phòng mở bán cao hơn mặt bằng cùng địa điểm ===
SELECT h.code,
       h.name,
       h.location_id,
       ROUND(AVG(rt.base_price), 0) AS hotel_avg_base_price
FROM hotels h
JOIN room_types rt ON rt.hotel_id = h.id
WHERE h.approval_status = 'APPROVED'
  AND rt.is_active = TRUE
GROUP BY h.id, h.code, h.name, h.location_id
HAVING AVG(rt.base_price) > (
    SELECT AVG(rt2.base_price)
      FROM hotels h2
      JOIN room_types rt2 ON rt2.hotel_id = h2.id
     WHERE h2.location_id = h.location_id
       AND h2.approval_status = 'APPROVED'
       AND rt2.is_active = TRUE
)
ORDER BY hotel_avg_base_price DESC;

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

-- === Q14: Công suất đặt phòng theo tháng của mỗi khách sạn ===
SELECT h.code AS hotel_code,
       h.name AS hotel_name,
       DATE_TRUNC('month', ri.stay_date)::DATE AS stay_month,
       SUM(ri.total_allotment) AS total_allotment,
       SUM(ri.booked_count) AS total_booked,
       ROUND(SUM(ri.booked_count)::NUMERIC * 100.0 / NULLIF(SUM(ri.total_allotment), 0), 2) AS occupancy_pct
FROM hotels h
JOIN room_types rt ON rt.hotel_id = h.id
JOIN room_inventory ri ON ri.room_type_id = rt.id
GROUP BY h.id, h.code, h.name, DATE_TRUNC('month', ri.stay_date)::DATE
ORDER BY stay_month DESC, occupancy_pct DESC, h.code;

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
