-- Truy vấn lọc nghiệp vụ (NLinh): Q12, Q15, Q16, Q17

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
-- === Q15: Những đơn đang giữ đã đến hạn giải phóng chỗ ===
SELECT b.id,
       b.booking_code,
       h.code AS hotel_code,
       b.hold_expires_at,
       b.total_amount
FROM bookings b
JOIN hotels h ON h.id = b.hotel_id
WHERE b.status IN ('HOLD', 'PENDING_PAYMENT')
  AND b.hold_expires_at < NOW()
ORDER BY b.hold_expires_at ASC;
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
-- === Q17: Những khách sạn có đơn đã hoàn thành nhưng chưa được khách đánh giá ===
SELECT DISTINCT h.code AS hotel_code,
       h.name AS hotel_name,
       b.booking_code,
       b.check_out_date
FROM bookings b
JOIN hotels h ON h.id = b.hotel_id
LEFT JOIN reviews r ON r.booking_id = b.id
WHERE b.status = 'COMPLETED'
  AND r.id IS NULL
ORDER BY h.code, b.check_out_date;
