# Káº¿t quáº£ Ä‘o hiá»‡u nÄƒng EXPLAIN (ANALYZE, BUFFERS) â€” Pháº§n cá»§a Ly

- NhÃ¡nh: `feat/db-ly-queries-performance`
- Tráº¡ng thÃ¡i: ÄÃ£ cháº¡y kiá»ƒm chá»©ng 6 plan hiá»‡n táº¡i trÃªn `hotel_ota_postgres` (`hotel_ota`, 0 rows â€” chÆ°a náº¡p `seed_scale.sql`). Cá»™t `Before` chá» log Ä‘á»‘i chiáº¿u tá»« Long / KLinh / NLinh.

## 1. Báº£ng so sÃ¡nh trÆ°á»›c / sau 6 index

| STT | Index / Truy váº¥n | Scan Before | Time Before (ms) | Buffers Before | Scan After | Time After (ms) | Buffers After | Ghi chÃº |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `idx_bookings_hotel_status_dates` (Q14) | | | | Index Scan (`idx_bookings_hotel_status_dates`) | 0.054 | shared hit=5 (plan: 226) | TÃªn index thá»±c táº¿ trÃªn DB lÃ  `idx_bookings_hotel_status_dates`; 0 rows |
| 2 | `idx_bookings_customer_created` | | | | Index Scan (`idx_bookings_customer_created`) | 0.025 | shared hit=2 (plan: 19) | 0 rows |
| 3 | `idx_payments_booking_type_status` (Q08) | | | | Seq Scan (`payments`) | 0.014 | n/a exec (plan: 46) | KhÃ´ng cÃ³ index khá»›p filter / báº£ng rá»—ng; 0 rows |
| 4 | `idx_audit_entity_time` (Q20) | | | | Index Scan (`idx_audit_entity_time`) | 0.032 | shared hit=2 (plan: 50) | 0 rows |
| 5 | `idx_hotels_location_rating` (Q06) | | | | Index Scan (`idx_hotels_location_rating`) | 0.020 | shared hit=2 (plan: 72) | TÃªn index thá»±c táº¿ trÃªn DB lÃ  `idx_hotels_location_rating`; 0 rows |
| 6 | `idx_inventory_avail_cover` | | | | Index Only Scan (`idx_inventory_avail_cover`) | 0.022 | shared hit=2 (plan: 77) | Heap Fetches: 0; 0 rows |

## 2. Checklist Ä‘á»‘i chiáº¿u truy váº¥n `queries_ly.sql`
- [x] `Q06` (`v_public_hotel_listings`): cháº¡y khÃ´ng lá»—i, khá»›p view chuáº©n
- [x] `Q07` (`v_hotel_daily_occupancy`): cháº¡y khÃ´ng lá»—i, khá»›p view chuáº©n
- [x] `Q08` (`v_hotel_payment_summary`): cháº¡y khÃ´ng lá»—i, khá»›p view chuáº©n
- [x] `Q14` (`bookings` + `hotels`): khá»›p enum `status`
- [x] `Q20` (`audit_logs` + `users`): xÃ¡c nháº­n tÃªn cá»™t `users` (hiá»‡n dÃ¹ng `full_name`)