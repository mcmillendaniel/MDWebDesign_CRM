import 'dotenv/config';
import express from 'express';
import { router } from './routes.js';
import { SERVER_PORT } from './config.js';

const app = express();
app.use(express.json({ limit: '25mb' })); // import payloads can be large

app.use('/api', router);

app.use((err, req, res, _next) => {
  console.error('[server]', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(SERVER_PORT, () => {
  console.log(`[server] API listening on http://localhost:${SERVER_PORT}`);
});
