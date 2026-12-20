-- Q06: Danh sach khach san dang mo ban (view cong khai)
SELECT
    id AS hotel_id,
    code AS hotel_code,
    name AS hotel_name,
    location_name,
    star_rating,
    avg_rating,
    review_count
FROM v_public_hotel_listings
WHERE avg_rating >= 4.0
ORDER BY avg_rating DESC, review_count DESC;

-- Q07: Ty le lap day phong 30 ngay gan nhat
SELECT
    hotel_id,
    hotel_name,
    stay_date,
    total_rooms AS total_allotment,
    booked_rooms,
    held_rooms,
    (total_rooms - booked_rooms - held_rooms) AS available_rooms,
    occupancy_pct AS occupancy_rate_pct
FROM v_hotel_daily_occupancy
WHERE stay_date >= CURRENT_DATE - INTERVAL '30 days'
ORDER BY stay_date DESC, occupancy_rate_pct DESC;

-- Q08: Tong hop doanh thu thuc thu theo khach san & doi tac
SELECT
    hotel_id,
    hotel_name,
    paid_bookings AS active_or_completed_bookings,
    total_charged,
    total_refunded,
    net_revenue AS net_collected
FROM v_hotel_payment_summary
ORDER BY net_collected DESC, active_or_completed_bookings DESC;

-- Q14: Thong ke don can check-in trong 7 ngay toi
SELECT
    h.id   AS hotel_id,
    h.name AS hotel_name,
    b.status,
    COUNT(b.id) AS total_bookings,
    MIN(b.check_in_date) AS earliest_check_in,
    MAX(b.check_in_date) AS latest_check_in
FROM bookings b
JOIN hotels h ON h.id = b.hotel_id
WHERE b.check_in_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '7 days'
  AND b.status IN ('CONFIRMED', 'CHECKED_IN', 'HOLD', 'PENDING_PAYMENT')
GROUP BY h.id, h.name, b.status
ORDER BY h.id, b.status;

-- Q20: Kiem toan nhat ky thay doi trang thai bookings & hotels (30 ngay)
SELECT
    al.id AS audit_id,
    al.created_at,
    al.actor_id,
    u.full_name AS actor_name,
    al.action,
    al.entity_type,
    al.entity_id,
    al.old_data ->> 'status' AS old_status,
    al.new_data ->> 'status' AS new_status,
    al.old_data ->> 'approval_status' AS old_approval_status,
    al.new_data ->> 'approval_status' AS new_approval_status
FROM audit_logs al
LEFT JOIN users u ON u.id = al.actor_id
WHERE al.entity_type IN ('bookings', 'hotels')
  AND al.created_at >= NOW() - INTERVAL '30 days'
ORDER BY al.created_at DESC
LIMIT 100;
