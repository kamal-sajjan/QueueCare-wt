-- CueueCare Demo Seed Data
-- Demo Login Accounts:
--   Admin   : admin@cueuecare.com / Admin@12345
--   Doctor  : asha.rao@cueuecare.com / Doctor@12345
--   Patient : patient@cueuecare.com / Patient@12345

USE cueuecare;

-- 0. Seed Clinic Settings (open for appointments by default)
INSERT IGNORE INTO clinic_settings (id, accepting_appointments, updated_by)
VALUES (1, 1, 'System');

-- 1. Seed Admins (Administrator, Reception, Queue Supervisor)
INSERT IGNORE INTO admins (name, email, password_hash, role)
VALUES
  (
    'CueueCare Admin',
    'admin@cueuecare.com',
    '$2b$12$45SaUC0nJ3sKaYeBxoRKgevFMO5Fj0FbuTyWksfWjBwTwEEsQ2VgW',
    'Administrator'
  ),
  (
    'Priya Nair',
    'priya.reception@cueuecare.com',
    '$2b$12$45SaUC0nJ3sKaYeBxoRKgevFMO5Fj0FbuTyWksfWjBwTwEEsQ2VgW',
    'Reception'
  ),
  (
    'Rohan Mehta',
    'rohan.supervisor@cueuecare.com',
    '$2b$12$45SaUC0nJ3sKaYeBxoRKgevFMO5Fj0FbuTyWksfWjBwTwEEsQ2VgW',
    'Queue Supervisor'
  );

-- 2. Seed Doctors (Password: Doctor@12345)
INSERT IGNORE INTO doctors (name, email, password_hash, speciality, availability)
VALUES
  (
    'Dr. Asha Rao',
    'asha.rao@cueuecare.com',
    '$2b$12$rI9BnbZQ.3cW2eQgyb5DseNfBA4N2/bLLYKBlstNy5AnQ6yPcgBWG',
    'General Physician',
    'Available'
  ),
  (
    'Dr. Vikram Shah',
    'vikram.shah@cueuecare.com',
    '$2b$12$rI9BnbZQ.3cW2eQgyb5DseNfBA4N2/bLLYKBlstNy5AnQ6yPcgBWG',
    'Paediatrician',
    'Available'
  ),
  (
    'Dr. Neha Kulkarni',
    'neha.kulkarni@cueuecare.com',
    '$2b$12$rI9BnbZQ.3cW2eQgyb5DseNfBA4N2/bLLYKBlstNy5AnQ6yPcgBWG',
    'Dermatologist',
    'On break'
  ),
  (
    'Dr. Karthik Menon',
    'karthik.menon@cueuecare.com',
    '$2b$12$rI9BnbZQ.3cW2eQgyb5DseNfBA4N2/bLLYKBlstNy5AnQ6yPcgBWG',
    'Orthopaedics',
    'Available'
  );

-- 3. Seed Patients (Password: Patient@12345)
INSERT IGNORE INTO patients (name, phone, email, password_hash)
VALUES
  (
    'Ananya Sharma',
    '+91 98765 43210',
    'patient@cueuecare.com',
    '$2b$12$giHS2yPNMXHEyQ7OGPsFJ.8dBJYmKHn2MhlYLeZksjmaHNi4YeeZu'
  ),
  (
    'Rahul Verma',
    '+91 98765 43211',
    'rahul.verma@cueuecare.com',
    '$2b$12$giHS2yPNMXHEyQ7OGPsFJ.8dBJYmKHn2MhlYLeZksjmaHNi4YeeZu'
  ),
  (
    'Meera Iyer',
    '+91 98765 43212',
    'meera.iyer@cueuecare.com',
    '$2b$12$giHS2yPNMXHEyQ7OGPsFJ.8dBJYmKHn2MhlYLeZksjmaHNi4YeeZu'
  ),
  (
    'Arjun Patel',
    '+91 98765 43213',
    'arjun.patel@cueuecare.com',
    '$2b$12$giHS2yPNMXHEyQ7OGPsFJ.8dBJYmKHn2MhlYLeZksjmaHNi4YeeZu'
  ),
  (
    'Sneha Reddy',
    '+91 98765 43214',
    'sneha.reddy@cueuecare.com',
    '$2b$12$giHS2yPNMXHEyQ7OGPsFJ.8dBJYmKHn2MhlYLeZksjmaHNi4YeeZu'
  ),
  (
    'Kabir Joshi',
    '+91 98765 43215',
    'kabir.joshi@cueuecare.com',
    '$2b$12$giHS2yPNMXHEyQ7OGPsFJ.8dBJYmKHn2MhlYLeZksjmaHNi4YeeZu'
  );

