import { Router } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';
import { generateNextToken, withBookingLock } from '../utils/tokenGenerator.js';

const router = Router();

router.post(
  '/staff-register',
  authenticateToken,
  authorizeRole('admin'),
  async (req, res) => {
    let connection;

    try {
      const {
        name,
        phone,
        email,
        doctor_id,
        visit_type,
        reason,
        appointment_date,
        urgent_flag
      } = req.body;

      if (!name || !phone || !doctor_id || !visit_type) {
        return res.status(400).json({
          message: 'Name, phone, doctor and visit type are required'
        });
      }

      if (appointment_date && !/^\d{4}-\d{2}-\d{2}$/.test(appointment_date)) {
        return res.status(400).json({
          message: 'Invalid appointment date format. Use YYYY-MM-DD.'
        });
      }

      const trimmedName = String(name).trim();
      const trimmedPhone = String(phone).trim();
      const suppliedEmail = email && String(email).trim()
        ? String(email).trim().toLowerCase()
        : null;

      connection = await pool.getConnection();
      const [dateRows] = await connection.execute(
        "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today"
      );
      const targetDate = appointment_date || dateRows[0].today;

      const responsePayload = await withBookingLock(connection, targetDate, async () => {
        await connection.beginTransaction();

        try {
          const [doctors] = await connection.execute(
            'SELECT id, availability FROM doctors WHERE id = ? FOR UPDATE',
            [doctor_id]
          );

          if (doctors.length === 0 || doctors[0].availability !== 'Available') {
            await connection.rollback();
            return { status: 400, body: { message: 'Selected doctor is not available' } };
          }

          // Check if patient already exists by supplied email or phone
          let existingPatient = null;
          if (suppliedEmail) {
            const [byEmail] = await connection.execute(
              'SELECT id, name, phone, email FROM patients WHERE email = ? LIMIT 1 FOR UPDATE',
              [suppliedEmail]
            );
            if (byEmail.length > 0) {
              existingPatient = byEmail[0];
            }
          }

          if (!existingPatient) {
            const [byPhone] = await connection.execute(
              'SELECT id, name, phone, email FROM patients WHERE phone = ? LIMIT 1 FOR UPDATE',
              [trimmedPhone]
            );
            if (byPhone.length > 0) {
              existingPatient = byPhone[0];
            }
          }

          let patientId;
          let returningPatient = false;

          if (existingPatient) {
            patientId = existingPatient.id;
            returningPatient = true;

            const [activeAppointments] = await connection.execute(
              `SELECT id, token, status
               FROM appointments
               WHERE patient_id = ?
               AND status IN ('Waiting', 'In consultation')
               LIMIT 1
               FOR UPDATE`,
              [patientId]
            );

            if (activeAppointments.length > 0) {
              await connection.rollback();
              return {
                status: 409,
                body: {
                  message: `This patient already has an active appointment (${activeAppointments[0].token}). Complete or cancel it before booking another.`
                }
              };
            }
          } else {
            const patientEmail =
              suppliedEmail ||
              `walkin-${Date.now()}-${Math.floor(Math.random() * 1000)}@cueuecare.local`;
            const temporaryPassword = await bcrypt.hash(
              `patient-${Date.now()}-${Math.random()}`,
              12
            );

            const [patientResult] = await connection.execute(
              `INSERT INTO patients (name, phone, email, password_hash)
               VALUES (?, ?, ?, ?)`,
              [trimmedName, trimmedPhone, patientEmail, temporaryPassword]
            );
            patientId = patientResult.insertId;
          }

          const queueToken = await generateNextToken(connection, targetDate);

          const [appointmentResult] = await connection.execute(
            `INSERT INTO appointments
             (token, patient_id, doctor_id, visit_type, reason, status, urgent_flag, appointment_date)
             VALUES (?, ?, ?, ?, ?, 'Waiting', ?, ?)`,
            [
              queueToken,
              patientId,
              doctor_id,
              visit_type,
              reason ? String(reason).trim() : '',
              urgent_flag ? 1 : 0,
              targetDate
            ]
          );

          await connection.commit();

          return {
            status: 201,
            body: {
              message: returningPatient
                ? 'Returning patient queued successfully'
                : 'Patient registered successfully',
              patientId,
              appointmentId: appointmentResult.insertId,
              token: queueToken,
              returningPatient
            }
          };
        } catch (innerError) {
          await connection.rollback();
          throw innerError;
        }
      });

      return res.status(responsePayload.status).json(responsePayload.body);
    } catch (error) {
      const statusCode = error.statusCode || 500;
      return res.status(statusCode).json({
        message: error.statusCode ? error.message : 'Patient registration failed',
        error: error.message
      });
    } finally {
      if (connection) {
        connection.release();
      }
    }
  }
);

router.get('/', authenticateToken, authorizeRole('admin', 'doctor'), async (req, res) => {
  try {
    const [patients] = await pool.execute(
      `SELECT
        p.id,
        p.name,
        p.phone,
        p.email,
        p.created_at,
        COUNT(a.id) AS total_visits,
        COUNT(CASE WHEN a.status IN ('Waiting', 'In consultation') THEN 1 END) AS active_visits,
        MAX(a.appointment_date) AS last_visit_date
       FROM patients p
       LEFT JOIN appointments a ON a.patient_id = p.id
       GROUP BY p.id, p.name, p.phone, p.email, p.created_at
       ORDER BY p.id DESC`
    );

    const formatted = patients.map(patient => ({
      ...patient,
      total_visits: Number(patient.total_visits || 0),
      active_visits: Number(patient.active_visits || 0)
    }));

    return res.json(formatted);
  } catch {
    return res.status(500).json({ message: 'Unable to fetch patients' });
  }
});

export default router;
