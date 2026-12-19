# Chuẩn hóa 3NF & Phi chuẩn hóa có kiểm soát

### 2.1 Chuẩn hóa 3NF / BCNF
1. **`room_inventory(room_type_id, stay_date, total_allotment, booked_count, held_count, nightly_price, is_closed, updated_at)`**
   - Khóa ứng viên duy nhất: `(room_type_id, stay_date)`.
   - Mọi thuộc tính không khóa đều phụ thuộc đầy đủ vào toàn bộ khóa ghép (1NF/2NF) và độc lập lẫn nhau (3NF/BCNF). Thuộc tính tĩnh của loại phòng nằm riêng ở `room_types`.
2. **`amenities(id, code, name, category, created_at)`**
   - Khóa ứng viên gồm `id` và `code`. Từng khóa xác định toàn bộ thuộc tính còn lại.
   - Nhiều tiện nghi có thể cùng tên hoặc cùng nhóm. Các thuộc tính này không xác định lẫn nhau theo quy tắc nghiệp vụ. Các phụ thuộc hàm không tầm thường có vế trái là siêu khóa, nên bảng đạt BCNF.
3. **`hotel_amenities(hotel_id, amenity_id)`**
   - Hai cột tạo thành khóa ứng viên duy nhất. Một khách sạn có nhiều tiện nghi và mỗi tiện nghi có thể thuộc nhiều khách sạn.
   - Bảng chỉ gồm các thuộc tính khóa và đạt BCNF.

### 2.2 Snapshot & cột đồng bộ có kiểm soát
- `bookings.policy_id → hotel_id` vì mỗi chính sách thuộc một khách sạn. Việc lưu `hotel_id` trên đơn hỗ trợ khóa ngoại ghép bảo đảm chính sách đúng khách sạn.
- `booking_night_rates.(booking_id, room_type_id) → quantity` vì số phòng theo hạng cố định trong cả kỳ lưu trú. Việc lặp số lượng theo đêm giúp thủ tục cập nhật quỹ theo đúng khóa `(room_type_id, stay_date)` và đối chiếu tổng tiền từ dữ liệu đã chốt.
- `bookings.free_cancel_hours_snapshot`, `bookings.penalty_percent_snapshot`, `bookings.total_amount`, `booking_night_rates.nightly_price_snapshot`: bất biến tại thời điểm giữ chỗ theo **BR07**, tránh bị ảnh hưởng khi đối tác sửa giá hoặc sửa chính sách hủy về sau.
- `booking_items.hotel_id`: lặp có chủ đích để ép composite FK `(booking_id, hotel_id)` & `(room_type_id, hotel_id)` (BR05).
- `booking_items.stay_period` & `booking_items.is_active_stay`: cần thiết để PostgreSQL thực thi `EXCLUDE USING GiST (assigned_room_id WITH =, stay_period WITH &&) WHERE (assigned_room_id IS NOT NULL AND is_active_stay = TRUE)` ngay trên một bảng.
