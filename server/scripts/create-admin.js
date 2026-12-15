// Creates the FIRST administrator (or promotes an existing account). Run once, from your own terminal.
//   Option 1 (prompts):  npm run create-admin
//   Option 2 (env vars): ADMIN_USERNAME=me ADMIN_EMAIL=me@x.com ADMIN_PASSWORD='Secret123' npm run create-admin
// Public registration can never create an admin; this script is the only way.
import './_env.js';
import readline from 'node:readline';
import { pool } from '../src/config/db.js';
import { createOrPromoteAdmin } from '../src/services/userService.js';
import { cleanUsername, cleanEmail, cleanPassword } from '../src/utils/validators.js';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q, hidden = false) => new Promise((resolve) => {
  if (hidden) rl._writeToOutput = (s) => rl.output.write(s.includes(q) ? s : '*');
  rl.question(q, (a) => { if (hidden) { rl._writeToOutput = (s) => rl.output.write(s); console.log(); } resolve(a); });
});

try {
  const username = cleanUsername(process.env.ADMIN_USERNAME ?? await ask('Admin username: '));
  const email = cleanEmail(process.env.ADMIN_EMAIL ?? await ask('Admin email: '));
  const password = cleanPassword(process.env.ADMIN_PASSWORD ?? await ask('Admin password (hidden): ', true));
  const r = await createOrPromoteAdmin({ username, email, password });
  console.log(r.created ? `Admin "${username}" created.` : `Existing account "${email}" is now an admin (password updated).`);
} catch (err) {
  console.error('Could not create admin:', err.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await pool.end();
}
