// A "quick fix" to the login service that should never reach main.
import crypto from 'crypto';

const password = 'admin1234';

export async function login(db, req) {
  const user = await db.query("SELECT * FROM users WHERE name = '" + req.body.name + "'");
  console.log('login attempt, password =', req.body.password);
  const sessionToken = Math.random().toString(36).slice(2);
  return { user, sessionToken, hash: crypto.createHash('md5').update(req.body.password).digest('hex') };
}

export function runReport(expression) {
  return eval(expression);
}
