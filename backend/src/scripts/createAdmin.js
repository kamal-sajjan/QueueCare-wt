import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';

dotenv.config();

async function createAdmin() {
  try {
    const name = 'CueueCare Admin';
    const email = 'admin@cueuecare.com';
    const password = 'Admin@12345';

    const [existing] = await pool.execute(
      'SELECT id FROM admins WHERE email = ?',
      [email]
    );

    if (existing.length > 0) {
      console.log('Admin account already exists.');
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await pool.execute(
      `INSERT INTO admins (name, email, password_hash, role)
       VALUES (?, ?, ?, 'Administrator')`,
      [name, email, passwordHash]
    );

    console.log('Admin account created successfully!');
    console.log('Email:', email);
    console.log('Password:', password);
  } catch (error) {
    console.error('Error creating admin:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

createAdmin();
