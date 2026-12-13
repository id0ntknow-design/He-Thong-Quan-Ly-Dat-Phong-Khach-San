# Hệ thống Quản lý Đặt phòng Khách sạn (DT07)

PostgreSQL 18, Redis 7 và Prisma Migrate. Đề cương chi tiết: [Đề cương 3 tác nhân](De_cuong_do_an_CSDL_Dat_phong_khach_san_3_tac_nhan.md)

## Khởi tạo database

```sh
docker compose up --build -d
docker compose logs migrate
```

Service `migrate` chạy `prisma migrate deploy` sau khi PostgreSQL sẵn sàng, thiết lập mật khẩu các vai trò CSDL từ biến môi trường và nạp dữ liệu mẫu vào database trống khi `SEED_DEMO=true` (đặt `SEED_DEMO=false` nếu cần database trống). Toàn bộ bảng, chỉ mục, view, hàm, thủ tục, trigger và phân quyền được quản lý có phiên bản trong `app/server/prisma/migrations`.

## Cấu trúc thư mục CSDL

- `app/server/prisma/migrations/`: Các bản migration SQL có phiên bản (DDL, constraints, indexes, functions, procedures, triggers, views, roles).
- `app/server/prisma/seed_demo.sql`: Dữ liệu mẫu tiếng Việt cho môi trường phát triển và kiểm thử.
- `database/queries/`: Bộ 20 truy vấn nghiệp vụ (`Q01`–`Q20`).
- `database/seeds/`: Script sinh dữ liệu quy mô lớn (10k/100k dòng) phục vụ đo hiệu năng.
- `database/performance/`: Kịch bản và kết quả đo `EXPLAIN (ANALYZE, BUFFERS)` trước/sau chỉ mục.
- `database/scripts/`: Kịch bản sao lưu (`backup.sh`) và phục hồi đối chứng (`restore.sh`).
- `database/tests/`: Kiểm thử đồng thời 2 phiên SQL và bộ kiểm thử tự động `T01`–`T18` (`app/server/tests/db/`).
- `docs/`: Tài liệu ERD, chứng minh 3NF và từ điển dữ liệu 100% cột.

## Kiểm thử và sao lưu

- Chạy kiểm thử tự động PostgreSQL (Testcontainers): `npm test -- tests/db/t01_to_t18.test.ts` từ thư mục `app/server` (yêu cầu Docker đang chạy).
- Sao lưu & phục hồi đối chứng: chạy `bash database/scripts/backup.sh` và `bash database/scripts/restore.sh`.
