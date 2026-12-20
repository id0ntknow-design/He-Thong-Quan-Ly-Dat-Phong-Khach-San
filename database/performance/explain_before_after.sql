-- 1. idx_bookings_hotel_status_checkin (Q14)
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, hotel_id, status, check_in_date
FROM bookings
WHERE hotel_id = 1
  AND status = 'CONFIRMED'
  AND check_in_date >= CURRENT_DATE
ORDER BY check_in_date;

-- 2. idx_bookings_customer_created
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, hotel_id, status, created_at
FROM bookings
WHERE customer_id = 1
ORDER BY created_at DESC
LIMIT 20;

-- 3. idx_payments_booking_type_status (Q08)
EXPLAIN (ANALYZE, BUFFERS)
SELECT booking_id, payment_type, status, amount
FROM payments
WHERE booking_id = 1
  AND payment_type = 'CHARGE'
  AND status = 'SUCCESS';

-- 4. idx_audit_entity_time (Q20)
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, actor_id, action, entity_type, entity_id, created_at
FROM audit_logs
WHERE entity_type = 'bookings'
  AND entity_id = '1'
ORDER BY created_at DESC
LIMIT 20;

-- 5. idx_hotels_location_approved (Q06)
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, code, name, location_id
FROM hotels
WHERE location_id = 1
  AND approval_status = 'APPROVED'
  AND is_active = TRUE;

-- 6. idx_inventory_avail_cover
EXPLAIN (ANALYZE, BUFFERS)
SELECT room_type_id, stay_date, total_allotment, booked_count, held_count, nightly_price
FROM room_inventory
WHERE room_type_id = 1
  AND stay_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '14 days'
  AND is_closed = FALSE;
