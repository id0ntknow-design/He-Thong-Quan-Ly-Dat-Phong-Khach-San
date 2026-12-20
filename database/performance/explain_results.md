# Kết quả đo hiệu năng EXPLAIN (ANALYZE, BUFFERS) — Phần của Ly

- Nhánh: `feat/db-ly-queries-performance`
- Trạng thái: Chờ số liệu thực tế từ Long (schema/migration), KLinh (seed 10k/100k & cột `users`), NLinh (chạy đối chiếu nếu cần).

## 1. Bảng so sánh trước / sau 6 index

| STT | Index / Truy vấn | Scan Before | Time Before (ms) | Buffers Before | Scan After | Time After (ms) | Buffers After | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `idx_bookings_hotel_status_checkin` (Q14) | | | | | | | |
| 2 | `idx_bookings_customer_created` | | | | | | | |
| 3 | `idx_payments_booking_type_status` (Q08) | | | | | | | |
| 4 | `idx_audit_entity_time` (Q20) | | | | | | | |
| 5 | `idx_hotels_location_approved` (Q06) | | | | | | | |
| 6 | `idx_inventory_avail_cover` | | | | | | | |

## 2. Checklist đối chiếu truy vấn `queries_ly.sql`
- [ ] `Q06` (`v_public_hotel_listings`): chạy không lỗi, khớp view chuẩn
- [ ] `Q07` (`v_hotel_daily_occupancy`): chạy không lỗi, khớp view chuẩn
- [ ] `Q08` (`v_hotel_payment_summary`): chạy không lỗi, khớp view chuẩn
- [ ] `Q14` (`bookings` + `hotels`): khớp enum `status`
- [ ] `Q20` (`audit_logs` + `users`): xác nhận tên cột `users` (hiện dùng `full_name`)
