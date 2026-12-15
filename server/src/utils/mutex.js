// Runs jobs with the same key ONE AT A TIME (in memory, no database connection held while waiting).
// Without this, a user who fires 50 parallel requests would make 50 requests sit in the
// database pool waiting for a row lock, starving every other user.
const queues = new Map();

export function runExclusive(key, job) {
  const previous = queues.get(key) ?? Promise.resolve();
  const next = previous.then(job, job);          // start after the previous one finished (success or failure)
  const cleanup = () => { if (queues.get(key) === next) queues.delete(key); };
  queues.set(key, next);
  next.then(cleanup, cleanup);                   // forget the key when idle (no memory growth)
  return next;
}
