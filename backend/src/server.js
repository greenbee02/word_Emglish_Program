import http from 'node:http';
import { createRequestHandler, parseAllowedOrigins } from './app.js';
import { createPool, getState, initializeDatabase, putState } from './database.js';
import { createAuthenticator } from './auth.js';
import { createAiGrader } from './ai-grade.js';
import { createAiExampleGenerator } from './ai-example.js';
import { createAiCoach } from './ai-coach.js';
import { createAiProgressAnalysis } from './ai-progress.js';
import { createSchoolAiClient } from './school-ai.js';

const port = Number(process.env.PORT || 3000);
const authenticate = createAuthenticator({ url: process.env.SUPABASE_URL, publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY });
const allowedOrigins = parseAllowedOrigins(process.env.FRONTEND_ORIGIN);
if (!allowedOrigins.length) throw new Error('FRONTEND_ORIGIN is required');
const pool = createPool();
if (process.env.AUTO_MIGRATE === 'true') await initializeDatabase(pool);
await pool.query('SELECT user_id FROM public.user_state LIMIT 0');
const completeJson = createSchoolAiClient({
  apiUrl: process.env.AI_API_URL,
  apiKey: process.env.AI_API_KEY,
  apiKeyHeader: process.env.AI_API_KEY_HEADER?.trim() || undefined,
});

const server = http.createServer(createRequestHandler({
  pool,
  getState,
  putState,
  authenticate,
  gradeAnswer: createAiGrader(completeJson),
  generateExample: createAiExampleGenerator(completeJson),
  explainReview: createAiCoach(completeJson),
  analyzeProgress: createAiProgressAnalysis(completeJson),
  allowedOrigins,
}));

server.listen(port, '0.0.0.0', () => console.log(`Word Garden API listening on port ${port}`));

async function shutdown(signal) {
  console.log(`${signal} received; shutting down`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
