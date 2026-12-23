import { Router } from 'express';
import pool from '../config/db.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';
import { generateNextToken, withBookingLock } from '../utils/tokenGenerator.js';

const router = Router();

const AVERAGE_CONSULTATION_MINUTES = 10;
const ALLOWED_STATUSES = ['Waiting', 'In consultation', 'Completed', 'Cancelled'];

router.post('/', authenticateToken, authorizeRole('patient'), async (req, res) => {
  let connection;

  try {
    const { doctor_id, visit_type, reason, appointment_date } = req.body;
    const patientId = req.user.id;

    if (!doctor_id || !visit_type || !appointment_date) {
      return res.status(400).json({ message: 'Required fields are missing' });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(appointment_date)) {
      return res.status(400).json({
        message: 'Invalid appointment date format. Use YYYY-MM-DD.'
      });
    }

    connection = await pool.getConnection();

    const responsePayload = await withBookingLock(connection, appointment_date, async () => {
      await connection.beginTransaction();

      try {
        const [settings] = await connection.execute(
          'SELECT accepting_appointments FROM clinic_settings WHERE id = 1 FOR UPDATE'
        );

        if (
          settings.length > 0 &&
          Number(settings[0].accepting_appointments) !== 1
        ) {
          await connection.rollback();
          return {
            status: 403,
            body: {
              message:
                'The clinic has stopped taking new appointments. Existing appointments are still running.'
            }
          };
        }

        const [doctors] = await connection.execute(
          'SELECT id, availability FROM doctors WHERE id = ? FOR UPDATE',
          [doctor_id]
        );

        if (doctors.length === 0 || doctors[0].availability !== 'Available') {
          await connection.rollback();
          return { status: 400, body: { message: 'Doctor is not available' } };
        }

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
              message:
                'You already have an active appointment. Complete or cancel it before booking another.'
            }
          };
        }

        const token = await generateNextToken(connection, appointment_date);

        const [result] = await connection.execute(
          `INSERT INTO appointments
           (token, patient_id, doctor_id, visit_type, reason, appointment_date)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [token, patientId, doctor_id, visit_type, reason || '', appointment_date]
        );

        await connection.commit();

        return {
          status: 201,
          body: {
            message: 'Appointment booked successfully',
            appointmentId: result.insertId,
            token
          }
        };
      } catch (innerError) {
        await connection.rollback();
        throw innerError;
      }
    });

    return res.status(responsePayload.status).json(responsePayload.body);
  } catch (error) {
    console.error('APPOINTMENT BOOKING ERROR:', error);
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      message: error.statusCode ? error.message : 'Appointment booking failed',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

router.get('/', authenticateToken, async (req, res) => {
  try {
    let sql = `
      SELECT
        a.id,
        a.token,
        a.patient_id,
        p.name AS patient_name,
        p.phone,
        a.doctor_id,
        d.name AS doctor_name,
        a.visit_type,
        a.reason,
        a.status,
        a.urgent_flag,
        a.appointment_date,
        a.created_at,
        CASE
          WHEN a.status = 'In consultation' THEN 0
          WHEN a.status = 'Waiting' THEN (
            SELECT COUNT(*)
            FROM appointments q
            WHERE q.doctor_id = a.doctor_id
              AND q.appointment_date = a.appointment_date
              AND q.status IN ('Waiting', 'In consultation')
              AND (
                q.urgent_flag > a.urgent_flag
                OR (q.urgent_flag = a.urgent_flag AND q.id < a.id)
              )
          )
          ELSE NULL
        END AS patients_ahead
      FROM appointments a
      JOIN patients p ON a.patient_id = p.id
      JOIN doctors d ON a.doctor_id = d.id
    `;

    const params = [];
    if (req.user.role === 'patient') {
      sql += ' WHERE a.patient_id = ?';
      params.push(req.user.id);
    } else if (req.user.role === 'doctor') {
      sql += ' WHERE a.doctor_id = ?';
      params.push(req.user.id);
    } else if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied' });
    }

    sql += ' ORDER BY a.id DESC';

    const [rows] = await pool.execute(sql, params);
    const appointments = rows.map(row => ({
      ...row,
      patients_ahead: row.patients_ahead !== null ? Number(row.patients_ahead) : null,
      estimated_wait_minutes:
        row.patients_ahead !== null
          ? Number(row.patients_ahead) * AVERAGE_CONSULTATION_MINUTES
          : null
    }));

    return res.json(appointments);
  } catch (error) {
    console.error('GET APPOINTMENTS ERROR:', error);
    return res.status(500).json({ message: 'Unable to fetch appointments' });
  }
});

router.put('/:id/cancel', authenticateToken, authorizeRole('patient'), async (req, res) => {
  try {
    const [result] = await pool.execute(
      `UPDATE appointments
       SET status = 'Cancelled'
       WHERE id = ? AND patient_id = ? AND status = 'Waiting'`,
      [req.params.id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(400).json({
        message: 'Appointment not found or cannot be cancelled'
      });
    }

    return res.json({ message: 'Appointment cancelled successfully' });
  } catch (error) {
    console.error('CANCEL APPOINTMENT ERROR:', error);
    return res.status(500).json({ message: 'Unable to cancel appointment' });
  }
});

router.put(
  '/:id/status',
  authenticateToken,
  authorizeRole('admin', 'doctor'),
  async (req, res) => {
    try {
      const { status } = req.body;

      if (!ALLOWED_STATUSES.includes(status)) {
        return res.status(400).json({ message: 'Invalid status' });
      }

      let sql = 'UPDATE appointments SET status = ? WHERE id = ?';
      const params = [status, req.params.id];

      if (req.user.role === 'doctor') {
        sql += ' AND doctor_id = ?';
        params.push(req.user.id);
      }

      const [result] = await pool.execute(sql, params);

      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Appointment not found' });
      }

      return res.json({ message: 'Queue status updated' });
    } catch (error) {
      console.error('QUEUE STATUS UPDATE ERROR:', error);
      return res.status(500).json({ message: 'Queue update failed' });
    }
  }
);

router.put(
  '/:id/urgent',
  authenticateToken,
  authorizeRole('admin'),
  async (req, res) => {
    try {
      const [result] = await pool.execute(
        'UPDATE appointments SET urgent_flag = NOT urgent_flag WHERE id = ?',
        [req.params.id]
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Appointment not found' });
      }

      return res.json({ message: 'Urgent flag updated successfully' });
    } catch (error) {
      console.error('URGENT FLAG UPDATE ERROR:', error);
      return res.status(500).json({ message: 'Unable to update urgent flag' });
    }
  }
);

export default router;
