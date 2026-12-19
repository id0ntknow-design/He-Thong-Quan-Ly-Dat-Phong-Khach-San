BEGIN;

-- -----------------------------------------------------------------------------
-- NHÓM 1: TÀI KHOẢN VÀ ĐỐI TÁC (2 bảng)
-- -----------------------------------------------------------------------------

-- 1. users: Tài khoản 03 vai trò (A01 ADMIN, A02 PARTNER, A03 CUSTOMER)
CREATE TABLE users (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name     VARCHAR(150) NOT NULL,
    phone         VARCHAR(20),
    role          VARCHAR(20)  NOT NULL
        CONSTRAINT chk_users_role CHECK (role IN ('ADMIN', 'PARTNER', 'CUSTOMER')),
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 2. partner_profiles: Hồ sơ kinh doanh của đối tác (1-1 với users, tránh NULL trên users)
CREATE TABLE partner_profiles (
    user_id          BIGINT       PRIMARY KEY
        REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    business_name    VARCHAR(200) NOT NULL,
    tax_code         VARCHAR(50)  NOT NULL UNIQUE,
    contact_phone    VARCHAR(20)  NOT NULL,
    kyc_status       VARCHAR(20)  NOT NULL DEFAULT 'PENDING'
        CONSTRAINT chk_partner_kyc_status CHECK (kyc_status IN ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED')),
    rejection_reason TEXT,
    verified_by      BIGINT
        REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
    verified_at      TIMESTAMPTZ,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- NHÓM 2: KHÁCH SẠN VÀ DANH MỤC (4 bảng)
-- -----------------------------------------------------------------------------

-- 3. locations: Cây phân cấp địa điểm tự tham chiếu
CREATE TABLE locations (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    parent_id  BIGINT
        REFERENCES locations(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    code       VARCHAR(50)  NOT NULL UNIQUE,
    name       VARCHAR(150) NOT NULL,
    level      VARCHAR(20)  NOT NULL
        CONSTRAINT chk_locations_level CHECK (level IN ('COUNTRY', 'PROVINCE', 'DISTRICT', 'AREA')),
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_locations_no_self_parent CHECK (parent_id IS DISTINCT FROM id)
);

-- 4. amenities: Danh mục tiện ích dùng chung
CREATE TABLE amenities (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code       VARCHAR(50)  NOT NULL UNIQUE,
    name       VARCHAR(120) NOT NULL,
    category   VARCHAR(50)  NOT NULL
        CONSTRAINT chk_amenities_category CHECK (category IN ('GENERAL', 'ROOM', 'DINING', 'WELLNESS', 'BUSINESS', 'ACCESSIBILITY')),
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 5. hotels: Thông tin khách sạn thuộc đối tác
CREATE TABLE hotels (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    partner_id      BIGINT       NOT NULL
        REFERENCES partner_profiles(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    location_id     BIGINT       NOT NULL
        REFERENCES locations(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    code            VARCHAR(50)  NOT NULL UNIQUE,
    name            VARCHAR(200) NOT NULL,
    address         VARCHAR(300) NOT NULL,
    description     TEXT,
    star_rating     SMALLINT     NOT NULL
        CONSTRAINT chk_hotels_star_rating CHECK (star_rating BETWEEN 1 AND 5),
    approval_status VARCHAR(20)  NOT NULL DEFAULT 'PENDING'
        CONSTRAINT chk_hotels_approval_status CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED')),
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 6. hotel_amenities: Liên kết N-N giữa khách sạn và tiện ích
CREATE TABLE hotel_amenities (
    hotel_id   BIGINT NOT NULL
        REFERENCES hotels(id) ON DELETE CASCADE ON UPDATE CASCADE,
    amenity_id BIGINT NOT NULL
        REFERENCES amenities(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    PRIMARY KEY (hotel_id, amenity_id)
);

-- -----------------------------------------------------------------------------
-- NHÓM 3: PHÒNG VÀ CHÍNH SÁCH (4 bảng)
-- -----------------------------------------------------------------------------

-- 7. cancellation_policies: Chính sách hủy phòng theo khách sạn
CREATE TABLE cancellation_policies (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hotel_id          BIGINT        NOT NULL
        REFERENCES hotels(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    name              VARCHAR(150)  NOT NULL,
    free_cancel_hours INT           NOT NULL
        CONSTRAINT chk_policies_free_hours CHECK (free_cancel_hours >= 0),
    penalty_percent   NUMERIC(5, 2) NOT NULL
        CONSTRAINT chk_policies_penalty CHECK (penalty_percent BETWEEN 0 AND 100),
    is_default        BOOLEAN       NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_cancellation_policies_id_hotel UNIQUE (id, hotel_id)
);

-- Mỗi khách sạn có tối đa 01 chính sách mặc định
CREATE UNIQUE INDEX uq_cancellation_policies_default
    ON cancellation_policies (hotel_id)
    WHERE is_default = TRUE;

-- 8. room_types: Hạng phòng thuộc khách sạn
CREATE TABLE room_types (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hotel_id     BIGINT         NOT NULL
        REFERENCES hotels(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    code         VARCHAR(50)    NOT NULL,
    name         VARCHAR(150)   NOT NULL,
    description  TEXT,
    max_adults   SMALLINT       NOT NULL
        CONSTRAINT chk_room_types_max_adults CHECK (max_adults > 0),
    max_children SMALLINT       NOT NULL DEFAULT 0
        CONSTRAINT chk_room_types_max_children CHECK (max_children >= 0),
    base_price   NUMERIC(18, 0) NOT NULL
        CONSTRAINT chk_room_types_base_price CHECK (base_price >= 0),
    total_rooms  INT            NOT NULL
        CONSTRAINT chk_room_types_total_rooms CHECK (total_rooms > 0),
    is_active    BOOLEAN        NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_room_types_hotel_code UNIQUE (hotel_id, code),
    CONSTRAINT uq_room_types_id_hotel UNIQUE (id, hotel_id)
);

-- 9. rooms: Phòng vật lý cụ thể
CREATE TABLE rooms (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    room_type_id BIGINT      NOT NULL
        REFERENCES room_types(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    room_number  VARCHAR(30) NOT NULL,
    floor        SMALLINT,
    status       VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE'
        CONSTRAINT chk_rooms_status CHECK (status IN ('AVAILABLE', 'OCCUPIED', 'MAINTENANCE', 'OUT_OF_SERVICE')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_rooms_type_number UNIQUE (room_type_id, room_number),
    CONSTRAINT uq_rooms_id_type UNIQUE (id, room_type_id)
);

-- 10. room_inventory: Quỹ phòng và giá theo từng đêm
CREATE TABLE room_inventory (
    room_type_id    BIGINT         NOT NULL
        REFERENCES room_types(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    stay_date       DATE           NOT NULL,
    total_allotment INT            NOT NULL
        CONSTRAINT chk_inventory_allotment CHECK (total_allotment >= 0),
    booked_count    INT            NOT NULL DEFAULT 0
        CONSTRAINT chk_inventory_booked CHECK (booked_count >= 0),
    held_count      INT            NOT NULL DEFAULT 0
        CONSTRAINT chk_inventory_held CHECK (held_count >= 0),
    nightly_price   NUMERIC(18, 0) NOT NULL
        CONSTRAINT chk_inventory_price CHECK (nightly_price >= 0),
    is_closed       BOOLEAN        NOT NULL DEFAULT FALSE,
    updated_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    PRIMARY KEY (room_type_id, stay_date),
    CONSTRAINT chk_inventory_capacity CHECK (booked_count + held_count <= total_allotment)
);


-- 03_functions.sql
-- 02 Function nghiệp vụ:
--   1. fn_calculate_booking_quote (nhận JSONB đa loại phòng + nạp chồng 1 loại phòng)
--   2. fn_calculate_refund_amount (dựa theo snapshot chính sách hủy trên đơn BR07)
-- =============================================================================

CREATE OR REPLACE FUNCTION fn_calculate_booking_quote(
    p_hotel_id  BIGINT,
    p_items     JSONB,
    p_check_in  DATE,
    p_check_out DATE
)
RETURNS TABLE (
    total_amount NUMERIC(18, 0),
    nights       INT
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_nights        INT;
    v_hotel_ok      BOOLEAN;
    v_total         NUMERIC(18, 0) := 0;
    v_item          RECORD;
    v_avail_nights  INT;
    v_item_subtotal NUMERIC(18, 0);
BEGIN
    IF p_check_in IS NULL OR p_check_out IS NULL OR p_check_out <= p_check_in THEN
        RAISE EXCEPTION 'CHECK_OUT_MUST_BE_AFTER_CHECK_IN'
            USING ERRCODE = 'P0001';
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'INVALID_BOOKING_ITEMS'
            USING ERRCODE = 'P0001';
    END IF;

    SELECT (h.approval_status = 'APPROVED' AND h.is_active)
      INTO v_hotel_ok
      FROM hotels h
     WHERE h.id = p_hotel_id;

    IF NOT FOUND OR NOT v_hotel_ok THEN
        RAISE EXCEPTION 'HOTEL_NOT_AVAILABLE'
            USING ERRCODE = 'P0001';
    END IF;

    v_nights := (p_check_out - p_check_in);

    FOR v_item IN
        SELECT (elem->>'room_type_id')::BIGINT AS room_type_id,
               SUM((elem->>'quantity')::INT)  AS quantity,
               MIN((elem->>'quantity')::INT)  AS min_qty
          FROM jsonb_array_elements(p_items) AS elem
         GROUP BY (elem->>'room_type_id')::BIGINT
         ORDER BY (elem->>'room_type_id')::BIGINT ASC
    LOOP
        IF v_item.room_type_id IS NULL OR v_item.min_qty IS NULL OR v_item.min_qty <= 0 THEN
            RAISE EXCEPTION 'INVALID_ITEM_QUANTITY'
                USING ERRCODE = 'P0001';
        END IF;

        IF NOT EXISTS (
            SELECT 1
              FROM room_types rt
             WHERE rt.id = v_item.room_type_id
               AND rt.hotel_id = p_hotel_id
               AND rt.is_active = TRUE
        ) THEN
            RAISE EXCEPTION 'ROOM_TYPE_NOT_IN_HOTEL'
                USING ERRCODE = 'P0001';
        END IF;

        SELECT COUNT(*)::INT,
               COALESCE(SUM(ri.nightly_price * v_item.quantity), 0)::NUMERIC(18, 0)
          INTO v_avail_nights, v_item_subtotal
          FROM room_inventory ri
         WHERE ri.room_type_id = v_item.room_type_id
           AND ri.stay_date >= p_check_in
           AND ri.stay_date < p_check_out
           AND ri.is_closed = FALSE
           AND (ri.total_allotment - ri.booked_count - ri.held_count) >= v_item.quantity;

        IF v_avail_nights <> v_nights THEN
            RAISE EXCEPTION 'INSUFFICIENT_ROOM_INVENTORY'
                USING ERRCODE = 'P0002',
                      DETAIL = format('Loại phòng %s không đủ %s phòng trống cho %s đêm.', v_item.room_type_id, v_item.quantity, v_nights);
        END IF;

        v_total := v_total + v_item_subtotal;
    END LOOP;

    total_amount := v_total;
    nights       := v_nights;
    RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION fn_calculate_booking_quote(
    p_room_type_id BIGINT,
    p_check_in     DATE,
    p_check_out    DATE,
    p_qty          INT
)
RETURNS TABLE (
    total_amount NUMERIC(18, 0),
    nights       INT
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_hotel_id BIGINT;
BEGIN
    SELECT rt.hotel_id
      INTO v_hotel_id
      FROM room_types rt
     WHERE rt.id = p_room_type_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ROOM_TYPE_NOT_FOUND' USING ERRCODE = 'P0001';
    END IF;

    RETURN QUERY
    SELECT q.total_amount, q.nights
      FROM fn_calculate_booking_quote(
               v_hotel_id,
               jsonb_build_array(jsonb_build_object('room_type_id', p_room_type_id, 'quantity', p_qty)),
               p_check_in,
               p_check_out
           ) AS q;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. fn_calculate_refund_amount(p_booking_id, p_cancel_time)
--    Đọc snapshot free_cancel_hours_snapshot & penalty_percent_snapshot trên bookings
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_calculate_refund_amount(
    p_booking_id  BIGINT,
    p_cancel_time TIMESTAMPTZ DEFAULT NOW()
)
RETURNS TABLE (
    refundable_amount NUMERIC(18, 0),
    penalty_amount    NUMERIC(18, 0),
    penalty_percent   NUMERIC(5, 2),
    paid_amount       NUMERIC(18, 0),
    is_free_cancel    BOOLEAN
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_check_in       DATE;
    v_free_hours     INT;
    v_policy_penalty NUMERIC(5, 2);
    v_free_deadline  TIMESTAMPTZ;
    v_net_paid       NUMERIC(18, 0);
BEGIN
    SELECT b.check_in_date, b.free_cancel_hours_snapshot, b.penalty_percent_snapshot
      INTO v_check_in, v_free_hours, v_policy_penalty
      FROM bookings b
     WHERE b.id = p_booking_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'BOOKING_NOT_FOUND' USING ERRCODE = 'P0001';
    END IF;

    SELECT GREATEST(
               COALESCE(SUM(CASE WHEN payment_type = 'CHARGE' THEN amount ELSE 0 END), 0) -
               COALESCE(SUM(CASE WHEN payment_type = 'REFUND' THEN amount ELSE 0 END), 0),
               0
           )::NUMERIC(18, 0)
      INTO v_net_paid
      FROM payments
     WHERE booking_id = p_booking_id
       AND status = 'SUCCESS';

    v_free_deadline := ((v_check_in::TIMESTAMP + INTERVAL '14 hours') AT TIME ZONE 'Asia/Ho_Chi_Minh')
                       - make_interval(hours => v_free_hours);

    paid_amount := v_net_paid;

    IF p_cancel_time <= v_free_deadline THEN
        is_free_cancel    := TRUE;
        penalty_percent   := 0.00;
        penalty_amount    := 0;
        refundable_amount := v_net_paid;
    ELSE
        is_free_cancel    := FALSE;
        penalty_percent   := v_policy_penalty;
        penalty_amount    := ROUND(v_net_paid * v_policy_penalty / 100.0, 0);
        refundable_amount := GREATEST(v_net_paid - penalty_amount, 0);
    END IF;

    RETURN NEXT;
END;
$$;


COMMIT;
