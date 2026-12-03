-- AYAL Crop Limited - Facility Management System (FMS)
-- MySQL 8+ Initial Schema Migration (001_init_mysql.sql)

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    username VARCHAR(60) NOT NULL UNIQUE,
    email VARCHAR(160) NOT NULL UNIQUE,
    phone VARCHAR(30) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('Admin', 'Front Desk Officer') NOT NULL,
    status ENUM('Active', 'Disabled') NOT NULL DEFAULT 'Active',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS floors (
    id INT AUTO_INCREMENT PRIMARY KEY,
    floor_number TINYINT NOT NULL UNIQUE,
    label VARCHAR(50) NOT NULL,
    description VARCHAR(255) NULL,
    CONSTRAINT chk_floor_range CHECK (floor_number BETWEEN 1 AND 19)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS offices (
    id INT AUTO_INCREMENT PRIMARY KEY,
    floor_number TINYINT NOT NULL,
    company_name VARCHAR(160) NOT NULL,
    contact_person VARCHAR(120) NOT NULL,
    contact_phone VARCHAR(30) NOT NULL,
    suite_number VARCHAR(40) NOT NULL,
    status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_offices_floor FOREIGN KEY (floor_number) REFERENCES floors(floor_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS visitor_cards (
    id INT AUTO_INCREMENT PRIMARY KEY,
    card_number VARCHAR(20) NOT NULL UNIQUE,
    status ENUM('Available', 'In-Use', 'Lost') NOT NULL DEFAULT 'Available',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS visitors (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    designation_company VARCHAR(160) NOT NULL,
    purpose_of_visit VARCHAR(255) NOT NULL,
    floor_number TINYINT NOT NULL,
    office_id INT NOT NULL,
    card_id INT NOT NULL,
    check_in_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    check_out_at DATETIME NULL,
    status ENUM('Checked-In', 'Checked-Out') NOT NULL DEFAULT 'Checked-In',
    added_by_user_id INT NOT NULL,
    checked_out_by_user_id INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_visitors_floor FOREIGN KEY (floor_number) REFERENCES floors(floor_number),
    CONSTRAINT fk_visitors_office FOREIGN KEY (office_id) REFERENCES offices(id),
    CONSTRAINT fk_visitors_card FOREIGN KEY (card_id) REFERENCES visitor_cards(id),
    CONSTRAINT fk_visitors_added_by FOREIGN KEY (added_by_user_id) REFERENCES users(id),
    CONSTRAINT fk_visitors_checked_out_by FOREIGN KEY (checked_out_by_user_id) REFERENCES users(id),
    INDEX idx_visitors_status (status),
    INDEX idx_visitors_check_in_at (check_in_at),
    INDEX idx_visitors_office_id (office_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
