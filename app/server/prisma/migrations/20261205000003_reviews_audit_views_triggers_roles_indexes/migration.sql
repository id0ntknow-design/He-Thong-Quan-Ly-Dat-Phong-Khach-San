BEGIN;

-- 15. reviews: Đánh giá sau lưu trú (1-1 với bookings)
CREATE TABLE reviews (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id  BIGINT      NOT NULL UNIQUE
        REFERENCES bookings(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    customer_id BIGINT      NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    hotel_id    BIGINT      NOT NULL
        REFERENCES hotels(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    rating      SMALLINT    NOT NULL
        CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
    comment     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- NHÓM 5: KIỂM TOÁN (1 bảng)
-- -----------------------------------------------------------------------------

-- 16. audit_logs: Nhật ký kiểm toán thay đổi trạng thái đơn & duyệt khách sạn
CREATE TABLE audit_logs (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id    BIGINT
        REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
    action      VARCHAR(50) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id   VARCHAR(64) NOT NULL,
    old_data    JSONB,
    new_data    JSONB,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- =============================================================================
-- 02_indexes.sql
-- Hệ thống chỉ mục tối ưu tìm phòng trống, check-in, hết hạn giữ chỗ & kiểm toán
-- =============================================================================

-- 1. Partial index: Giảm tập ứng viên khách sạn đã duyệt theo khu vực
CREATE INDEX idx_hotels_location_approved
    ON hotels (location_id)
    WHERE approval_status = 'APPROVED' AND is_active = TRUE;

-- 2. Covering + Partial index: Index-only scan đọc quỹ phòng ngày mở bán
CREATE INDEX idx_inventory_avail_cover
    ON room_inventory (room_type_id, stay_date)
    INCLUDE (total_allotment, booked_count, held_count, nightly_price)
    WHERE is_closed = FALSE;

-- 3. Composite index: Lịch sử đơn của khách hàng theo thời gian mới nhất
CREATE INDEX idx_bookings_customer_created
    ON bookings (customer_id, created_at DESC);

-- 4. Composite index: Tra cứu đơn cần check-in theo khách sạn, trạng thái và ngày nhận phòng
CREATE INDEX idx_bookings_hotel_status_checkin
    ON bookings (hotel_id, status, check_in_date);

-- 5. Partial index: Tìm nhanh các đơn giữ chỗ hết hạn giải phóng quỹ
CREATE INDEX idx_bookings_active_holds
    ON bookings (hold_expires_at)
    WHERE status IN ('HOLD', 'PENDING_PAYMENT');

-- 6. Partial index: Hỗ trợ kiểm tra phòng vật lý trống (Q19) & lịch gán phòng
CREATE INDEX idx_booking_items_assigned_room
    ON booking_items (assigned_room_id)
    WHERE assigned_room_id IS NOT NULL;

-- 7. B-tree index: Hỗ trợ CTE đệ quy trên cây địa điểm
CREATE INDEX idx_locations_parent
    ON locations (parent_id);

-- 8. Composite + GIN index: Truy vết nhật ký kiểm toán
CREATE INDEX idx_audit_entity_time
    ON audit_logs (entity_type, entity_id, created_at DESC);

CREATE INDEX idx_audit_new_data_gin
    ON audit_logs USING GIN (new_data);

-- 9. Composite index: Tổng hợp giao dịch thanh toán theo đơn
CREATE INDEX idx_payments_booking_type_status
    ON payments (booking_id, payment_type, status);


-- =============================================================================
-- 05_triggers.sql
-- Triggers nghiệp vụ, kiểm toán, bảo vệ bất biến tài chính & gán phòng
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tự động cập nhật cột updated_at
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
CREATE TRIGGER trg_partner_profiles_updated_at
    BEFORE UPDATE ON partner_profiles FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
CREATE TRIGGER trg_hotels_updated_at
    BEFORE UPDATE ON hotels FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
CREATE TRIGGER trg_room_types_updated_at
    BEFORE UPDATE ON room_types FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
CREATE TRIGGER trg_rooms_updated_at
    BEFORE UPDATE ON rooms FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
CREATE TRIGGER trg_room_inventory_updated_at
    BEFORE UPDATE ON room_inventory FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
CREATE TRIGGER trg_bookings_updated_at
    BEFORE UPDATE ON bookings FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
CREATE TRIGGER trg_reviews_updated_at
    BEFORE UPDATE ON reviews FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();

-- -----------------------------------------------------------------------------
-- 2. trg_validate_review_before (BR12): Chỉ đánh giá đơn COMPLETED của đúng khách & khách sạn
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_validate_review_before()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_booking RECORD;
BEGIN
    SELECT id, customer_id, hotel_id, status
      INTO v_booking
      FROM bookings
     WHERE id = NEW.booking_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'REVIEW_BOOKING_NOT_FOUND' USING ERRCODE = 'P0001';
    END IF;

    IF v_booking.status <> 'COMPLETED' THEN
        RAISE EXCEPTION 'REVIEW_REQUIRES_COMPLETED_BOOKING'
            USING ERRCODE = 'P0001',
                  DETAIL = format('Chỉ được đánh giá đơn đã COMPLETED (hiện tại: %s).', v_booking.status);
    END IF;

    IF NEW.customer_id <> v_booking.customer_id THEN
        RAISE EXCEPTION 'REVIEW_CUSTOMER_MISMATCH' USING ERRCODE = 'P0001';
    END IF;

    IF NEW.hotel_id <> v_booking.hotel_id THEN
        RAISE EXCEPTION 'REVIEW_HOTEL_MISMATCH' USING ERRCODE = 'P0001';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_review_before
    BEFORE INSERT OR UPDATE ON reviews
    FOR EACH ROW EXECUTE FUNCTION fn_validate_review_before();

-- -----------------------------------------------------------------------------
-- 3. trg_audit_log_changes (BR13): Ghi JSONB old_data / new_data vào audit_logs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_audit_log_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_actor_id  BIGINT;
    v_entity_id VARCHAR(64);
    v_old_json  JSONB;
    v_new_json  JSONB;
    v_action    VARCHAR(50);
BEGIN
    v_actor_id := NULLIF(current_setting('app.current_actor_id', TRUE), '')::BIGINT;

    IF TG_OP = 'INSERT' THEN
        v_entity_id := NEW.id::TEXT;
        v_old_json  := NULL;
        v_new_json  := to_jsonb(NEW);
        v_action    := 'INSERT';
    ELSIF TG_OP = 'UPDATE' THEN
        v_entity_id := NEW.id::TEXT;
        v_old_json  := to_jsonb(OLD);
        v_new_json  := to_jsonb(NEW);
        IF (v_new_json - 'updated_at') = (v_old_json - 'updated_at') THEN
            RETURN NEW;
        END IF;
        v_action := 'UPDATE';
    ELSE
        v_entity_id := OLD.id::TEXT;
        v_old_json  := to_jsonb(OLD);
        v_new_json  := NULL;
        v_action    := 'DELETE';
    END IF;

    INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, old_data, new_data)
    VALUES (v_actor_id, v_action, TG_TABLE_NAME, v_entity_id, v_old_json, v_new_json);

    RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_audit_log_bookings
    AFTER INSERT OR UPDATE OR DELETE ON bookings
    FOR EACH ROW EXECUTE FUNCTION fn_audit_log_changes();

CREATE TRIGGER trg_audit_log_hotels
    AFTER INSERT OR UPDATE OR DELETE ON hotels
    FOR EACH ROW EXECUTE FUNCTION fn_audit_log_changes();

-- -----------------------------------------------------------------------------
-- 4. trg_enforce_financial_immutability (BR13): Chống xóa & sửa chứng từ payments/audit_logs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_enforce_financial_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'IMMUTABLE_RECORD_DELETE_FORBIDDEN'
            USING ERRCODE = 'P0003',
                  DETAIL = format('Không được phép xóa vật lý bản ghi trên bảng %s.', TG_TABLE_NAME);
    END IF;

    IF TG_TABLE_NAME = 'audit_logs' THEN
        RAISE EXCEPTION 'IMMUTABLE_RECORD_UPDATE_FORBIDDEN'
            USING ERRCODE = 'P0003',
                  DETAIL = 'Không được phép sửa trực tiếp bản ghi trên audit_logs.';
    ELSIF TG_TABLE_NAME = 'payments' THEN
        IF OLD.status IN ('SUCCESS', 'FAILED') THEN
            RAISE EXCEPTION 'IMMUTABLE_FINALIZED_PAYMENT'
                USING ERRCODE = 'P0003',
                      DETAIL = format('Chứng từ thanh toán ở trạng thái %s không được phép chỉnh sửa.', OLD.status);
        END IF;
        IF NEW.booking_id IS DISTINCT FROM OLD.booking_id
           OR NEW.payment_type IS DISTINCT FROM OLD.payment_type
           OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
           OR NEW.amount IS DISTINCT FROM OLD.amount THEN
            RAISE EXCEPTION 'IMMUTABLE_PENDING_PAYMENT_CORE_FIELDS'
                USING ERRCODE = 'P0003',
                      DETAIL = 'Không được sửa booking_id, payment_type, idempotency_key hoặc amount trên thanh toán PENDING.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_immutable_payments
    BEFORE UPDATE OR DELETE ON payments
    FOR EACH ROW EXECUTE FUNCTION fn_enforce_financial_immutability();

CREATE TRIGGER trg_immutable_audit_logs
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION fn_enforce_financial_immutability();

-- -----------------------------------------------------------------------------
-- 5. trg_validate_room_assignment (BR11): Phòng gán không bảo trì/ngừng hoạt động
--    (Kiểm tra chồng ngày ủy thác cho EXCLUDE USING GiST trên booking_items)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_validate_room_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_room_status    VARCHAR(20);
    v_booking_status VARCHAR(20);
BEGIN
    IF NEW.assigned_room_id IS NOT NULL
       AND (TG_OP = 'INSERT' OR OLD.assigned_room_id IS DISTINCT FROM NEW.assigned_room_id) THEN
        SELECT r.status
          INTO v_room_status
          FROM rooms r
         WHERE r.id = NEW.assigned_room_id
         FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'ASSIGNED_ROOM_NOT_FOUND' USING ERRCODE = 'P0001';
        END IF;

        IF v_room_status IN ('MAINTENANCE', 'OUT_OF_SERVICE') THEN
            RAISE EXCEPTION 'ASSIGNED_ROOM_OUT_OF_SERVICE'
                USING ERRCODE = 'P0002',
                      DETAIL = format('Phòng vật lý id=%s đang ở trạng thái %s.', NEW.assigned_room_id, v_room_status);
        END IF;

        SELECT b.status
          INTO v_booking_status
          FROM bookings b
         WHERE b.id = NEW.booking_id;

        IF v_booking_status IN ('CONFIRMED', 'CHECKED_IN') AND v_room_status <> 'AVAILABLE' THEN
            RAISE EXCEPTION 'ASSIGNED_ROOM_NOT_AVAILABLE'
                USING ERRCODE = 'P0002',
                      DETAIL = format('Phòng vật lý id=%s đang ở trạng thái %s, không thể nhận khách.', NEW.assigned_room_id, v_room_status);
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_room_assignment
    BEFORE INSERT OR UPDATE ON booking_items
    FOR EACH ROW EXECUTE FUNCTION fn_validate_room_assignment();

-- =============================================================================
-- 06_views.sql
-- 03 View nghiệp vụ & phân quyền (v_public_hotel_listings ẩn thông tin đối tác)
-- =============================================================================

-- 1. v_public_hotel_listings (View phân quyền cho khách hàng & reporting_ro)
--    Chỉ công bố khách sạn APPROVED & is_active = TRUE; ẩn partner_id, tax_code, contact_phone
CREATE OR REPLACE VIEW v_public_hotel_listings AS
SELECT
    h.id        AS hotel_id,
    h.code      AS hotel_code,
    h.name      AS hotel_name,
    h.address,
    h.description,
    h.star_rating,
    COALESCE((
        SELECT ROUND(AVG(r.rating)::NUMERIC, 2)::NUMERIC(3, 2)
          FROM reviews r
         WHERE r.hotel_id = h.id
    ), 0.00::NUMERIC(3, 2)) AS avg_rating,
    COALESCE((
        SELECT COUNT(*)::INT
          FROM reviews r
         WHERE r.hotel_id = h.id
    ), 0) AS review_count,
    l.id        AS location_id,
    l.code      AS location_code,
    l.name      AS location_name,
    l.level     AS location_level,
    l.parent_id AS parent_location_id,
    (
        SELECT MIN(rt.base_price)
          FROM room_types rt
         WHERE rt.hotel_id = h.id
           AND rt.is_active = TRUE
    ) AS min_base_price,
    COALESCE((
        SELECT ARRAY_AGG(a.name ORDER BY a.name)
          FROM hotel_amenities ha
          JOIN amenities a ON a.id = ha.amenity_id
         WHERE ha.hotel_id = h.id
    ), ARRAY[]::VARCHAR[]) AS amenity_names
FROM hotels h
JOIN locations l ON l.id = h.location_id
WHERE h.approval_status = 'APPROVED'
  AND h.is_active = TRUE;

-- 2. v_hotel_daily_performance: Hiệu quả khai thác phòng theo ngày (Occupancy, ADR, RevPAR)
CREATE OR REPLACE VIEW v_hotel_daily_performance AS
SELECT
    h.id   AS hotel_id,
    h.code AS hotel_code,
    h.name AS hotel_name,
    ri.stay_date,
    SUM(ri.total_allotment)::INT AS total_allotment,
    SUM(ri.booked_count)::INT    AS booked_count,
    SUM(ri.held_count)::INT      AS held_count,
    SUM(ri.total_allotment - ri.booked_count - ri.held_count)::INT AS available_rooms,
    ROUND(
        SUM(ri.booked_count)::NUMERIC * 100.0 / NULLIF(SUM(ri.total_allotment), 0),
        2
    ) AS occupancy_rate_pct,
    COALESCE(
        ROUND(SUM(ri.booked_count * ri.nightly_price)::NUMERIC / NULLIF(SUM(ri.booked_count), 0), 0),
        0
    )::NUMERIC(18, 0) AS avg_nightly_price,
    COALESCE(SUM(ri.booked_count * ri.nightly_price), 0)::NUMERIC(18, 0) AS estimated_daily_revenue,
    COALESCE(
        ROUND(SUM(ri.booked_count * ri.nightly_price)::NUMERIC / NULLIF(SUM(ri.total_allotment), 0), 0),
        0
    )::NUMERIC(18, 0) AS daily_revpar
FROM hotels h
JOIN room_types rt ON rt.hotel_id = h.id
JOIN room_inventory ri ON ri.room_type_id = rt.id
GROUP BY h.id, h.code, h.name, ri.stay_date;

-- 3. v_hotel_payment_summary: Tổng hợp tiền thu và hoàn theo từng khách sạn
CREATE OR REPLACE VIEW v_hotel_payment_summary AS
WITH booking_pay AS (
    SELECT p.booking_id,
           COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'CHARGE' AND p.status = 'SUCCESS'), 0)::NUMERIC(18, 0) AS charged_amt,
           COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'REFUND' AND p.status = 'SUCCESS'), 0)::NUMERIC(18, 0) AS refunded_amt
      FROM payments p
     GROUP BY p.booking_id
)
SELECT
    h.id   AS hotel_id,
    h.code AS hotel_code,
    h.name AS hotel_name,
    h.partner_id,
    COUNT(DISTINCT b.id) FILTER (WHERE b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')) AS active_or_completed_bookings,
    COALESCE(SUM(bp.charged_amt), 0)::NUMERIC(18, 0) AS total_charged,
    COALESCE(SUM(bp.refunded_amt), 0)::NUMERIC(18, 0) AS total_refunded,
    COALESCE(SUM(bp.charged_amt - bp.refunded_amt), 0)::NUMERIC(18, 0) AS net_collected
FROM hotels h
LEFT JOIN bookings b ON b.hotel_id = h.id
LEFT JOIN booking_pay bp ON bp.booking_id = b.id
GROUP BY h.id, h.code, h.name, h.partner_id;

-- =============================================================================
-- 07_roles.sql
-- Phân quyền 03 vai trò PostgreSQL: db_migrator, app_rw, reporting_ro
-- =============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'db_migrator') THEN
        CREATE ROLE db_migrator NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_rw') THEN
        CREATE ROLE app_rw NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'reporting_ro') THEN
        CREATE ROLE reporting_ro NOLOGIN;
    END IF;
