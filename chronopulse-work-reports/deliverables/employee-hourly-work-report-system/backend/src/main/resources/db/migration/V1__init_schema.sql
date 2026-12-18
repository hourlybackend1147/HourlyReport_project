CREATE TABLE employees (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_employees_active ON employees(is_active);

CREATE TABLE user_accounts (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    display_name VARCHAR(150) NOT NULL,
    password_hash VARCHAR(255),
    role VARCHAR(20) NOT NULL,
    employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE reporting_periods (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(64) NOT NULL,
    start_time VARCHAR(5) NOT NULL,
    end_time VARCHAR(5) NOT NULL,
    submission_time VARCHAR(5) NOT NULL,
    display_order INT NOT NULL
);

INSERT INTO reporting_periods (code, name, start_time, end_time, submission_time, display_order) VALUES
('REPORT_1', 'Report 1', '09:30', '11:30', '11:45', 1),
('REPORT_2', 'Report 2', '11:30', '13:00', '13:30', 2),
('REPORT_3', 'Report 3', '14:00', '16:00', '16:15', 3),
('REPORT_4', 'Report 4', '16:00', '18:00', '18:10', 4);

CREATE TABLE employee_reports (
    id BIGSERIAL PRIMARY KEY,
    employee_id BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    period_code VARCHAR(32) NOT NULL,
    report_date DATE NOT NULL,
    work_description TEXT NOT NULL,
    status VARCHAR(24) NOT NULL,
    submitted_at TIMESTAMP,
    locked_at TIMESTAMP,
    cleared_from_workspace BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_employee_report_slot UNIQUE (employee_id, report_date, period_code)
);

CREATE INDEX idx_employee_reports_date_period ON employee_reports(report_date, period_code);
CREATE INDEX idx_employee_reports_emp_date ON employee_reports(employee_id, report_date);

CREATE TABLE whatsapp_submission_logs (
    id BIGSERIAL PRIMARY KEY,
    report_date DATE NOT NULL,
    period_code VARCHAR(32) NOT NULL,
    group_identifier VARCHAR(255) NOT NULL,
    message_payload TEXT NOT NULL,
    total_active_employees INT NOT NULL DEFAULT 0,
    submitted_count INT NOT NULL DEFAULT 0,
    missed_count INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL,
    attempt_count INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 3,
    next_retry_at TIMESTAMP,
    provider_message_id VARCHAR(255),
    error_message TEXT,
    sent_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_whatsapp_log_date_period UNIQUE (report_date, period_code)
);

CREATE TABLE working_day_settings (
    id BIGSERIAL PRIMARY KEY,
    monday BOOLEAN NOT NULL DEFAULT TRUE,
    tuesday BOOLEAN NOT NULL DEFAULT TRUE,
    wednesday BOOLEAN NOT NULL DEFAULT TRUE,
    thursday BOOLEAN NOT NULL DEFAULT TRUE,
    friday BOOLEAN NOT NULL DEFAULT TRUE,
    saturday BOOLEAN NOT NULL DEFAULT FALSE,
    sunday BOOLEAN NOT NULL DEFAULT FALSE,
    holidays_json TEXT NOT NULL DEFAULT '[]',
    whatsapp_group_id VARCHAR(255) NOT NULL DEFAULT '',
    whatsapp_group_name VARCHAR(255) NOT NULL DEFAULT '',
    whatsapp_provider_mode VARCHAR(32) NOT NULL DEFAULT 'META_GROUPS_API',
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO working_day_settings (id) VALUES (1);
