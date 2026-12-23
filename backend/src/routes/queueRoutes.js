import { Router } from 'express';
import pool from '../config/db.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';
import { readClinicStatus } from './clinicRoutes.js';

const router = Router();

/**
 * Masks a patient's full name for privacy on public waiting room boards
 * (e.g., "Ananya Sharma" -> "Ananya S.").
 */
export function maskPatientName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Patient';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

router.get('/public', async (req, res) => {
  try {
    const [doctors] = await pool.execute(
      `SELECT id, name, speciality, availability
       FROM doctors
       ORDER BY id`
    );

    const [rows] = await pool.execute(
      `SELECT
        a.id,
        a.token,
        a.doctor_id,
        p.name AS patient_name,
        d.name AS doctor_name,
        d.speciality AS doctor_speciality,
        a.visit_type,
        a.status,
        a.urgent_flag,
        a.appointment_date
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       JOIN doctors d ON a.doctor_id = d.id
       WHERE a.appointment_date = CURDATE()
         AND a.status IN ('Waiting', 'In consultation')
       ORDER BY a.urgent_flag DESC, a.id ASC`
    );

    const queue = rows.map(row => ({
      id: row.id,
      token: row.token,
      doctor_id: row.doctor_id,
      doctor_name: row.doctor_name,
      doctor_speciality: row.doctor_speciality,
      patient_display: maskPatientName(row.patient_name),
      visit_type: row.visit_type,
      status: row.status,
      urgent_flag: Number(row.urgent_flag) === 1
    }));

    const clinicStatus = await readClinicStatus();

    return res.json({
      generatedAt: new Date().toISOString(),
      accepting_appointments: clinicStatus.accepting_appointments,
      doctors,
      queue
    });
  } catch {
    return res.status(500).json({ message: 'Unable to load public queue display' });
  }
});

router.get('/', authenticateToken, authorizeRole('admin', 'doctor'), async (req, res) => {
  try {
    let sql = `
      SELECT
        a.id,
        a.token,
        a.doctor_id,
        p.name AS patient_name,
        p.phone AS patient_phone,
        d.name AS doctor_name,
        a.visit_type,
        a.reason,
        a.status,
        a.urgent_flag,
        a.appointment_date
      FROM appointments a
      JOIN patients p ON a.patient_id = p.id
      JOIN doctors d ON a.doctor_id = d.id
      WHERE a.status != 'Cancelled'
    `;

    const params = [];

    if (req.user.role === 'doctor') {
      sql += ' AND a.doctor_id = ?';
      params.push(req.user.id);
    }

    if (req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)) {
      sql += ' AND a.appointment_date = ?';
      params.push(req.query.date);
    }

    sql += ' ORDER BY a.urgent_flag DESC, a.id ASC';

    const [queue] = await pool.execute(sql, params);
    return res.json(queue);
  } catch {
    return res.status(500).json({ message: 'Unable to fetch queue' });
  }
});

router.post(
  '/doctor/:doctorId/call-next',
  authenticateToken,
  authorizeRole('admin', 'doctor'),
  async (req, res) => {
    const doctorId = Number(req.params.doctorId);

    if (req.user.role === 'doctor' && Number(req.user.id) !== doctorId) {
      return res.status(403).json({
        message: 'You can only advance your own queue'
      });
    }

    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();

      const [activeRows] = await connection.execute(
        `SELECT id, token
         FROM appointments
         WHERE doctor_id = ?
           AND appointment_date = CURDATE()
           AND status = 'In consultation'
         ORDER BY id ASC
         FOR UPDATE`,
        [doctorId]
      );

      let completedToken = null;
      if (activeRows.length > 0) {
        completedToken = activeRows[0].token;
        await connection.execute(
          `UPDATE appointments
           SET status = 'Completed'
           WHERE doctor_id = ?
             AND appointment_date = CURDATE()
             AND status = 'In consultation'`,
          [doctorId]
        );
      }

      const [nextRows] = await connection.execute(
        `SELECT a.id, a.token, p.name AS patient_name
         FROM appointments a
         JOIN patients p ON a.patient_id = p.id
         WHERE a.doctor_id = ?
           AND a.appointment_date = CURDATE()
           AND a.status = 'Waiting'
         ORDER BY a.urgent_flag DESC, a.id ASC
         LIMIT 1
         FOR UPDATE`,
        [doctorId]
      );

      if (nextRows.length === 0) {
        await connection.commit();
        return res.json({
          message: completedToken
            ? `Completed ${completedToken}. No waiting patients remaining.`
            : 'No waiting patients in queue.',
          completedToken,
          calledToken: null
        });
      }

      const nextPatient = nextRows[0];
      await connection.execute(
        `UPDATE appointments SET status = 'In consultation' WHERE id = ?`,
        [nextPatient.id]
      );

      await connection.commit();

      return res.json({
        message: `Called ${nextPatient.token} (${nextPatient.patient_name}) into consultation.`,
        completedToken,
        calledToken: nextPatient.token,
        patientName: nextPatient.patient_name
      });
    } catch (error) {
      if (connection) {
        await connection.rollback();
      }
      return res.status(500).json({
        message: 'Unable to advance queue',
        error: error.message
      });
    } finally {
      if (connection) {
        connection.release();
      }
    }
  }
);

export default router;
