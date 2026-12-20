-- =============================================================================
-- PHẦN CỦA LY: reviews, audit_logs, 3 Views, 3 Triggers, 3 Roles, 6 Indexes
-- =============================================================================
BEGIN;

-- -----------------------------------------------------------------------------
-- 1. BẢNG reviews VÀ audit_logs
-- -----------------------------------------------------------------------------

-- reviews: quan hệ 1-1 với bookings (UNIQUE booking_id)
CREATE TABLE reviews (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id        BIGINT      NOT NULL UNIQUE,
    customer_id       BIGINT      NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    hotel_id          BIGINT      NOT NULL,
    rating            SMALLINT    NOT NULL
        CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
    comment           TEXT,
    moderation_status VARCHAR(20) NOT NULL DEFAULT 'VISIBLE'
        CONSTRAINT chk_reviews_moderation CHECK (moderation_status IN ('VISIBLE', 'HIDDEN')),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- booking phải thuộc đúng khách sạn được đánh giá
    CONSTRAINT fk_reviews_booking_hotel FOREIGN KEY (booking_id, hotel_id)
        REFERENCES bookings(id, hotel_id) ON DELETE RESTRICT ON UPDATE CASCADE
);

-- audit_logs: nhật ký kiểm toán (chỉ ghi thêm, không sửa/xóa)
CREATE TABLE audit_logs (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id    BIGINT
        REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    action      VARCHAR(20)  NOT NULL
        CONSTRAINT chk_audit_action CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
    entity_type VARCHAR(50)  NOT NULL,
    entity_id   VARCHAR(64)  NOT NULL,
    old_data    JSONB,
    new_data    JSONB,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. BA TRIGGERS
-- -----------------------------------------------------------------------------

-- Trigger 1: chỉ cho đánh giá đơn COMPLETED, đúng chủ đơn, đúng khách sạn (BR13, T05/T15)
CREATE FUNCTION fn_validate_review_before()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_status   VARCHAR(20);
    v_customer BIGINT;
    v_hotel    BIGINT;
BEGIN
    SELECT status, customer_id, hotel_id INTO v_status, v_customer, v_hotel
      FROM bookings WHERE id = NEW.booking_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'BOOKING_NOT_FOUND' USING ERRCODE = 'P0001';
    END IF;
    IF v_status IS DISTINCT FROM 'COMPLETED' THEN
        RAISE EXCEPTION 'REVIEW_BOOKING_NOT_COMPLETED' USING ERRCODE = 'P0001';
    END IF;
    IF v_customer IS DISTINCT FROM NEW.customer_id THEN
        RAISE EXCEPTION 'REVIEW_NOT_BOOKING_OWNER' USING ERRCODE = 'P0001';
    END IF;
    IF v_hotel IS DISTINCT FROM NEW.hotel_id THEN
        RAISE EXCEPTION 'REVIEW_HOTEL_MISMATCH' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_review_before
    BEFORE INSERT ON reviews
    FOR EACH ROW EXECUTE FUNCTION fn_validate_review_before();

-- Trigger 2: tự ghi audit_logs cho bookings, hotels, payments (T07)
-- SECURITY DEFINER: app_rw không cần quyền INSERT trực tiếp vào audit_logs
CREATE FUNCTION fn_audit_log_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, old_data, new_data)
    VALUES (NULLIF(current_setting('app.current_actor_id', TRUE), '')::BIGINT,
            TG_OP,
            TG_TABLE_NAME,
            (CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END)::TEXT,
            CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) END,
            CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) END);
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_audit_log_bookings AFTER INSERT OR UPDATE OR DELETE ON bookings
    FOR EACH ROW EXECUTE FUNCTION fn_audit_log_changes();
CREATE TRIGGER trg_audit_log_hotels AFTER INSERT OR UPDATE OR DELETE ON hotels
    FOR EACH ROW EXECUTE FUNCTION fn_audit_log_changes();
CREATE TRIGGER trg_audit_log_payments AFTER INSERT OR UPDATE OR DELETE ON payments
    FOR EACH ROW EXECUTE FUNCTION fn_audit_log_changes();

-- Trigger 3: bất biến audit_logs và payments đã SUCCESS (BR18, T03)
CREATE FUNCTION fn_immutable_audit_logs()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'IMMUTABLE_RECORD_DELETE_FORBIDDEN' USING ERRCODE = 'P0003';
    END IF;
    RAISE EXCEPTION 'IMMUTABLE_RECORD_UPDATE_FORBIDDEN' USING ERRCODE = 'P0003';
END;
$$;

CREATE TRIGGER trg_immutable_audit_logs
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION fn_immutable_audit_logs();