-- 4. Seed Historical & Today's Demo Appointments (idempotent per patient + date)
INSERT INTO appointments (token, patient_id, doctor_id, visit_type, reason, status, urgent_flag, appointment_date)
SELECT
  CONCAT('Q', LPAD(t.next_num, 3, '0')),
  p.id, d.id, 'General Consultation', 'Routine checkup', 'Cancelled', 0, DATE_SUB(CURDATE(), INTERVAL 7 DAY)
FROM patients p
JOIN doctors d ON d.email = 'vikram.shah@cueuecare.com'
CROSS JOIN (
  SELECT COALESCE(MAX(CAST(SUBSTRING(token, 2) AS UNSIGNED)), 0) + 1 AS next_num
  FROM appointments
  WHERE appointment_date = DATE_SUB(CURDATE(), INTERVAL 7 DAY)
) t
WHERE p.email = 'patient@cueuecare.com'
  AND NOT EXISTS (
    SELECT 1 FROM appointments a WHERE a.appointment_date = DATE_SUB(CURDATE(), INTERVAL 7 DAY) AND a.patient_id = p.id
  );

INSERT INTO appointments (token, patient_id, doctor_id, visit_type, reason, status, urgent_flag, appointment_date)
SELECT
  CONCAT('Q', LPAD(t.next_num, 3, '0')),
  p.id, d.id, 'Follow-up', 'Lab review', 'Completed', 0, DATE_SUB(CURDATE(), INTERVAL 3 DAY)
FROM patients p
JOIN doctors d ON d.email = 'asha.rao@cueuecare.com'
CROSS JOIN (
  SELECT COALESCE(MAX(CAST(SUBSTRING(token, 2) AS UNSIGNED)), 0) + 1 AS next_num
  FROM appointments
  WHERE appointment_date = DATE_SUB(CURDATE(), INTERVAL 3 DAY)
) t
WHERE p.email = 'patient@cueuecare.com'
  AND NOT EXISTS (
    SELECT 1 FROM appointments a WHERE a.appointment_date = DATE_SUB(CURDATE(), INTERVAL 3 DAY) AND a.patient_id = p.id
  );

INSERT INTO appointments (token, patient_id, doctor_id, visit_type, reason, status, urgent_flag, appointment_date)
SELECT
  CONCAT('Q', LPAD(t.next_num, 3, '0')),
  p.id, d.id, 'General Consultation', 'Fever and cough', 'In consultation', 0, CURDATE()
FROM patients p
JOIN doctors d ON d.email = 'asha.rao@cueuecare.com'
CROSS JOIN (
  SELECT COALESCE(MAX(CAST(SUBSTRING(token, 2) AS UNSIGNED)), 0) + 1 AS next_num
  FROM appointments
  WHERE appointment_date = CURDATE()
) t
WHERE p.email = 'rahul.verma@cueuecare.com'
  AND NOT EXISTS (
    SELECT 1 FROM appointments a WHERE a.appointment_date = CURDATE() AND a.patient_id = p.id
  );

INSERT INTO appointments (token, patient_id, doctor_id, visit_type, reason, status, urgent_flag, appointment_date)
SELECT
  CONCAT('Q', LPAD(t.next_num, 3, '0')),
  p.id, d.id, 'Follow-up', 'High blood pressure check', 'Waiting', 1, CURDATE()
