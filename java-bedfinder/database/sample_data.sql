-- BedFinder Demonstration Sample Data (NOT real-time availability)
-- Compatible with SQLite and MySQL after creating schema tables.

INSERT INTO Hospitals (id, name, city, state, area, address, phone, email, hospital_type, facilities_json, is_demo_data, created_at) VALUES
('blr-01', 'Victoria City Medical Centre', 'Bengaluru', 'Karnataka', 'KR Market', 'Fort Road, Near KR Market, Bengaluru 560002', '080-5550-1001', 'victoria.demo@bedfinder.example', 'Government', '["24/7 Emergency","Trauma Unit","Oxygen Pipeline","Diagnostic Lab","Ambulance Bay"]', 1, '2026-12-22T09:00:00Z'),
('blr-02', 'Indiranagar Multi-Specialty Hospital', 'Bengaluru', 'Karnataka', 'Indiranagar', '100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038', '080-5550-1024', 'indiranagar.demo@bedfinder.example', 'Multi-Specialty', '["Cardiac ICU","CT & MRI Scan","24/7 Pharmacy","Surgical Suites","Blood Bank"]', 1, '2026-12-22T09:00:00Z'),
('blr-03', 'Jayanagar Heart & General Hospital', 'Bengaluru', 'Karnataka', 'Jayanagar', '4th Block, 11th Main Road, Jayanagar, Bengaluru 560011', '080-5550-1048', 'jayanagar.demo@bedfinder.example', 'Multi-Specialty', '["Cardiology Care","Ventilator Support","Dialysis Centre","Digital X-Ray"]', 1, '2026-12-22T09:00:00Z'),
('tmk-01', 'Tumakuru District General Hospital', 'Tumakuru', 'Karnataka', 'MG Road', 'B.H. Road, Near Town Hall Circle, Tumakuru 572101', '0816-555-2001', 'tumakuru.district@bedfinder.example', 'Government', '["24/7 Emergency","Maternity Ward","Oxygen Pipeline","Diagnostic Lab"]', 1, '2026-12-22T09:00:00Z'),
('tmk-02', 'Siddaganga Medical & Research Centre', 'Tumakuru', 'Karnataka', 'Batawadi', 'Old NH-4 Service Road, Batawadi, Tumakuru 572103', '0816-555-2019', 'siddaganga.demo@bedfinder.example', 'Teaching Hospital', '["Research ICU","MRI & CT Scan","24/7 Pharmacy","Blood Bank"]', 1, '2026-12-22T09:00:00Z'),
('mys-01', 'KR Heritage General Hospital', 'Mysuru', 'Karnataka', 'Irwin Road', 'Irwin Road, Near City Railway Station, Mysuru 570001', '0821-555-3004', 'kr.demo@bedfinder.example', 'Government', '["24/7 Emergency","General Medicine","Blood Bank","Oxygen Supply"]', 1, '2026-12-22T09:00:00Z'),
('mys-02', 'Bannimantap Teaching Medical Centre', 'Mysuru', 'Karnataka', 'MG Road', 'Agrahara Circle, MG Road, Mysuru 570004', '0821-555-3028', 'bannimantap.demo@bedfinder.example', 'Teaching Hospital', '["Neuro ICU","CT Scan","Surgical Suites","24/7 Lab"]', 1, '2026-12-22T09:00:00Z');

INSERT INTO BedAvailability (hospital_id, general_available, general_total, icu_available, icu_total, emergency_available, emergency_total, last_updated) VALUES
('blr-01', 24, 80, 5, 18, 6, 16, '2026-12-22T09:00:00Z'),
('blr-02', 14, 55, 2, 14, 4, 10, '2026-12-22T09:00:00Z'),
('blr-03', 19, 60, 4, 12, 3, 12, '2026-12-22T09:00:00Z'),
('tmk-01', 22, 70, 4, 14, 6, 14, '2026-12-22T09:00:00Z'),
('tmk-02', 18, 64, 3, 12, 4, 10, '2026-12-22T09:00:00Z'),
('mys-01', 26, 75, 5, 15, 4, 12, '2026-12-22T09:00:00Z'),
('mys-02', 17, 58, 3, 14, 5, 12, '2026-12-22T09:00:00Z');