CREATE FUNCTION fn_immutable_payments()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.status = 'SUCCESS' THEN
        IF TG_OP = 'DELETE' THEN
            RAISE EXCEPTION 'IMMUTABLE_RECORD_DELETE_FORBIDDEN' USING ERRCODE = 'P0003';
        END IF;
        RAISE EXCEPTION 'IMMUTABLE_FINALIZED_PAYMENT' USING ERRCODE = 'P0003';
    END IF;
    RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_immutable_payments
    BEFORE UPDATE OR DELETE ON payments
    FOR EACH ROW EXECUTE FUNCTION fn_immutable_payments();

-- -----------------------------------------------------------------------------
-- 3. BA VIEWS
-- -----------------------------------------------------------------------------

-- View 1 (phân quyền): chỉ khách sạn đã duyệt, ẩn thông tin đối tác (tax_code, partner_id...)
CREATE VIEW v_public_hotel_listings AS
SELECT h.id,
       h.code,
       h.name,
       h.address,
       h.star_rating,
       h.location_id,
       l.name AS location_name,
       COALESCE(rv.avg_rating, 0)   AS avg_rating,
       COALESCE(rv.review_count, 0) AS review_count
  FROM hotels h
  JOIN locations l ON l.id = h.location_id
  LEFT JOIN (SELECT hotel_id, ROUND(AVG(rating), 2) AS avg_rating, COUNT(*) AS review_count
               FROM reviews WHERE moderation_status = 'VISIBLE'
              GROUP BY hotel_id) rv ON rv.hotel_id = h.id
 WHERE h.approval_status = 'APPROVED' AND h.is_active = TRUE;

-- View 2: tỷ lệ lấp đầy theo khách sạn và ngày (bỏ qua ngày đã đóng bán)
CREATE VIEW v_hotel_daily_occupancy AS
SELECT h.id   AS hotel_id,
       h.name AS hotel_name,
       ri.stay_date,
       SUM(ri.total_allotment) AS total_rooms,
       SUM(ri.booked_count)    AS booked_rooms,
       SUM(ri.held_count)      AS held_rooms,
       ROUND(SUM(ri.booked_count)::NUMERIC / NULLIF(SUM(ri.total_allotment), 0) * 100, 2) AS occupancy_pct
  FROM room_inventory ri
  JOIN room_types rt ON rt.id = ri.room_type_id
  JOIN hotels h      ON h.id  = rt.hotel_id
 WHERE ri.is_closed = FALSE
 GROUP BY h.id, h.name, ri.stay_date;

-- View 3: tổng thu, hoàn, thu ròng theo khách sạn (chỉ giao dịch SUCCESS)
CREATE VIEW v_hotel_payment_summary AS
SELECT h.id   AS hotel_id,
       h.name AS hotel_name,
       COUNT(DISTINCT p.booking_id) FILTER (WHERE p.payment_type = 'CHARGE') AS paid_bookings,
       COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'CHARGE'), 0)   AS total_charged,
       COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'REFUND'), 0)   AS total_refunded,
       COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'CHARGE'), 0)
         - COALESCE(SUM(p.amount) FILTER (WHERE p.payment_type = 'REFUND'), 0) AS net_revenue
  FROM hotels h
  LEFT JOIN bookings b ON b.hotel_id = h.id
  LEFT JOIN payments p ON p.booking_id = b.id AND p.status = 'SUCCESS'
 GROUP BY h.id, h.name;

-- -----------------------------------------------------------------------------
-- 4. BA ROLES (mật khẩu được deploy.mjs đặt sau khi migrate)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_rw') THEN
        CREATE ROLE app_rw NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'reporting_ro') THEN
        CREATE ROLE reporting_ro NOLOGIN;
    END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO app_rw, reporting_ro;

-- app_rw: đọc/ghi nghiệp vụ, gọi hàm/thủ tục; không DROP/ALTER/TRUNCATE
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO app_rw;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_rw;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_rw;
GRANT EXECUTE ON ALL PROCEDURES IN SCHEMA public TO app_rw;
-- chỉ các bảng "nháp/con" mới được DELETE; payments, audit_logs... tuyệt đối không
GRANT DELETE ON hotel_amenities, booking_items TO app_rw;
-- audit_logs: app chỉ đọc, việc ghi do trigger SECURITY DEFINER đảm nhiệm
REVOKE INSERT, UPDATE ON audit_logs FROM app_rw;
-- reporting_ro: chỉ SELECT trên các view báo cáo, không đụng bảng gốc (users...)
GRANT SELECT ON v_public_hotel_listings,
                v_hotel_daily_occupancy,
                v_hotel_payment_summary TO reporting_ro;

-- -----------------------------------------------------------------------------
-- 5. SÁU INDEXES
-- -----------------------------------------------------------------------------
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

COMMIT;
