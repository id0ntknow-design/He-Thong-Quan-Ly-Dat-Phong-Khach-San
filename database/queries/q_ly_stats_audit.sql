-- Truy vấn thống kê & kiểm toán (Ly): Q06, Q07, Q08, Q14, Q20

-- === Q06: Xếp hạng khách sạn theo doanh thu thuần trong từng tỉnh/thành phố (CTE + DENSE_RANK) ===
WITH RECURSIVE loc_province AS (
    -- ánh xạ mọi địa điểm lên tỉnh/thành phố cha của nó
    SELECT id AS location_id, id AS province_id, name AS province_name
      FROM locations WHERE level = 'PROVINCE'
    UNION ALL
    SELECT c.id, lp.province_id, lp.province_name
      FROM locations c
      JOIN loc_province lp ON c.parent_id = lp.location_id
),
hotel_net AS (
    SELECT h.id AS hotel_id, h.name AS hotel_name, lp.province_name,
           COALESCE(SUM(CASE WHEN p.payment_type = 'CHARGE' THEN p.amount ELSE -p.amount END), 0) AS net_revenue
      FROM hotels h
      JOIN loc_province lp ON lp.location_id = h.location_id
      LEFT JOIN bookings b ON b.hotel_id = h.id
      LEFT JOIN payments p ON p.booking_id = b.id AND p.status = 'SUCCESS'
     GROUP BY h.id, h.name, lp.province_name
)
SELECT province_name, hotel_name, net_revenue,
       DENSE_RANK() OVER (PARTITION BY province_name ORDER BY net_revenue DESC) AS rank_in_province
  FROM hotel_net
 ORDER BY province_name, rank_in_province, hotel_name;

-- === Q07: Khách có tổng chi tiêu lớn hơn mức chi tiêu trung bình của khách đặt cùng hạng sao (truy vấn con tương quan) ===
WITH cust_star AS (
    SELECT b.customer_id, h.star_rating,
           SUM(CASE WHEN p.payment_type = 'CHARGE' THEN p.amount ELSE -p.amount END) AS spend
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
      JOIN hotels h   ON h.id = b.hotel_id
     WHERE p.status = 'SUCCESS'
     GROUP BY b.customer_id, h.star_rating
)
SELECT u.id AS customer_id, u.full_name, cs.star_rating, cs.spend
  FROM cust_star cs
  JOIN users u ON u.id = cs.customer_id
 WHERE cs.spend > (SELECT AVG(x.spend)
                     FROM cust_star x
                    WHERE x.star_rating = cs.star_rating)   -- tương quan theo hạng sao
 ORDER BY cs.star_rating DESC, cs.spend DESC;

-- === Q08: Doanh thu gộp và doanh thu ròng sau hoàn tiền theo tháng và phương thức thanh toán (DATE_TRUNC, FILTER) ===
SELECT DATE_TRUNC('month', COALESCE(p.paid_at, p.created_at))::DATE AS thang,
       p.method,
       COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'CHARGE'), 0) AS doanh_thu_gop,
       COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'REFUND'), 0) AS tien_hoan,
       COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'CHARGE'), 0)
         - COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'REFUND'), 0) AS doanh_thu_rong
  FROM payments p
 WHERE p.status = 'SUCCESS'
 GROUP BY 1, p.method
 ORDER BY 1, p.method;

-- === Q14: So sánh công suất phòng của từng đối tác với công suất trung bình toàn sàn trong quý (CTE nhiều bước) ===
WITH quarter_range AS (
    SELECT DATE '2026-10-01' AS d_from, DATE '2027-01-01' AS d_to   -- Quý 4/2026, đổi theo nhu cầu
),
partner_occ AS (
    SELECT h.partner_id, pp.business_name,
           SUM(ri.booked_count) AS booked_rooms,
           SUM(ri.total_allotment) AS total_rooms
      FROM room_inventory ri
      JOIN room_types rt ON rt.id = ri.room_type_id
      JOIN hotels h ON h.id = rt.hotel_id
      JOIN partner_profiles pp ON pp.user_id = h.partner_id
      CROSS JOIN quarter_range q
     WHERE ri.stay_date >= q.d_from AND ri.stay_date < q.d_to
       AND ri.is_closed = FALSE
     GROUP BY h.partner_id, pp.business_name
),
platform_occ AS (
    SELECT ROUND(SUM(booked_rooms)::NUMERIC / NULLIF(SUM(total_rooms), 0) * 100, 2) AS platform_pct
      FROM partner_occ
)
SELECT po.business_name,
       ROUND(po.booked_rooms::NUMERIC / NULLIF(po.total_rooms, 0) * 100, 2) AS partner_pct,
       pl.platform_pct,
       ROUND(po.booked_rooms::NUMERIC / NULLIF(po.total_rooms, 0) * 100, 2) - pl.platform_pct AS chenh_lech,
       CASE WHEN po.booked_rooms::NUMERIC / NULLIF(po.total_rooms, 0) * 100 >= pl.platform_pct
            THEN 'Trên trung bình' ELSE 'Dưới trung bình' END AS danh_gia
  FROM partner_occ po CROSS JOIN platform_occ pl
 ORDER BY chenh_lech DESC;

-- === Q20: Truy vết thao tác nhạy cảm (hủy đơn, đổi trạng thái duyệt khách sạn, hoàn tiền) trong 30 ngày kèm người thực hiện ===
SELECT al.created_at,
       COALESCE(u.full_name, '(hệ thống / không rõ)') AS nguoi_thuc_hien,
       u.role,
       al.entity_type,
       al.entity_id,
       CASE
           WHEN al.entity_type = 'bookings' THEN 'Hủy đơn đặt phòng'
           WHEN al.entity_type = 'hotels'   THEN 'Đổi trạng thái duyệt khách sạn'
           WHEN al.entity_type = 'payments' THEN 'Hoàn tiền'
       END AS thao_tac,
       al.old_data ->> 'status'          AS trang_thai_cu,
       al.new_data ->> 'status'          AS trang_thai_moi,
       al.old_data ->> 'approval_status' AS duyet_cu,
       al.new_data ->> 'approval_status' AS duyet_moi,
       al.new_data ->> 'cancel_reason'   AS ly_do
  FROM audit_logs al
  LEFT JOIN users u ON u.id = al.actor_id
 WHERE al.created_at >= NOW() - INTERVAL '30 days'
   AND (
        (al.entity_type = 'bookings' AND al.action = 'UPDATE'
           AND al.new_data ->> 'status' = 'CANCELLED'
           AND al.old_data ->> 'status' IS DISTINCT FROM 'CANCELLED')
     OR (al.entity_type = 'hotels' AND al.action = 'UPDATE'
           AND al.old_data ->> 'approval_status' IS DISTINCT FROM al.new_data ->> 'approval_status')
     OR (al.entity_type = 'payments' AND al.action = 'INSERT'
           AND al.new_data ->> 'payment_type' = 'REFUND')
   )
 ORDER BY al.created_at DESC;
