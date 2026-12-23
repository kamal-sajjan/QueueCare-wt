import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

const ROLE_TABLES = {
  patient: 'patients',
  admin: 'admins',
  doctor: 'doctors'
};

router.post('/patient/register', async (req, res) => {
  try {
    const { name, phone, email, password } = req.body;

    if (!name || !phone || !email || !password) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    if (String(password).length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    const [existing] = await pool.execute(
      'SELECT id FROM patients WHERE email = ?',
      [normalizedEmail]
    );

    if (existing.length > 0) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [result] = await pool.execute(
      `INSERT INTO patients (name, phone, email, password_hash)
       VALUES (?, ?, ?, ?)`,
      [String(name).trim(), String(phone).trim(), normalizedEmail, passwordHash]
    );

    return res.status(201).json({
      message: 'Patient registered successfully',
      patientId: result.insertId
    });
  } catch (error) {
    return res.status(500).json({
      message: 'Registration failed',
      error: error.message
    });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password, role } = req.body;

    if (!email || !password || !role) {
      return res.status(400).json({ message: 'Email, password and role are required' });
    }

    const table = ROLE_TABLES[role];
    if (!table) {
      return res.status(400).json({ message: 'Invalid login role' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const [users] = await pool.execute(
      `SELECT * FROM ${table} WHERE email = ?`,
      [normalizedEmail]
    );

    if (users.length === 0 || !users[0].password_hash) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const user = users[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);

    if (!validPassword) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    );

    const responseUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role
    };

    if (role === 'doctor') {
      responseUser.speciality = user.speciality;
      responseUser.availability = user.availability;
    } else if (role === 'patient') {
      responseUser.phone = user.phone;
    } else if (role === 'admin' && user.role) {
      responseUser.roleTitle = user.role;
    }

    return res.json({
      message: 'Login successful',
      token,
      user: responseUser
    });
  } catch (error) {
    return res.status(500).json({
      message: 'Login failed',
      error: error.message
    });
  }
});

router.get('/me', authenticateToken, async (req, res) => {
  try {
    const table = ROLE_TABLES[req.user.role];
    if (!table) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    const columnSet =
      req.user.role === 'doctor'
        ? 'id, name, email, speciality, availability'
        : req.user.role === 'patient'
          ? 'id, name, email, phone'
          : 'id, name, email, role AS roleTitle';

    const [rows] = await pool.execute(
      `SELECT ${columnSet} FROM ${table} WHERE id = ?`,
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.json({
      user: {
        ...rows[0],
        role: req.user.role
      }
    });
  } catch {
    return res.status(500).json({ message: 'Unable to fetch profile' });
  }
});

router.put('/me', authenticateToken, async (req, res) => {
  try {
    const { name, phone, speciality } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Name is required' });
    }

    const trimmedName = String(name).trim();

    if (req.user.role === 'patient') {
      if (!phone || !String(phone).trim()) {
        return res.status(400).json({ message: 'Phone number is required' });
      }
      await pool.execute(
        'UPDATE patients SET name = ?, phone = ? WHERE id = ?',
        [trimmedName, String(phone).trim(), req.user.id]
      );
      return res.json({
        message: 'Profile updated successfully',
        user: { name: trimmedName, phone: String(phone).trim() }
      });
    }

    if (req.user.role === 'doctor') {
      await pool.execute(
        'UPDATE doctors SET name = ?, speciality = COALESCE(?, speciality) WHERE id = ?',
        [trimmedName, speciality ? String(speciality).trim() : null, req.user.id]
      );
      return res.json({
        message: 'Profile updated successfully',
        user: { name: trimmedName, ...(speciality ? { speciality: String(speciality).trim() } : {}) }
      });
    }

    await pool.execute('UPDATE admins SET name = ? WHERE id = ?', [
      trimmedName,
      req.user.id
    ]);
    return res.json({
      message: 'Profile updated successfully',
      user: { name: trimmedName }
    });
  } catch {
    return res.status(500).json({ message: 'Unable to update profile' });
  }
});

export default router;
