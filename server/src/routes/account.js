import { Router } from 'express';
import { randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcrypt';
import { rateLimit } from 'express-rate-limit';
import { config } from '../config/env.js';
import { query, withTransaction } from '../config/db.js';
import { cleanEmail, cleanPassword } from '../utils/validators.js';
import { HttpError, wrap } from '../utils/httpError.js';
import { requireAuth } from '../middleware/auth.js';
const hash = token => createHash('sha256').update(token).digest('hex');
const limit = () => rateLimit({windowMs: 15*60*1000, limit: 5, legacyHeaders:false, standardHeaders:'draft-7', message:{error:'Too many requests. Try again later.'}});
const revoke = (db,id) => db.query("DELETE FROM user_sessions WHERE sess->>'userId' = $1", [String(id)]);
const destroy = req => new Promise((resolve,reject)=>req.session.destroy(err=>err?reject(err):resolve()));
export function accountRoutes() {
 const router=Router();
 router.post('/forgot-password',limit(),wrap(async(req,res)=>{
  const email=cleanEmail(req.body?.email);
  const {BREVO_API_KEY, RESET_FROM_EMAIL, RESET_BASE_URL}=process.env;
if(!BREVO_API_KEY || !RESET_FROM_EMAIL || !RESET_BASE_URL) throw new HttpError(503,'Password recovery is not configured yet');
  const base=new URL(RESET_BASE_URL);
  if(!config.clientOrigins.includes(base.origin) || (config.isProd && base.protocol!=='https:')) throw new HttpError(503,'Password recovery is unavailable');
  const token=randomBytes(32).toString('hex');
  const result=await query(`INSERT INTO password_reset_tokens(user_id,token_hash,expires_at)
   SELECT id,$2,now()+interval '30 minutes' FROM users WHERE lower(email)=$1
   ON CONFLICT(user_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at RETURNING user_id`,[email,hash(token)]);
  if(result.rowCount) {
   const link=new URL('/reset-password',base); link.hash=token;
   try {
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',

    headers: {
      'api-key': BREVO_API_KEY,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },

    body: JSON.stringify({
      sender: {
        name: 'CodeTrail',
        email: RESET_FROM_EMAIL
      },

      to: [
        { email: email }
      ],

      subject: 'Reset your CodeTrail password',

      textContent: `Reset your password within 30 minutes: ${link.href}\nIf you did not request this, ignore this email.`
    }),

    signal: AbortSignal.timeout(10000)
  });

if (!r.ok) {
    const details = await r.json().catch(() => ({}));

    console.error('Brevo error details:', {
        status: r.status,
        code: details.code,
        message: details.message
    });

    throw new Error(`Brevo delivery failed (${r.status})`);
}

} catch (error) {
  console.error('Password reset email delivery failed:', error.message);
}
  }
  res.json({message:'If an account exists, a reset link will be sent.'});
 }));
 router.post('/reset-password',limit(),wrap(async(req,res)=>{
  const {token,password}=req.body||{};
  if(typeof token!=='string'||! /^[a-f0-9]{64}$/.test(token)) throw new HttpError(400,'Invalid or expired reset link');
  const passwordHash=await bcrypt.hash(cleanPassword(password),config.bcryptRounds);
  await withTransaction(async db=>{
   const found=await db.query('SELECT user_id FROM password_reset_tokens WHERE token_hash=$1 AND expires_at>now()',[hash(token)]);
   const id=found.rows[0]?.user_id;
   if(!id) throw new HttpError(400,'Invalid or expired reset link');
   await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[id]);
   const used=await db.query('DELETE FROM password_reset_tokens WHERE token_hash=$1 AND expires_at>now() RETURNING user_id',[hash(token)]);
   if(!used.rowCount) throw new HttpError(400,'Invalid or expired reset link');
   await db.query('UPDATE users SET password_hash=$1 WHERE id=$2',[passwordHash,id]); await revoke(db,id);
  });
  if(req.session?.userId) await destroy(req);
  res.clearCookie('codetrail.sid'); res.json({ok:true});
 }));
 router.delete('/account',requireAuth,limit(),wrap(async(req,res)=>{
  const password=req.body?.password;
  if(typeof password!=='string'||!password||Buffer.byteLength(password)>72) throw new HttpError(400,'Enter your current password');
  await withTransaction(async db=>{
   const id=req.session.userId;
   const {rows}=await db.query('SELECT password_hash,role FROM users WHERE id=$1 FOR UPDATE',[id]);
   if(!rows[0]||!await bcrypt.compare(password,rows[0].password_hash)) throw new HttpError(400,'Incorrect password');
   if(rows[0].role==='admin') throw new HttpError(403,'Administrator accounts cannot be deleted here');
   await revoke(db,id); await db.query('DELETE FROM users WHERE id=$1',[id]);
  });
  await destroy(req); res.clearCookie('codetrail.sid'); res.json({ok:true});
 }));
 return router;
}
