-- AYAL Crop Limited - Facility Management System (FMS)
-- PostgreSQL Initial Schema Migration (001_init_postgres.sql)

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    username VARCHAR(60) NOT NULL UNIQUE,
    email VARCHAR(160) NOT NULL UNIQUE,
    phone VARCHAR(30) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL CHECK (role IN ('Admin', 'Front Desk Officer')),
    status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Disabled')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS floors (
    id SERIAL PRIMARY KEY,
    floor_number INTEGER NOT NULL UNIQUE CHECK (floor_number BETWEEN 1 AND 19),
    label VARCHAR(50) NOT NULL,
    description VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS offices (
    id SERIAL PRIMARY KEY,
    floor_number INTEGER NOT NULL REFERENCES floors(floor_number) ON DELETE RESTRICT,
    company_name VARCHAR(160) NOT NULL,
    contact_person VARCHAR(120) NOT NULL,
    contact_phone VARCHAR(30) NOT NULL,
    suite_number VARCHAR(40) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS visitor_cards (
    id SERIAL PRIMARY KEY,
    card_number VARCHAR(20) NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'In-Use', 'Lost')),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS visitors (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    designation_company VARCHAR(160) NOT NULL,
    purpose_of_visit VARCHAR(255) NOT NULL,
    floor_number INTEGER NOT NULL REFERENCES floors(floor_number) ON DELETE RESTRICT,
    office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE RESTRICT,
    card_id INTEGER NOT NULL REFERENCES visitor_cards(id) ON DELETE RESTRICT,
    check_in_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    check_out_at TIMESTAMP WITH TIME ZONE NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Checked-In' CHECK (status IN ('Checked-In', 'Checked-Out')),
    added_by_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    checked_out_by_user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_visitors_status ON visitors(status);
CREATE INDEX IF NOT EXISTS idx_visitors_check_in_at ON visitors(check_in_at);
CREATE INDEX IF NOT EXISTS idx_visitors_office_id ON visitors(office_id);
CREATE INDEX IF NOT EXISTS idx_offices_floor_number ON offices(floor_number);
