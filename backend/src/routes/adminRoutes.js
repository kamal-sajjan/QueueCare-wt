import { Router } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';

const router = Router();

const ALLOWED_ADMIN_ROLES = ['Administrator', 'Reception', 'Queue Supervisor'];

router.get('/', authenticateToken, authorizeRole('admin'), async (req, res) => {
  try {
    const [admins] = await pool.execute(
      `SELECT id, name, email, role, (password_hash IS NOT NULL) AS can_login, created_at
       FROM admins
       ORDER BY id ASC`
    );
    return res.json(admins);
  } catch {
    return res.status(500).json({ message: 'Unable to fetch admin profiles' });
  }
});

router.post('/', authenticateToken, authorizeRole('admin'), async (req, res) => {
  try {
    const { name, email, role = 'Administrator', password } = req.body;

    if (!name || !email) {
      return res.status(400).json({ message: 'Name and email are required' });
    }

    if (!ALLOWED_ADMIN_ROLES.includes(role)) {
      return res.status(400).json({ message: 'Invalid admin role' });
    }

    let passwordHash = null;
    if (password && String(password).trim()) {
      if (String(password).length < 8) {
        return res.status(400).json({
          message: 'Password must be at least 8 characters'
        });
      }
      passwordHash = await bcrypt.hash(password, 12);
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    const [result] = await pool.execute(
      `INSERT INTO admins (name, email, password_hash, role)
       VALUES (?, ?, ?, ?)`,
      [String(name).trim(), normalizedEmail, passwordHash, role]
    );

    return res.status(201).json({
      message: 'Admin profile added successfully',
      id: result.insertId
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Admin email already exists' });
    }
    return res.status(500).json({
      message: 'Unable to add admin profile',
      error: error.message
    });
  }
});

router.put('/:id', authenticateToken, authorizeRole('admin'), async (req, res) => {
  try {
    const { name, role } = req.body;

    if (!name || !role || !ALLOWED_ADMIN_ROLES.includes(role)) {
      return res.status(400).json({ message: 'Valid name and role are required' });
    }

    const [result] = await pool.execute(
      'UPDATE admins SET name = ?, role = ? WHERE id = ?',
      [String(name).trim(), role, req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Admin profile not found' });
    }

    return res.json({ message: 'Admin profile updated successfully' });
  } catch {
    return res.status(500).json({ message: 'Unable to update admin profile' });
  }
});

router.delete('/:id', authenticateToken, authorizeRole('admin'), async (req, res) => {
  try {
    if (Number(req.params.id) === Number(req.user.id)) {
      return res.status(400).json({
        message: 'You cannot remove your own active admin account'
      });
    }

    const [result] = await pool.execute(
      'DELETE FROM admins WHERE id = ?',
      [req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Admin profile not found' });
    }

    return res.json({ message: 'Admin profile removed successfully' });
  } catch {
    return res.status(500).json({ message: 'Unable to remove admin profile' });
  }
});

export default router;
