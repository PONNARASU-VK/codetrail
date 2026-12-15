// Imported FIRST by every script: scripts only need DATABASE_URL, not a session secret.
process.env.SESSION_SECRET ??= 'scripts-do-not-use-sessions-0123456789abcdef';
