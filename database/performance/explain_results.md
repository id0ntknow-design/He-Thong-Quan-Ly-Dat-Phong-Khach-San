# Kết quả đo hiệu năng EXPLAIN (ANALYZE, BUFFERS) — Phần của Ly

- Nhánh: `feat/db-ly-queries-performance`
- Trạng thái: Đã chạy kiểm chứng 6 plan hiện tại trên `hotel_ota_postgres` (`hotel_ota`, 0 rows — chưa nạp `seed_scale.sql`). Cột `Before` chờ log đối chiếu từ Long / KLinh / NLinh.

## 1. Bảng so sánh trước / sau 6 index

| STT | Index / Truy vấn | Scan Before | Time Before (ms) | Buffers Before | Scan After | Time After (ms) | Buffers After | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `idx_bookings_hotel_status_checkin` (Q14) | | | | Index Scan (`idx_bookings_hotel_status_dates`) | 0.054 | shared hit=5 (plan: 226) | Tên index thực tế trên DB là `idx_bookings_hotel_status_dates`; 0 rows |
| 2 | `idx_bookings_customer_created` | | | | Index Scan (`idx_bookings_customer_created`) | 0.025 | shared hit=2 (plan: 19) | 0 rows |
| 3 | `idx_payments_booking_type_status` (Q08) | | | | Seq Scan (`payments`) | 0.014 | n/a exec (plan: 46) | Không có index khớp filter / bảng rỗng; 0 rows |
| 4 | `idx_audit_entity_time` (Q20) | | | | Index Scan (`idx_audit_entity_time`) | 0.032 | shared hit=2 (plan: 50) | 0 rows |
| 5 | `idx_hotels_location_approved` (Q06) | | | | Index Scan (`idx_hotels_location_rating`) | 0.020 | shared hit=2 (plan: 72) | Tên index thực tế trên DB là `idx_hotels_location_rating`; 0 rows |
| 6 | `idx_inventory_avail_cover` | | | | Index Only Scan (`idx_inventory_avail_cover`) | 0.022 | shared hit=2 (plan: 77) | Heap Fetches: 0; 0 rows |

## 2. Checklist đối chiếu truy vấn `queries_ly.sql`
- [x] `Q06` (`v_public_hotel_listings`): chạy không lỗi, khớp view chuẩn
- [x] `Q07` (`v_hotel_daily_occupancy`): chạy không lỗi, khớp view chuẩn
- [x] `Q08` (`v_hotel_payment_summary`): chạy không lỗi, khớp view chuẩn
- [x] `Q14` (`bookings` + `hotels`): khớp enum `status`
- [x] `Q20` (`audit_logs` + `users`): xác nhận tên cột `users` (hiện dùng `full_name`)