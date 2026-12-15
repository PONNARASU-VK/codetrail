import { HttpError } from '../utils/httpError.js';
import { config } from '../config/env.js';

export function notFound(req, res, next) {
  next(new HttpError(404, 'Route not found'));
}

// Every error ends up here and becomes a clean JSON response.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, field: err.field });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body is not valid JSON' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body is too large' });
  if (err.code === '23505') return res.status(409).json({ error: 'That record already exists' });
  if (err.code === '23503') return res.status(409).json({ error: 'That record is still referenced elsewhere' });
  console.error(err); // full detail only in the server log, never sent to the browser
  res.status(500).json({ error: config.isProd ? 'Something went wrong' : err.message });
}
