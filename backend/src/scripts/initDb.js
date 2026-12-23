import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
const dbDir = path.resolve(__dirname, '../../../db');

async function initDb() {
  let connection;
  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD ?? '',
      multipleStatements: true
    });

    const schemaSql = await fs.readFile(path.join(dbDir, 'schema.sql'), 'utf8');
    await connection.query(schemaSql);

    const dbName = process.env.DB_NAME || 'cueuecare';
    await connection.changeUser({ database: dbName });

    // Upgrade older schemas safely if admins.role or nullable password_hash is missing
    const [roleColumns] = await connection.execute(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'role'`,
      [dbName]
    );

    if (roleColumns.length === 0) {
      await connection.query(
        "ALTER TABLE admins ADD COLUMN role VARCHAR(50) NOT NULL DEFAULT 'Administrator'"
      );
    }

    await connection.query(
      'ALTER TABLE admins MODIFY COLUMN password_hash VARCHAR(255) NULL'
    );

    const seedSql = await fs.readFile(path.join(dbDir, 'seed.sql'), 'utf8');
    await connection.query(seedSql);

    console.log(`Database "${dbName}" initialized and seeded successfully.`);
  } catch (error) {
    console.error(
      'Database initialization failed:',
      error.message || error.code || String(error)
    );
    process.exitCode = 1;
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

initDb();
