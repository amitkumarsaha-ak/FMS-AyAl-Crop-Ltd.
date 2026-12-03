-- AYAL Crop Limited - Facility Management System (FMS)
-- Seed Data (PostgreSQL / MySQL compatible)

-- 19 Floors
INSERT INTO floors (floor_number, label, description) VALUES
(1, 'Floor 1', 'Main Lobby & Reception'),
(2, 'Floor 2', 'Operations & Logistics'),
(3, 'Floor 3', 'Supply Chain & Procurement'),
(4, 'Floor 4', 'Agritech & Research'),
(5, 'Floor 5', 'Finance & Accounting'),
(6, 'Floor 6', 'Human Resources'),
(7, 'Floor 7', 'Corporate Legal & Compliance'),
(8, 'Floor 8', 'Commercial Tenant Suites'),
(9, 'Floor 9', 'Commercial Tenant Suites'),
(10, 'Floor 10', 'IT & Digital Systems'),
(11, 'Floor 11', 'Commercial Tenant Suites'),
(12, 'Floor 12', 'Regional Sales & Marketing'),
(13, 'Floor 13', 'Commercial Tenant Suites'),
(14, 'Floor 14', 'Commercial Tenant Suites'),
(15, 'Floor 15', 'Strategic Partnerships'),
(16, 'Floor 16', 'Commercial Tenant Suites'),
(17, 'Floor 17', 'Commercial Tenant Suites'),
(18, 'Floor 18', 'Boardrooms & Conference Center'),
(19, 'Floor 19', 'Executive Suite & AYAL HQ');

-- Sample Offices
INSERT INTO offices (floor_number, company_name, contact_person, contact_phone, suite_number, status) VALUES
(1, 'AYAL Reception & Security Desk', 'Tariq Mahmood', '+880-1711-000101', '101', 'Active'),
(2, 'AYAL Crop Operations Division', 'Nusrat Jahan', '+880-1711-000201', '201A', 'Active'),
(3, 'GreenHarvest Agro Supply Ltd.', 'Kamrul Hasan', '+880-1711-000302', '302', 'Active'),
(5, 'AYAL Finance & Treasury', 'Farhana Rahman', '+880-1711-000501', '501', 'Active'),
(7, 'LexCorp Corporate Advisors', 'Barrister Rafiqul Islam', '+880-1711-000704', '704', 'Active'),
(10, 'AYAL Digital & Cloud Systems', 'Tanvir Ahmed', '+880-1711-001001', '1001', 'Active'),
(12, 'Meridian Trade & Exports', 'Sadia Afrin', '+880-1711-001203', '1203', 'Active'),
(15, 'Verdant Biotech Partners', 'Dr. Ashraful Alam', '+880-1711-001502', '1502', 'Active'),
(18, 'AYAL Executive Conference Center', 'Mahbubur Rahman', '+880-1711-001801', '1801', 'Active'),
(19, 'AYAL Crop Limited - Executive HQ', 'Zahirul Islam', '+880-1711-001901', '1901', 'Active');
