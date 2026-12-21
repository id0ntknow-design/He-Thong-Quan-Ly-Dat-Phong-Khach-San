-- Truy vấn đọc cơ bản (PLinh): Q02, Q05, Q09

-- === Q02: Mỗi khách sạn có bao nhiêu đánh giá (kể cả khách sạn chưa được đánh giá) ===
SELECT h.code,
       h.name,
       h.star_rating,
       COUNT(r.id) AS review_count,
       COALESCE(ROUND(AVG(r.rating), 2), 0.00) AS avg_rating
FROM hotels h
LEFT OUTER JOIN reviews r ON r.hotel_id = h.id
WHERE h.approval_status = 'APPROVED'
  AND h.is_active = TRUE
GROUP BY h.id, h.code, h.name, h.star_rating
ORDER BY review_count DESC, h.code ASC;
-- === Q05: Khách sạn có nhiều đánh giá và điểm trung bình >= 4.5 (GROUP BY + HAVING) ===
SELECT h.code,
       h.name,
       COUNT(r.id) AS review_count,
       ROUND(AVG(r.rating), 2) AS avg_score
FROM hotels h
JOIN reviews r ON r.hotel_id = h.id
GROUP BY h.id, h.code, h.name
HAVING COUNT(r.id) >= 10
   AND AVG(r.rating) >= 4.5
ORDER BY avg_score DESC;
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
