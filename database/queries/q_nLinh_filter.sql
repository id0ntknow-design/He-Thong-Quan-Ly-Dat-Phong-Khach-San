-- Truy vấn nhóm dễ (NLinh): Q12, Q15, Q16

-- === Q12: Khách sạn đã duyệt chưa có đơn trong 30 ngày qua ở trạng thái CONFIRMED/CHECKED_IN/COMPLETED ===
SELECT h.code, h.name
FROM hotels h
WHERE h.approval_status = 'APPROVED'
  AND h.is_active = TRUE
  AND NOT EXISTS (
      SELECT 1
        FROM bookings b
       WHERE b.hotel_id = h.id
         AND b.created_at >= NOW() - INTERVAL '30 days'
         AND b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')
  )
ORDER BY h.code;

-- === Q15: Thống kê người dùng & hoạt động theo vai trò phục vụ Admin quản lý khóa/mở khóa tài khoản ===
WITH customer_stats AS (
    SELECT b.customer_id AS user_id,
           COUNT(b.id) FILTER (WHERE b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')) AS total_bookings,
           COALESCE(SUM(b.total_amount) FILTER (WHERE b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')), 0) AS total_spent
      FROM bookings b
     GROUP BY b.customer_id
),
partner_stats AS (
    SELECT h.partner_id AS user_id,
           COUNT(DISTINCT h.id) AS total_hotels,
           COUNT(DISTINCT h.id) FILTER (WHERE h.approval_status = 'APPROVED' AND h.is_active = TRUE) AS active_hotels
      FROM hotels h
     GROUP BY h.partner_id
)
SELECT u.id,
       u.email,
       u.full_name,
       u.role,
       u.is_active,
       u.created_at,
       COALESCE(cs.total_bookings, 0) AS total_bookings,
       COALESCE(cs.total_spent, 0) AS total_spent,
       COALESCE(ps.total_hotels, 0) AS total_hotels,
       COALESCE(ps.active_hotels, 0) AS active_hotels
FROM users u
LEFT JOIN customer_stats cs ON cs.user_id = u.id
LEFT JOIN partner_stats ps ON ps.user_id = u.id
ORDER BY u.role ASC, u.is_active DESC, u.created_at DESC;

-- === Q16: Những đơn đã xác nhận sẽ nhận phòng hôm nay ở khách sạn của đối tác ===
SELECT b.booking_code,
       h.code AS hotel_code,
       h.name AS hotel_name,
       u.full_name AS customer_name,
       b.check_in_date,
       b.check_out_date,
       COUNT(bi.line_no) AS rooms_needed
FROM bookings b
JOIN hotels h ON h.id = b.hotel_id
JOIN users partner ON partner.id = h.partner_id
JOIN users u ON u.id = b.customer_id
JOIN booking_items bi ON bi.booking_id = b.id
WHERE partner.email = 'doitac.hanoi@hotelota.vn'
  AND b.status = 'CONFIRMED'
  AND b.check_in_date = CURRENT_DATE
GROUP BY b.id, b.booking_code, h.code, h.name, u.full_name, b.check_in_date, b.check_out_date
ORDER BY b.booking_code;