FROM patients p
JOIN doctors d ON d.email = 'asha.rao@cueuecare.com'
CROSS JOIN (
  SELECT COALESCE(MAX(CAST(SUBSTRING(token, 2) AS UNSIGNED)), 0) + 1 AS next_num
  FROM appointments
  WHERE appointment_date = CURDATE()
) t
WHERE p.email = 'meera.iyer@cueuecare.com'
  AND NOT EXISTS (
    SELECT 1 FROM appointments a WHERE a.appointment_date = CURDATE() AND a.patient_id = p.id
  );

INSERT INTO appointments (token, patient_id, doctor_id, visit_type, reason, status, urgent_flag, appointment_date)
SELECT
  CONCAT('Q', LPAD(t.next_num, 3, '0')),
  p.id, d.id, 'General Consultation', 'Seasonal allergy check', 'Waiting', 0, CURDATE()
FROM patients p
JOIN doctors d ON d.email = 'asha.rao@cueuecare.com'
CROSS JOIN (
  SELECT COALESCE(MAX(CAST(SUBSTRING(token, 2) AS UNSIGNED)), 0) + 1 AS next_num
  FROM appointments
  WHERE appointment_date = CURDATE()
) t
WHERE p.email = 'patient@cueuecare.com'
  AND NOT EXISTS (
    SELECT 1 FROM appointments a WHERE a.appointment_date = CURDATE() AND a.patient_id = p.id
  );

INSERT INTO appointments (token, patient_id, doctor_id, visit_type, reason, status, urgent_flag, appointment_date)
SELECT
  CONCAT('Q', LPAD(t.next_num, 3, '0')),
  p.id, d.id, 'Vaccination', 'Annual flu shot', 'Waiting', 0, CURDATE()
FROM patients p
JOIN doctors d ON d.email = 'vikram.shah@cueuecare.com'
CROSS JOIN (
  SELECT COALESCE(MAX(CAST(SUBSTRING(token, 2) AS UNSIGNED)), 0) + 1 AS next_num
  FROM appointments
  WHERE appointment_date = CURDATE()
) t
WHERE p.email = 'arjun.patel@cueuecare.com'
  AND NOT EXISTS (
    SELECT 1 FROM appointments a WHERE a.appointment_date = CURDATE() AND a.patient_id = p.id
  );

INSERT INTO appointments (token, patient_id, doctor_id, visit_type, reason, status, urgent_flag, appointment_date)
SELECT
  CONCAT('Q', LPAD(t.next_num, 3, '0')),
  p.id, d.id, 'Follow-up', 'Growth checkup', 'Completed', 0, CURDATE()
FROM patients p
JOIN doctors d ON d.email = 'vikram.shah@cueuecare.com'
CROSS JOIN (
  SELECT COALESCE(MAX(CAST(SUBSTRING(token, 2) AS UNSIGNED)), 0) + 1 AS next_num
  FROM appointments
  WHERE appointment_date = CURDATE()
) t
WHERE p.email = 'sneha.reddy@cueuecare.com'
  AND NOT EXISTS (
    SELECT 1 FROM appointments a WHERE a.appointment_date = CURDATE() AND a.patient_id = p.id
  );

INSERT INTO appointments (token, patient_id, doctor_id, visit_type, reason, status, urgent_flag, appointment_date)
SELECT
  CONCAT('Q', LPAD(t.next_num, 3, '0')),
  p.id, d.id, 'Other', 'Knee sprain assessment', 'Waiting', 0, CURDATE()
FROM patients p
JOIN doctors d ON d.email = 'karthik.menon@cueuecare.com'
CROSS JOIN (
  SELECT COALESCE(MAX(CAST(SUBSTRING(token, 2) AS UNSIGNED)), 0) + 1 AS next_num
  FROM appointments
  WHERE appointment_date = CURDATE()
) t
WHERE p.email = 'kabir.joshi@cueuecare.com'
  AND NOT EXISTS (
    SELECT 1 FROM appointments a WHERE a.appointment_date = CURDATE() AND a.patient_id = p.id
  );
