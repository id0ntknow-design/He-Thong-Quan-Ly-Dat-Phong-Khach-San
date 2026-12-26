-- Truy vấn nhóm tìm kiếm & định vị giá (KLinh): Q01, Q04, Q07, Q11

-- === Q01: Loại phòng còn đủ số lượng chỗ cho toàn bộ khoảng lưu trú tại điểm đến ===
WITH RECURSIVE target_dates AS (
    SELECT CURRENT_DATE + 1 AS check_in,
           CURRENT_DATE + 3 AS check_out,
           2::INT           AS qty_needed,
           'VN-HN'::TEXT    AS province_code
),
recursive_locs AS (
    SELECT l.id
      FROM locations l, target_dates td
     WHERE l.code = td.province_code
    UNION ALL
    SELECT c.id
      FROM locations c
      JOIN recursive_locs p ON c.parent_id = p.id
)
SELECT h.code AS hotel_code,
       h.name AS hotel_name,
       rt.code AS room_type_code,
       rt.name AS room_type_name,
       MIN(ri.total_allotment - ri.booked_count - ri.held_count) AS min_available_rooms,
       SUM(ri.nightly_price * td.qty_needed) AS estimated_total_amount
FROM target_dates td
JOIN hotels h ON h.location_id IN (SELECT id FROM recursive_locs)
JOIN room_types rt ON rt.hotel_id = h.id
JOIN room_inventory ri ON ri.room_type_id = rt.id
WHERE h.approval_status = 'APPROVED'
  AND h.is_active = TRUE
  AND rt.is_active = TRUE
  AND ri.is_closed = FALSE
  AND ri.stay_date >= td.check_in
  AND ri.stay_date < td.check_out
  AND NOT EXISTS (
      SELECT 1
        FROM generate_series(td.check_in, td.check_out - 1, INTERVAL '1 day') AS d(stay_dt)
        LEFT JOIN room_inventory ri2
          ON ri2.room_type_id = rt.id
         AND ri2.stay_date = d.stay_dt::DATE
       WHERE ri2.room_type_id IS NULL
          OR ri2.is_closed = TRUE
          OR (ri2.total_allotment - ri2.booked_count - ri2.held_count) < td.qty_needed
  )
GROUP BY h.code, h.name, rt.code, rt.name
ORDER BY estimated_total_amount ASC;

-- === Q04: Tỉnh/thành phố được chọn có những địa điểm con và khách sạn nào (CTE đệ quy) ===
WITH RECURSIVE loc_tree AS (
    SELECT id, parent_id, code, name, level, name::TEXT AS path
      FROM locations
     WHERE code = 'VN-HN'
    UNION ALL
    SELECT c.id, c.parent_id, c.code, c.name, c.level, lt.path || ' > ' || c.name
      FROM locations c
      JOIN loc_tree lt ON c.parent_id = lt.id
)
SELECT h.code, h.name, h.star_rating, lt.level, lt.path AS location_hierarchy
FROM hotels h
JOIN loc_tree lt ON lt.id = h.location_id
WHERE h.approval_status = 'APPROVED'
ORDER BY h.star_rating DESC, h.code;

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

-- === Q11: Khách sạn sở hữu đầy đủ mọi tiện ích khách chọn (Phép chia quan hệ) ===
WITH required_amenities AS (
    SELECT id FROM amenities WHERE code IN ('FREE_WIFI', 'POOL', 'PARKING')
)
SELECT h.code, h.name, h.star_rating
FROM hotels h
WHERE h.approval_status = 'APPROVED'
  AND h.is_active = TRUE
  AND NOT EXISTS (
      SELECT 1
        FROM required_amenities ra
       WHERE NOT EXISTS (
           SELECT 1
             FROM hotel_amenities ha
            WHERE ha.hotel_id = h.id
              AND ha.amenity_id = ra.id
       )
  )
ORDER BY h.code;
