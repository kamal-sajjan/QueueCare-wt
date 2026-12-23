import { Router } from 'express';
import pool from '../config/db.js';

const router = Router();

router.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({
      server: 'Running',
      database: 'Connected'
    });
  } catch (error) {
    return res.status(500).json({
      server: 'Running',
      database: 'Disconnected',
      error: error.message
    });
  }
});

export default router;
