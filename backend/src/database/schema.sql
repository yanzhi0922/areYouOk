-- 数据库模式定义

CREATE TABLE IF NOT EXISTS expense_bills (
    id TEXT PRIMARY KEY,
    billing_no TEXT,
    billing_date TEXT,
    billing_time TEXT,
    order_no TEXT,
    customer_id TEXT,
    api_key TEXT,
    model_code TEXT,
    model_product_type TEXT,
    model_product_subtype TEXT,
    model_product_code TEXT,
    model_product_name TEXT,
    payment_type TEXT,
    start_time TEXT,
    end_time TEXT,
    business_id INTEGER,
    cost_price REAL,
    cost_unit TEXT,
    usage_count INTEGER,
    usage_exempt REAL,
    usage_unit TEXT,
    currency TEXT,
    settlement_amount REAL,
    gift_deduct_amount REAL,
    due_amount REAL,
    paid_amount REAL,
    unpaid_amount REAL,
    billing_status TEXT,
    invoicing_amount REAL,
    invoiced_amount REAL,
    token_account_id INTEGER,
    token_resource_no TEXT,
    token_resource_name TEXT,
    deduct_usage INTEGER,
    deduct_after TEXT,
    time_window TEXT,
    time_window_start TEXT,
    time_window_end TEXT,
    original_amount REAL,
    original_cost_price REAL,
    api_usage INTEGER,
    discount_rate REAL,
    discount_type TEXT,
    credit_pay_amount REAL,
    token_type TEXT,
    cash_amount REAL,
    third_party REAL,
    transaction_time DATETIME,
    source_token_id INTEGER,
    source_token_name TEXT,
    source_token_owner TEXT,
    create_time DATETIME DEFAULT(datetime(CURRENT_TIMESTAMP, 'localtime'))
);

CREATE TABLE IF NOT EXISTS api_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT NOT NULL,
    provider TEXT DEFAULT 'zhipu',
    name TEXT NOT NULL,
    owner TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1,
    last_validated_at DATETIME,
    last_sync_at DATETIME,
    created_at DATETIME DEFAULT(datetime(CURRENT_TIMESTAMP, 'localtime')),
    updated_at DATETIME DEFAULT(datetime(CURRENT_TIMESTAMP, 'localtime'))
);

CREATE TABLE IF NOT EXISTS sync_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sync_type TEXT NOT NULL CHECK(sync_type IN ('incremental', 'full')),
    billing_month TEXT NOT NULL,
    token_id INTEGER,
    token_name TEXT,
    token_owner TEXT,
    sync_time DATETIME NOT NULL DEFAULT(datetime(CURRENT_TIMESTAMP, 'localtime')),
    status TEXT NOT NULL,
    synced_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,
    total_count INTEGER DEFAULT 0,
    message TEXT,
    duration INTEGER
);

CREATE TABLE IF NOT EXISTS auto_sync_config (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    enabled INTEGER NOT NULL DEFAULT 0,
    frequency_seconds INTEGER NOT NULL DEFAULT 10,
    next_sync_time DATETIME,
    last_sync_time DATETIME,
    created_at DATETIME NOT NULL DEFAULT(datetime(CURRENT_TIMESTAMP, 'localtime')),
    updated_at DATETIME NOT NULL DEFAULT(datetime(CURRENT_TIMESTAMP, 'localtime'))
);

CREATE TABLE IF NOT EXISTS membership_tier_limits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tier_name TEXT NOT NULL UNIQUE,
    period_hours INTEGER NOT NULL DEFAULT 5,
    call_limit INTEGER NOT NULL,
    created_at DATETIME NOT NULL DEFAULT(datetime(CURRENT_TIMESTAMP, 'localtime')),
    updated_at DATETIME NOT NULL DEFAULT(datetime(CURRENT_TIMESTAMP, 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_billing_date ON expense_bills(billing_date);
CREATE INDEX IF NOT EXISTS idx_customer_id ON expense_bills(customer_id);
CREATE INDEX IF NOT EXISTS idx_model_code ON expense_bills(model_code);
CREATE INDEX IF NOT EXISTS idx_time_window_start ON expense_bills(time_window_start);
CREATE INDEX IF NOT EXISTS idx_create_time ON expense_bills(create_time);

CREATE INDEX IF NOT EXISTS idx_sync_history_type ON sync_history(sync_type);
CREATE INDEX IF NOT EXISTS idx_sync_history_time ON sync_history(sync_time);
CREATE INDEX IF NOT EXISTS idx_sync_history_month ON sync_history(billing_month);

CREATE INDEX IF NOT EXISTS idx_auto_sync_enabled ON auto_sync_config(enabled);
CREATE INDEX IF NOT EXISTS idx_auto_sync_next_time ON auto_sync_config(next_sync_time);

CREATE INDEX IF NOT EXISTS idx_tier_name ON membership_tier_limits(tier_name);

INSERT OR IGNORE INTO membership_tier_limits (tier_name, period_hours, call_limit) VALUES
    ('GLM Coding Lite', 5, 2400),
    ('GLM Coding Pro', 5, 12000),
    ('GLM Coding Max', 5, 48000);
