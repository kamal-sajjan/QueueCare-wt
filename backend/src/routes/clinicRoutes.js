import { Router } from 'express';
import pool from '../config/db.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';

const router = Router();

export async function readClinicStatus(executor = pool) {
  const [rows] = await executor.execute(
    `SELECT accepting_appointments, updated_by, updated_at
     FROM clinic_settings
     WHERE id = 1`
  );

  if (rows.length === 0) {
    await executor.execute(
      `INSERT IGNORE INTO clinic_settings (id, accepting_appointments, updated_by)
       VALUES (1, 1, 'System')`
    );
    return {
      accepting_appointments: true,
      updated_by: 'System',
      updated_at: new Date().toISOString()
    };
  }

  return {
    accepting_appointments: Number(rows[0].accepting_appointments) === 1,
    updated_by: rows[0].updated_by || null,
    updated_at: rows[0].updated_at || null
  };
}

router.get('/status', async (req, res) => {
  try {
    const status = await readClinicStatus();
    return res.json(status);
  } catch (error) {
    return res.status(500).json({
      message: 'Unable to fetch clinic status',
      error: error.message
    });
  }
});

router.put(
  '/appointments-status',
  authenticateToken,
  authorizeRole('admin'),
  async (req, res) => {
    try {
      const { accepting_appointments } = req.body;

      if (typeof accepting_appointments !== 'boolean') {
        return res.status(400).json({
          message: 'accepting_appointments boolean is required'
        });
      }

      const flag = accepting_appointments ? 1 : 0;
      const updatedBy = req.user.email || 'Admin';

      await pool.execute(
        `INSERT INTO clinic_settings (id, accepting_appointments, updated_by)
         VALUES (1, ?, ?)
         ON DUPLICATE KEY UPDATE
           accepting_appointments = VALUES(accepting_appointments),
           updated_by = VALUES(updated_by)`,
        [flag, updatedBy]
      );

      const status = await readClinicStatus();
      return res.json({
        message: accepting_appointments
          ? 'Clinic is now accepting new appointments.'
          : 'Stopped taking new appointments. Existing appointments will continue.',
        ...status
      });
    } catch (error) {
      return res.status(500).json({
        message: 'Unable to update clinic appointment status',
        error: error.message
      });
    }
  }
);

export default router;
