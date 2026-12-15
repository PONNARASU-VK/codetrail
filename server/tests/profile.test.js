import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client, makeUser, resetDb, startServer, shutdown, closePoolWhenDone } from './helpers.js';

closePoolWhenDone();

describe('profiles, privacy and the LeetCode link', () => {
  let server; let alice; let bob; const anon = () => new Client(server.base);
  before(async () => {
    await resetDb(); server = await startServer();
    alice = await makeUser(server.base, 'alice'); bob = await makeUser(server.base, 'bob');
  });
  after(() => shutdown(server));

  it('profiles are private by default (404, same as a missing user)', async () => {
    assert.equal((await anon().get('/api/users/alice')).status, 404);
    assert.equal((await bob.get('/api/users/alice')).status, 404);
    assert.equal((await anon().get('/api/users/nobody')).status, 404);
    const me = await alice.get('/api/users/alice');                 // the owner may preview
    assert.equal(me.status, 200); assert.equal(me.data.isOwner, true); assert.equal(me.data.isPublic, false);
  });

  it('public profile never exposes email, hash, role or settings', async () => {
    assert.equal((await alice.patch('/api/profile/me', { isProfilePublic: true, bio: 'Hello DSA' })).status, 200);
    const r = await anon().get('/api/users/ALICE');                 // case-insensitive
    assert.equal(r.status, 200);
    assert.equal(r.data.user.username, 'alice');
    assert.equal(r.data.user.bio, 'Hello DSA');
    for (const secret of ['alice@test.dev', 'password', 'passwordhash', 'password_hash', '$2b$', '"role"', '"email"']) {
      assert.ok(!r.raw.toLowerCase().includes(secret.toLowerCase()), `leaked: ${secret}`);
    }
    assert.equal(r.data.leetcodeUrl, null);
  });

  it('LeetCode link: add, edit, hide/show publicly, remove', async () => {
    const put = await alice.put('/api/profile/me/leetcode', { url: 'https://leetcode.com/u/alice_codes' });
    assert.equal(put.status, 200); assert.equal(put.data.leetcodeUrl, 'https://leetcode.com/u/alice_codes/');
    assert.equal((await alice.get('/api/profile/me')).data.settings.leetcodeUrl, 'https://leetcode.com/u/alice_codes/'); // visible to owner
    assert.equal((await anon().get('/api/users/alice')).data.leetcodeUrl, null);  // saved but NOT shared yet
    await alice.patch('/api/profile/me', { showLeetcodePublicly: true });
    assert.equal((await anon().get('/api/users/alice')).data.leetcodeUrl, 'https://leetcode.com/u/alice_codes/');
    await alice.put('/api/profile/me/leetcode', { url: 'https://leetcode.com/alice2' });   // edit
    assert.equal((await anon().get('/api/users/alice')).data.leetcodeUrl, 'https://leetcode.com/u/alice2/');
    await alice.patch('/api/profile/me', { isProfilePublic: false });     // making profile private hides everything
    assert.equal((await anon().get('/api/users/alice')).status, 404);
    await alice.patch('/api/profile/me', { isProfilePublic: true });
    assert.equal((await alice.del('/api/profile/me/leetcode')).status, 200);   // remove
    assert.equal((await anon().get('/api/users/alice')).data.leetcodeUrl, null);
    assert.equal((await alice.get('/api/profile/me')).data.settings.leetcodeUrl, null);
  });

  it('LeetCode URL validation accepts real profile links and rejects everything else', async () => {
    const good = {
      'https://leetcode.com/u/john/': 'https://leetcode.com/u/john/',
      'https://leetcode.com/john': 'https://leetcode.com/u/john/',
      'https://www.leetcode.com/u/john?tab=badges#x': 'https://leetcode.com/u/john/',
      '  https://leetcode.com/u/john_doe-1.2  ': 'https://leetcode.com/u/john_doe-1.2/',
    };
    for (const [input, expected] of Object.entries(good)) {
      const r = await bob.put('/api/profile/me/leetcode', { url: input });
      assert.equal(r.status, 200, input); assert.equal(r.data.leetcodeUrl, expected);
    }
    const bad = [
      'http://leetcode.com/u/john', 'javascript:alert(1)', 'data:text/html,hi', 'ftp://leetcode.com/u/john',
      'https://evil.com/u/john', 'https://leetcode.com.evil.com/u/john', 'https://leetcode.com@evil.com/u/john',
      'https://user:pw@leetcode.com/u/john', 'https://leetcode.com/problems/two-sum/', 'https://leetcode.com/',
      'https://leetcode.com/u/', 'https://leetcode.com/u/a/b', 'https://leetcode.com/u/<script>', 'https://leetcode.com/u/' + 'x'.repeat(41),
      'not a url', '', '   ', null, 123, { url: 'x' },
    ];
    for (const url of bad) {
      const r = await bob.put('/api/profile/me/leetcode', { url });
      assert.equal(r.status, 400, `should reject ${JSON.stringify(url)}`);
    }
  });

  it('profile edits are validated and only affect the logged-in user', async () => {
    assert.equal((await alice.patch('/api/profile/me', { bio: 'x'.repeat(281) })).status, 400);
    assert.equal((await alice.patch('/api/profile/me', { avatarKey: 'https://evil.com/x.png' })).status, 400);
    assert.equal((await alice.patch('/api/profile/me', { avatarKey: 'avatar-5' })).status, 200);
    assert.equal((await alice.patch('/api/profile/me', { isProfilePublic: 'yes' })).status, 400);
    assert.equal((await alice.patch('/api/profile/me', {})).status, 400);
    // role / email / username cannot be changed through this endpoint
    await bob.patch('/api/profile/me', { bio: 'bob bio', role: 'admin', username: 'hacked', email: 'x@y.zz' });
    const me = (await bob.get('/api/profile/me')).data.user;
    assert.equal(me.role, 'user'); assert.equal(me.username, 'bob'); assert.equal(me.email, 'bob@test.dev'); assert.equal(me.bio, 'bob bio');
    assert.equal((await anon().put('/api/profile/me/leetcode', { url: 'https://leetcode.com/u/x' })).status, 401);
  });

  it('public profile shows stats and badges for public users', async () => {
    const r = await anon().get('/api/users/alice');
    assert.ok(Array.isArray(r.data.stats.achievements) && r.data.stats.achievements.length === 8);
    assert.equal(r.data.stats.solved, 0);
  });
});
