-- =============================================================================
-- Đo EXPLAIN (ANALYZE, BUFFERS) trước/sau 6 index của Ly (T17)
-- Yêu cầu: đã chạy database/seeds/seed_scale.sql (>= 100.000 bookings và room_inventory)
-- Chạy:  psql -h localhost -p 5433 -U db_migrator -d hotel_ota -f database/performance/explain_ly.sql
-- Script tự: sinh 100.000 dòng audit_logs để đo, xóa 6 index, đo "TRƯỚC", tạo lại 6 index, đo "SAU".
-- =============================================================================
\set ON_ERROR_STOP on
\pset pager off

-- 0. Bổ sung dữ liệu đo cho audit_logs (chỉ chạy khi bảng còn < 100.000 dòng, nên chạy lại không bị nhân đôi)
INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, old_data, new_data, created_at)
SELECT NULL, 'UPDATE', 'bookings', (1 + g % 5000)::TEXT,
       jsonb_build_object('status', 'HOLD'), jsonb_build_object('status', 'CONFIRMED'),
       NOW() - (g % 365) * INTERVAL '1 day'
  FROM generate_series(1, 100000) g
 WHERE (SELECT COUNT(*) FROM audit_logs) < 100000;

-- 1. Xóa 6 index để đo trạng thái TRƯỚC
DROP INDEX IF EXISTS idx_bookings_hotel_status_dates;
DROP INDEX IF EXISTS idx_bookings_active_holds;
DROP INDEX IF EXISTS idx_inventory_avail_cover;
DROP INDEX IF EXISTS idx_bookings_customer_created;
DROP INDEX IF EXISTS idx_audit_entity_time;
DROP INDEX IF EXISTS idx_hotels_location_rating;
ANALYZE;

\echo ''
\echo '################  TRƯỚC KHI CÓ INDEX  ################'

\echo '=== QA: Thống kê đơn COMPLETED của một khách sạn trong khoảng ngày (idx_bookings_hotel_status_dates) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT status, COUNT(*), SUM(total_amount)
  FROM bookings
 WHERE hotel_id = (SELECT id FROM hotels WHERE code = 'HTL-SC-0010')
   AND status = 'COMPLETED'
   AND check_in_date >= CURRENT_DATE - 120 AND check_in_date < CURRENT_DATE
 GROUP BY status;

\echo '=== QB: Quét đơn HOLD hết hạn để giải phóng (idx_bookings_active_holds) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM bookings
 WHERE status = 'HOLD' AND hold_expires_at < NOW() + INTERVAL '1 hour';

\echo '=== QC: Tìm phòng còn trống của một khách sạn theo khoảng ngày (idx_inventory_avail_cover) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT rt.id, rt.name,
       MIN(ri.total_allotment - ri.booked_count - ri.held_count) AS phong_trong_it_nhat
  FROM room_types rt
  JOIN room_inventory ri ON ri.room_type_id = rt.id
 WHERE rt.hotel_id = (SELECT id FROM hotels WHERE code = 'HTL-SC-0010')
   AND ri.stay_date >= CURRENT_DATE AND ri.stay_date < CURRENT_DATE + 3
   AND ri.is_closed = FALSE
 GROUP BY rt.id, rt.name;

\echo '=== QD: 20 đơn gần nhất của một khách hàng (idx_bookings_customer_created) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, booking_code, status, total_amount, created_at
  FROM bookings
 WHERE customer_id = (SELECT id FROM users WHERE email = 'khachhang.100@bench.hotelota.vn')
 ORDER BY created_at DESC
 LIMIT 20;

\echo '=== QE: Lịch sử audit của một đơn (idx_audit_entity_time) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, action, created_at
  FROM audit_logs
 WHERE entity_type = 'bookings' AND entity_id = '1234'
 ORDER BY created_at DESC;

\echo '=== QF: Khách sạn đã duyệt theo địa điểm, lọc hạng sao (idx_hotels_location_rating) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, name, star_rating
  FROM hotels
 WHERE location_id = (SELECT MIN(id) FROM locations WHERE level IN ('DISTRICT', 'AREA'))
   AND star_rating >= 3
   AND approval_status = 'APPROVED' AND is_active = TRUE;

-- 2. Tạo lại 6 index (đúng định nghĩa trong migration)
CREATE INDEX idx_bookings_hotel_status_dates
    ON bookings (hotel_id, status, check_in_date, check_out_date);
CREATE INDEX idx_bookings_active_holds
    ON bookings (hold_expires_at) WHERE status = 'HOLD';
CREATE INDEX idx_inventory_avail_cover
    ON room_inventory (room_type_id, stay_date)
    INCLUDE (total_allotment, booked_count, held_count, nightly_price)
    WHERE is_closed = FALSE;
CREATE INDEX idx_bookings_customer_created
    ON bookings (customer_id, created_at DESC);
CREATE INDEX idx_audit_entity_time
    ON audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX idx_hotels_location_rating
    ON hotels (location_id, star_rating)
    WHERE approval_status = 'APPROVED' AND is_active = TRUE;
ANALYZE;

\echo ''
\echo '################  SAU KHI CÓ INDEX  ################'

\echo '=== QA (SAU) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT status, COUNT(*), SUM(total_amount)
  FROM bookings
 WHERE hotel_id = (SELECT id FROM hotels WHERE code = 'HTL-SC-0010')
   AND status = 'COMPLETED'
   AND check_in_date >= CURRENT_DATE - 120 AND check_in_date < CURRENT_DATE
 GROUP BY status;

\echo '=== QB (SAU) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM bookings
 WHERE status = 'HOLD' AND hold_expires_at < NOW() + INTERVAL '1 hour';

\echo '=== QC (SAU) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT rt.id, rt.name,
       MIN(ri.total_allotment - ri.booked_count - ri.held_count) AS phong_trong_it_nhat
  FROM room_types rt
  JOIN room_inventory ri ON ri.room_type_id = rt.id
 WHERE rt.hotel_id = (SELECT id FROM hotels WHERE code = 'HTL-SC-0010')
   AND ri.stay_date >= CURRENT_DATE AND ri.stay_date < CURRENT_DATE + 3
   AND ri.is_closed = FALSE
 GROUP BY rt.id, rt.name;

\echo '=== QD (SAU) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, booking_code, status, total_amount, created_at
  FROM bookings
 WHERE customer_id = (SELECT id FROM users WHERE email = 'khachhang.100@bench.hotelota.vn')
 ORDER BY created_at DESC
 LIMIT 20;

\echo '=== QE (SAU) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, action, created_at
  FROM audit_logs
 WHERE entity_type = 'bookings' AND entity_id = '1234'
 ORDER BY created_at DESC;

\echo '=== QF (SAU) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, name, star_rating
  FROM hotels
 WHERE location_id = (SELECT MIN(id) FROM locations WHERE level IN ('DISTRICT', 'AREA'))
   AND star_rating >= 3
   AND approval_status = 'APPROVED' AND is_active = TRUE;
