# Thiết kế Cơ sở dữ liệu PostgreSQL — Hệ thống Đặt phòng Khách sạn (3 Tác nhân · 16 Bảng)

- **Ngày thiết kế:** 2026-12-03
- **Đề cương đối chiếu:** [Đề cương 3 tác nhân](../../../De_cuong_do_an_CSDL_Dat_phong_khach_san_3_tac_nhan.md)
- **Phạm vi:** 3 tác nhân (`ADMIN`, `PARTNER`, `CUSTOMER`), **16 bảng vật lý**, hỗ trợ đặt nhiều phòng & nhiều loại phòng cùng khách sạn theo 03 quy tắc khóa (All-or-nothing, Check-in/Check-out đồng thời, Hủy toàn bộ đơn), chống đặt trùng 2 lớp (`FOR UPDATE` trên `room_inventory` + `EXCLUDE USING GiST` với `btree_gist` trên `booking_items`).

---

## 1. Sơ đồ Thực thể – Liên kết (ERD — 16 Thực thể)

```mermaid
erDiagram
    users ||--o| partner_profiles : "1-1 hồ sơ đối tác"
    users ||--o{ partner_profiles : "duyệt (verified_by)"
    users ||--o{ bookings : "đặt phòng (customer_id)"
    users ||--o{ reviews : "viết đánh giá"
    users ||--o{ audit_logs : "thực hiện"

    locations ||--o{ locations : "phân cấp (parent_id)"
    locations ||--o{ hotels : "nằm tại"

    partner_profiles ||--o{ hotels : "sở hữu"

    hotels ||--o{ hotel_amenities : "có"
    amenities ||--o{ hotel_amenities : "gắn cho"
    hotels ||--o{ cancellation_policies : "chính sách hủy"
    hotels ||--o{ room_types : "có hạng phòng"
    hotels ||--o{ bookings : "nhận đơn"
    hotels ||--o{ reviews : "được đánh giá"

    room_types ||--o{ rooms : "gồm phòng vật lý"
    room_types ||--o{ room_inventory : "quỹ & giá theo đêm"
    room_types ||--o{ booking_items : "được đặt"
    room_types ||--o{ booking_night_rates : "chốt giá đêm"

    rooms ||--o{ booking_items : "gán check-in (EXCLUDE GiST)"
    cancellation_policies ||--o{ bookings : "áp dụng"

    bookings ||--|{ booking_items : "thực thể yếu (line_no)"
    bookings ||--|{ booking_night_rates : "thực thể yếu (stay_date)"
    bookings ||--o{ payments : "thu / hoàn tiền"
    bookings ||--o| reviews : "1-1 đánh giá"
```
