import {before,after,it} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {Client,makeUser,resetDb,startServer,sql,PASSWORD,closePoolWhenDone} from './helpers.js';
closePoolWhenDone();let server;
before(async()=>{await resetDb();server=await startServer();});after(()=>server.close());
it('resets a password once and revokes previous sessions',async()=>{
 const user=await makeUser(server.base,'recovery_test');const token=randomBytes(32).toString('hex');
 await sql("INSERT INTO password_reset_tokens VALUES($1,$2,now()+interval '5 minutes')",[user.user.id,createHash('sha256').update(token).digest('hex')]);
 const guest=new Client(server.base);assert.equal((await guest.post('/api/auth/reset-password',{token,password:'NewPassword2'})).status,200);
 assert.equal((await user.get('/api/auth/me')).data.user,null);
 assert.equal((await guest.post('/api/auth/reset-password',{token,password:'NewPassword3'})).status,400);
 assert.equal((await guest.post('/api/auth/login',{identifier:'recovery_test',password:'NewPassword2'})).status,200);
});
it('deletes only the authenticated account with correct password',async()=>{
 const a=await makeUser(server.base,'delete_test'), b=await makeUser(server.base,'keep_test');
 assert.equal((await a.request('DELETE','/api/auth/account',{password:'Wrong123'})).status,400);
 assert.equal((await a.request('DELETE','/api/auth/account',{password:PASSWORD})).status,200);
 assert.equal((await a.get('/api/auth/me')).data.user,null);
 assert.equal((await b.get('/api/auth/me')).data.user.id,b.user.id);
});
