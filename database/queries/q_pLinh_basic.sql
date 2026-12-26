-- Truy vấn nhóm dễ (PLinh): Q09, Q17, Q18, Q19
-- Lưu ý: Đã bỏ Q02 & Q05 vì trùng với view v_public_hotel_listings.

-- === Q09: Loại phòng có số ngày mở bán đã hết chỗ (booked_count = total_allotment) trong tháng ===
SELECT h.code AS hotel_code,
       rt.code AS room_type_code,
       rt.name AS room_type_name,
       COUNT(*) FILTER (WHERE ri.is_closed = FALSE AND ri.total_allotment > 0 AND ri.booked_count = ri.total_allotment) AS sold_out_days
FROM room_inventory ri
JOIN room_types rt ON rt.id = ri.room_type_id
JOIN hotels h ON h.id = rt.hotel_id
WHERE ri.stay_date >= DATE_TRUNC('month', CURRENT_DATE)::DATE
  AND ri.stay_date < (DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month')::DATE
GROUP BY h.code, rt.id, rt.code, rt.name
HAVING COUNT(*) FILTER (WHERE ri.is_closed = FALSE AND ri.total_allotment > 0 AND ri.booked_count = ri.total_allotment) > 15
ORDER BY sold_out_days DESC, h.code;

-- === Q17: Phân bố đánh giá theo mức sao (1–5 sao) và điểm trung bình từng khách sạn ===
SELECT h.code AS hotel_code,
       h.name AS hotel_name,
       COUNT(r.id) AS review_count,
       COALESCE(ROUND(AVG(r.rating), 2), 0.00) AS avg_rating,
       COUNT(r.id) FILTER (WHERE r.rating = 5) AS star_5,
       COUNT(r.id) FILTER (WHERE r.rating = 4) AS star_4,
       COUNT(r.id) FILTER (WHERE r.rating = 3) AS star_3,
       COUNT(r.id) FILTER (WHERE r.rating = 2) AS star_2,
       COUNT(r.id) FILTER (WHERE r.rating = 1) AS star_1,
       COALESCE(
           ROUND(COUNT(r.id) FILTER (WHERE r.rating >= 4)::NUMERIC * 100.0 / NULLIF(COUNT(r.id), 0), 1),
           0.0
       ) AS positive_rate_pct
FROM hotels h
LEFT JOIN reviews r ON r.hotel_id = h.id
WHERE h.approval_status = 'APPROVED'
GROUP BY h.id, h.code, h.name
ORDER BY avg_rating DESC, review_count DESC, h.code;

-- === Q18: Đối chiếu chênh lệch bookings.total_amount và tổng booking_night_rates (LEFT JOIN bắt cả đơn thiếu dòng đêm) ===
SELECT b.id,
       b.booking_code,
       b.status,
       b.total_amount,
       COALESCE(SUM(bnr.quantity * bnr.nightly_price_snapshot), 0) AS sum_night_rates,
       (b.total_amount - COALESCE(SUM(bnr.quantity * bnr.nightly_price_snapshot), 0)) AS diff_amount
FROM bookings b
LEFT JOIN booking_night_rates bnr ON bnr.booking_id = b.id
GROUP BY b.id, b.booking_code, b.status, b.total_amount
HAVING b.total_amount <> COALESCE(SUM(bnr.quantity * bnr.nightly_price_snapshot), 0)
ORDER BY ABS(b.total_amount - COALESCE(SUM(bnr.quantity * bnr.nightly_price_snapshot), 0)) DESC, b.id DESC;

-- === Q19: Phòng vật lý đúng loại còn có thể gán trong khoảng ngày được chọn ===
SELECT h.code AS hotel_code,
       rt.code AS room_type_code,
       r.id AS room_id,
       r.room_number,
       r.floor,
       r.status
FROM rooms r
JOIN room_types rt ON rt.id = r.room_type_id
JOIN hotels h ON h.id = rt.hotel_id
WHERE h.code = 'HTL-HCM-01'
  AND r.status NOT IN ('MAINTENANCE', 'OUT_OF_SERVICE')
  AND NOT EXISTS (
      SELECT 1
        FROM booking_items bi
       WHERE bi.assigned_room_id = r.id
         AND bi.is_active_stay = TRUE
         AND bi.stay_period && daterange(CURRENT_DATE, CURRENT_DATE + 2, '[)')
  )
ORDER BY rt.code, r.room_number;
