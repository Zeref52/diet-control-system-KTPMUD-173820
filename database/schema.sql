CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- =========================================================
-- HỆ THỐNG KIỂM SOÁT CHẾ ĐỘ ĂN
-- PostgreSQL 14+
-- File: database/schema.sql
-- =========================================================

-- ---------------------------------------------------------
-- 1. USERS
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE
        CHECK (email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'),
    phone VARCHAR(20) UNIQUE
        CHECK (phone IS NULL OR phone ~ '^[0-9]{10,11}$'),
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'user'
        CHECK (role IN ('user', 'admin')),
    token_version INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- ---------------------------------------------------------
-- 2. PROFILES
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS profiles (
    profile_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE
        REFERENCES users(user_id) ON DELETE CASCADE,
    age INT CHECK (age > 0 AND age < 120),
    gender VARCHAR(10)
        CHECK (gender IN ('male', 'female', 'other')),
    height DECIMAL(5,2) CHECK (height > 0),
    weight DECIMAL(5,2) CHECK (weight > 0),
    activity_level VARCHAR(20)
        CHECK (activity_level IN (
            'sedentary', 'light', 'moderate', 'active', 'very_active'
        )),
    medical_conditions TEXT[],
    allergies TEXT[],
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP
);

-- ---------------------------------------------------------
-- 3. FOODS
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS foods (
    food_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100),
    serving_size DECIMAL(8,2) CHECK (serving_size > 0),
    serving_unit VARCHAR(20) NOT NULL DEFAULT 'g',
    calories DECIMAL(8,2) CHECK (calories >= 0),
    carbs DECIMAL(8,2) CHECK (carbs >= 0),
    protein DECIMAL(8,2) CHECK (protein >= 0),
    fat DECIMAL(8,2) CHECK (fat >= 0),
    fiber DECIMAL(8,2) CHECK (fiber >= 0),
    sugar DECIMAL(8,2) CHECK (sugar >= 0),
    sodium DECIMAL(8,2) CHECK (sodium >= 0),
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_foods_name ON foods(name);
CREATE INDEX IF NOT EXISTS idx_foods_category ON foods(category);
CREATE INDEX IF NOT EXISTS idx_foods_verified ON foods(is_verified);

-- ---------------------------------------------------------
-- 4. MEALS
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS meals (
    meal_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL
        REFERENCES users(user_id) ON DELETE CASCADE,
    meal_type VARCHAR(20) NOT NULL
        CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack')),
    date DATE NOT NULL,
    total_calories DECIMAL(8,2) NOT NULL DEFAULT 0
        CHECK (total_calories >= 0),
    total_carbs DECIMAL(8,2) NOT NULL DEFAULT 0
        CHECK (total_carbs >= 0),
    total_protein DECIMAL(8,2) NOT NULL DEFAULT 0
        CHECK (total_protein >= 0),
    total_fat DECIMAL(8,2) NOT NULL DEFAULT 0
        CHECK (total_fat >= 0),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_meals_user_date ON meals(user_id, date);

-- ---------------------------------------------------------
-- 5. MEAL_ITEMS
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS meal_items (
    item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meal_id UUID NOT NULL
        REFERENCES meals(meal_id) ON DELETE CASCADE,
    food_id UUID NOT NULL
        REFERENCES foods(food_id) ON DELETE RESTRICT,
    quantity DECIMAL(8,2) NOT NULL CHECK (quantity > 0),
    unit VARCHAR(20) NOT NULL DEFAULT 'g'
        CHECK (unit IN ('g', 'ml', 'pcs')),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_meal_items_meal ON meal_items(meal_id);
CREATE INDEX IF NOT EXISTS idx_meal_items_food ON meal_items(food_id);

-- ---------------------------------------------------------
-- 6. GOALS
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS goals (
    goal_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE
        REFERENCES users(user_id) ON DELETE CASCADE,
    target_calories DECIMAL(8,2) NOT NULL CHECK (target_calories >= 0),
    target_carbs DECIMAL(8,2) NOT NULL CHECK (target_carbs >= 0),
    target_protein DECIMAL(8,2) NOT NULL CHECK (target_protein >= 0),
    target_fat DECIMAL(8,2) NOT NULL CHECK (target_fat >= 0),
    target_fiber DECIMAL(8,2) CHECK (target_fiber >= 0),
    target_sugar DECIMAL(8,2) CHECK (target_sugar >= 0),
    target_sodium DECIMAL(8,2) CHECK (target_sodium >= 0),
    start_date DATE,
    end_date DATE,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CHECK (
        start_date IS NULL
        OR end_date IS NULL
        OR start_date <= end_date
    )
);

-- ---------------------------------------------------------
-- 7. ALERTS
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS alerts (
    alert_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL
        REFERENCES users(user_id) ON DELETE CASCADE,
    type VARCHAR(30) NOT NULL
        CHECK (type IN (
            'over_calories', 'over_carbs', 'over_sugar',
            'over_sodium', 'missed_meal'
        )),
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_user_read
    ON alerts(user_id, is_read);

-- ---------------------------------------------------------
-- 8. AUDIT_LOGS
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
    action_type VARCHAR(50) NOT NULL,
    entity_type VARCHAR(50),
    entity_id UUID,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW(),
    status VARCHAR(20)
        CHECK (status IS NULL OR status IN ('success', 'failure'))
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp);

-- ---------------------------------------------------------
-- 9. REPORTS
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS reports (
    report_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL
        REFERENCES users(user_id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    file_url TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CHECK (start_date <= end_date)
);

CREATE INDEX IF NOT EXISTS idx_reports_user ON reports(user_id);

-- ---------------------------------------------------------
-- 10. DELEGATIONS
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS delegations (
    delegation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL
        REFERENCES users(user_id) ON DELETE CASCADE,
    delegate_user_id UUID NOT NULL
        REFERENCES users(user_id) ON DELETE CASCADE,
    permission VARCHAR(30) NOT NULL
        CHECK (permission IN ('enter_data', 'view_reports', 'both')),
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'rejected', 'revoked')),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP,
    expires_at TIMESTAMP,
    CHECK (owner_user_id <> delegate_user_id),
    CHECK (expires_at IS NULL OR expires_at > created_at),
    UNIQUE (owner_user_id, delegate_user_id)
);

CREATE INDEX IF NOT EXISTS idx_delegations_owner_status
    ON delegations(owner_user_id, status);
CREATE INDEX IF NOT EXISTS idx_delegations_delegate_status
    ON delegations(delegate_user_id, status);

-- =========================================================
-- GHI CHÚ
-- 1. users.token_version dùng để quản lý phiên JWT.
-- 2. unaccent hỗ trợ tìm kiếm tiếng Việt không dấu.
-- 3. meals sử dụng cột date.
-- 4. profiles có UNIQUE(user_id).
-- 5. delegations phục vụ chức năng ủy quyền.
-- =========================================================

-- ---------------------------------------------------------
-- BỔ SUNG 09/12: cột hồ sơ dùng cho Web App (profiles.js)
-- ---------------------------------------------------------
ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name VARCHAR(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name VARCHAR(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0;

-- ---------------------------------------------------------
-- BỔ SUNG 09/12: kế hoạch ăn uống (plans.js)
-- ---------------------------------------------------------
-- 11. PLANS
CREATE TABLE IF NOT EXISTS plans (
    plan_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE
        REFERENCES users(user_id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL
        CHECK (type IN (
            'balanced', 'vegetables', 'regular',
            'tracking', 'custom'
        )),
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    duration INT NOT NULL CHECK (duration BETWEEN 1 AND 365),
    start_date DATE NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 12. PLAN_LOGS
CREATE TABLE IF NOT EXISTS plan_logs (
    log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL
        REFERENCES plans(plan_id) ON DELETE CASCADE,
    completed_date DATE NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (plan_id, completed_date)
);

CREATE INDEX IF NOT EXISTS idx_plan_logs_plan
    ON plan_logs(plan_id);

-- ---------------------------------------------------------
-- BỔ SUNG 10/12: KẾ HOẠCH CÁ NHÂN (BMI, lịch ăn theo nhịp sinh hoạt)
-- ---------------------------------------------------------
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS goal_type VARCHAR(10)
    CHECK (goal_type IS NULL OR goal_type IN ('lose', 'maintain', 'gain'));
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS target_weight DECIMAL(5,2)
    CHECK (target_weight IS NULL OR target_weight > 0);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS weekly_rate DECIMAL(4,2)
    CHECK (weekly_rate IS NULL OR (weekly_rate >= 0 AND weekly_rate <= 1));
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS chronotype VARCHAR(20)
    CHECK (chronotype IS NULL OR chronotype IN ('early', 'office', 'night_owl', 'night_shift'));
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS meal_schedule JSONB;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS plan_start_date DATE;

-- Theo dõi cân nặng theo thời gian (vẽ lộ trình thực tế)
CREATE TABLE IF NOT EXISTS weight_logs (
    log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    log_date DATE NOT NULL,
    weight DECIMAL(5,2) NOT NULL CHECK (weight > 0 AND weight < 400),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, log_date)
);

-- ---------------------------------------------------------
-- BỔ SUNG 10/12: NHẬP MÓN THEO KHUNG GIỜ + KHẨU PHẦN KHÔNG CẦN CÂN
-- ---------------------------------------------------------
ALTER TABLE meals ADD COLUMN IF NOT EXISTS slot VARCHAR(30);
CREATE INDEX IF NOT EXISTS idx_meals_user_date_slot ON meals(user_id, date, slot);

ALTER TABLE meal_items ADD COLUMN IF NOT EXISTS portion_label VARCHAR(60);

CREATE TABLE IF NOT EXISTS food_portions (
    portion_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    food_id UUID NOT NULL REFERENCES foods(food_id) ON DELETE CASCADE,
    unit_name VARCHAR(40) NOT NULL,
    grams DECIMAL(8,2) NOT NULL CHECK (grams > 0),
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INT NOT NULL DEFAULT 0,
    UNIQUE (food_id, unit_name)
);

CREATE INDEX IF NOT EXISTS idx_food_portions_food ON food_portions(food_id);

-- ---------------------------------------------------------
-- Thành phần của món (ví dụ Phở bò = bánh phở + thịt bò + nước dùng + rau)
-- Số gram tính cho 1 khẩu phần mặc định của món, lấy theo mức trung bình
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS food_components (
    dish_id UUID NOT NULL REFERENCES foods(food_id) ON DELETE CASCADE,
    component_id UUID NOT NULL REFERENCES foods(food_id) ON DELETE CASCADE,
    grams DECIMAL(8,2) NOT NULL CHECK (grams > 0),
    unit_name VARCHAR(50) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    PRIMARY KEY (dish_id, component_id)
);

CREATE INDEX IF NOT EXISTS idx_food_components_dish ON food_components(dish_id);