END;
$$;

-- Thu hồi quyền mặc định của PUBLIC
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL PROCEDURES IN SCHEMA public FROM PUBLIC;

GRANT ALL ON SCHEMA public TO db_migrator;
GRANT USAGE ON SCHEMA public TO app_rw, reporting_ro;

-- 1. app_rw: Tài khoản kết nối Express/Prisma
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO app_rw;
GRANT DELETE ON
    hotel_amenities,
    booking_items,
    cancellation_policies,
    rooms
    TO app_rw;

REVOKE DELETE ON
    users,
    partner_profiles,
    hotels,
    room_types,
    bookings,
    booking_night_rates,
    payments,
    reviews,
    audit_logs
    FROM app_rw;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_rw;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_rw;
GRANT EXECUTE ON ALL PROCEDURES IN SCHEMA public TO app_rw;

-- 2. reporting_ro: Chỉ được SELECT trên 03 view được cấp
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM reporting_ro;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM reporting_ro;
REVOKE ALL ON ALL PROCEDURES IN SCHEMA public FROM reporting_ro;

GRANT SELECT ON
    v_public_hotel_listings,
    v_hotel_daily_performance,
    v_hotel_payment_summary
    TO reporting_ro;


-- Bổ sung thu hồi quyền trên bảng snapshot & bảng hệ thống Prisma
REVOKE UPDATE ON booking_night_rates FROM app_rw;
REVOKE DELETE ON booking_items FROM app_rw;
REVOKE ALL ON TABLE _prisma_migrations FROM app_rw;
REVOKE ALL ON FUNCTION fn_protect_booking_snapshot(), fn_validate_booking_item_snapshot(),
    fn_release_cancelled_room_assignments() FROM PUBLIC;

COMMIT;
