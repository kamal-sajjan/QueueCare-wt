import { Router } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';

const router = Router();

const ALLOWED_AVAILABILITY = ['Available', 'On break', 'Unavailable'];

router.get('/', async (req, res) => {
  try {
    const [doctors] = await pool.execute(
      `SELECT
        d.id,
        d.name,
        d.email,
        d.speciality,
        d.availability,
        COUNT(CASE WHEN a.appointment_date = CURDATE() AND a.status = 'Waiting' THEN 1 END) AS waiting_count,
        COUNT(CASE WHEN a.appointment_date = CURDATE() AND a.status = 'In consultation' THEN 1 END) AS consulting_count,
        MAX(CASE WHEN a.appointment_date = CURDATE() AND a.status = 'In consultation' THEN a.token ELSE NULL END) AS current_token
       FROM doctors d
       LEFT JOIN appointments a ON a.doctor_id = d.id
       GROUP BY d.id, d.name, d.email, d.speciality, d.availability
       ORDER BY d.id`
    );

    const formatted = doctors.map(doc => ({
      ...doc,
      waiting_count: Number(doc.waiting_count || 0),
      consulting_count: Number(doc.consulting_count || 0)
    }));

    return res.json(formatted);
  } catch {
    return res.status(500).json({ message: 'Unable to fetch doctors' });
  }
});

router.post('/', authenticateToken, authorizeRole('admin'), async (req, res) => {
  try {
    const { name, email, password, speciality } = req.body;

    if (!name || !email || !password || !speciality) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    if (String(password).length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const passwordHash = await bcrypt.hash(password, 12);

    const [result] = await pool.execute(
      `INSERT INTO doctors (name, email, password_hash, speciality)
       VALUES (?, ?, ?, ?)`,
      [String(name).trim(), normalizedEmail, passwordHash, String(speciality).trim()]
    );

    return res.status(201).json({
      message: 'Doctor added successfully',
      id: result.insertId
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Doctor email already registered' });
    }
    return res.status(500).json({
      message: 'Unable to add doctor',
      error: error.message
    });
  }
});

router.put('/:id', authenticateToken, authorizeRole('admin'), async (req, res) => {
  try {
    const { name, speciality, availability } = req.body;

    if (!name || !speciality) {
      return res.status(400).json({ message: 'Name and speciality are required' });
    }

    if (availability && !ALLOWED_AVAILABILITY.includes(availability)) {
      return res.status(400).json({ message: 'Invalid availability' });
    }

    const [result] = await pool.execute(
      `UPDATE doctors
       SET name = ?, speciality = ?, availability = COALESCE(?, availability)
       WHERE id = ?`,
      [
        String(name).trim(),
        String(speciality).trim(),
        availability || null,
        req.params.id
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Doctor not found' });
    }

    return res.json({ message: 'Doctor updated successfully' });
  } catch {
    return res.status(500).json({ message: 'Unable to update doctor' });
  }
});

router.put(
  '/:id/availability',
  authenticateToken,
  authorizeRole('admin', 'doctor'),
  async (req, res) => {
    try {
      const { availability } = req.body;

      if (!ALLOWED_AVAILABILITY.includes(availability)) {
        return res.status(400).json({ message: 'Invalid availability' });
      }

      if (req.user.role === 'doctor' && Number(req.user.id) !== Number(req.params.id)) {
        return res.status(403).json({
          message: 'You can only update your own availability'
        });
      }

      const [result] = await pool.execute(
        'UPDATE doctors SET availability = ? WHERE id = ?',
        [availability, req.params.id]
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Doctor not found' });
      }

      return res.json({ message: 'Availability updated' });
    } catch {
      return res.status(500).json({ message: 'Update failed' });
    }
  }
);

router.delete('/:id', authenticateToken, authorizeRole('admin'), async (req, res) => {
  try {
    const [result] = await pool.execute(
      'DELETE FROM doctors WHERE id = ?',
      [req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Doctor not found' });
    }

    return res.json({ message: 'Doctor removed successfully' });
  } catch (error) {
    const statusCode = error.code === 'ER_ROW_IS_REFERENCED_2' ? 409 : 500;
    return res.status(statusCode).json({
      message: 'Unable to remove doctor. They may have existing appointments.',
      error: error.message
    });
  }
});

export default router;
