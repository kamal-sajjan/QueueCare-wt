import dotenv from 'dotenv';
import { createApp } from './app.js';

dotenv.config();

const PORT = process.env.PORT || 5000;

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is missing in .env');
}

const app = createApp();

app.listen(PORT, () => {
  console.log(`CueueCare backend running at http://localhost:${PORT}`);
});
