-- CueueCare MySQL Database Schema
-- Compatible with MySQL 5.7+ / 8.0+

CREATE DATABASE IF NOT EXISTS cueuecare
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE cueuecare;

-- Clinic administrators & profile directory
CREATE TABLE IF NOT EXISTS admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'Administrator',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Clinic doctors and availability state
CREATE TABLE IF NOT EXISTS doctors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  speciality VARCHAR(120) NOT NULL,
  availability ENUM('Available', 'On break', 'Unavailable') NOT NULL DEFAULT 'Available',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Registered and walk-in patients
CREATE TABLE IF NOT EXISTS patients (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_patients_phone (phone)
) ENGINE=InnoDB;

-- Clinic appointments & daily queue tokens
CREATE TABLE IF NOT EXISTS appointments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  token VARCHAR(20) NOT NULL,
  patient_id INT NOT NULL,
  doctor_id INT NOT NULL,
  visit_type VARCHAR(100) NOT NULL,
  reason VARCHAR(255) NOT NULL DEFAULT '',
  status ENUM('Waiting', 'In consultation', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Waiting',
  urgent_flag TINYINT(1) NOT NULL DEFAULT 0,
  appointment_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_appointments_patient
    FOREIGN KEY (patient_id) REFERENCES patients(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_appointments_doctor
    FOREIGN KEY (doctor_id) REFERENCES doctors(id)
    ON DELETE RESTRICT,
  UNIQUE KEY uq_appointments_date_token (appointment_date, token),
  INDEX idx_appointments_patient_status (patient_id, status),
  INDEX idx_appointments_doctor_date (doctor_id, appointment_date)
) ENGINE=InnoDB;

-- Clinic-wide operational flags (e.g., pause new patient bookings)
CREATE TABLE IF NOT EXISTS clinic_settings (
  id TINYINT UNSIGNED PRIMARY KEY,
  accepting_appointments TINYINT(1) NOT NULL DEFAULT 1,
  updated_by VARCHAR(150) NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;
