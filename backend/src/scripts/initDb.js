import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { getDbConfig } from '../config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
const dbDir = path.resolve(__dirname, '../../../db');

function stripDbDirectives(sql) {
  return sql
    .replace(/CREATE\s+DATABASE\s+IF\s+NOT\s+EXISTS\s+`?cueuecare`?[^;]*;/gi, '')
    .replace(/USE\s+`?cueuecare`?\s*;/gi, '');
}

async function initDb() {
  let connection;
  try {
    const dbConfig = getDbConfig();
    const dbName = dbConfig.database;

    connection = await mysql.createConnection({
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      password: dbConfig.password,
      multipleStatements: true
    });

    try {
      await connection.query(
        `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
    } catch (err) {
      if (err.code !== 'ER_DBACCESS_DENIED_ERROR' && err.code !== 'ER_ACCESS_DENIED_ERROR') {
        throw err;
      }
    }

    await connection.changeUser({ database: dbName });

    const schemaSql = stripDbDirectives(
      await fs.readFile(path.join(dbDir, 'schema.sql'), 'utf8')
    );
    await connection.query(schemaSql);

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

    const ifEmptyOnly = process.argv.includes('--if-empty');
    let shouldSeed = true;

    if (ifEmptyOnly) {
      const [rows] = await connection.query('SELECT COUNT(*) AS count FROM admins');
      shouldSeed = Number(rows[0]?.count || 0) === 0;
    }

    if (shouldSeed) {
      const seedSql = stripDbDirectives(
        await fs.readFile(path.join(dbDir, 'seed.sql'), 'utf8')
      );
      await connection.query(seedSql);
      console.log(`Database "${dbName}" initialized and seeded successfully.`);
    } else {
      console.log(`Database "${dbName}" schema verified (seed skipped; data already exists).`);
    }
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
