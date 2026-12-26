const { test } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const User = require('../src/models/User');
const Contest = require('../src/models/Contest');
const Log = require('../src/models/NotificationLog');
const { syncUserPlatforms } = require('../src/services/sync/syncService');
const { generateAccessToken, generateRefreshToken } = require('../src/utils/generateTokens');

test('JWT access and refresh lifetimes', () => {
  process.env.JWT_SECRET = 'test-only-access';
  process.env.JWT_REFRESH_SECRET = 'test-only-refresh';
  const access = jwt.verify(generateAccessToken('fixture'), process.env.JWT_SECRET);
  const refresh = jwt.verify(generateRefreshToken('fixture'), process.env.JWT_REFRESH_SECRET);
  assert.equal(access.exp - access.iat, 900);
  assert.equal(refresh.exp - refresh.iat, 604800);
});

test('two workers, replay and stale schedules produce one email per interval', async t => {
  assert.ok(Log.schema.indexes().some(([fields, options]) => options.unique &&
    Object.keys(fields).join() === 'user,contest,reminderTime,channel'));
  process.env.EMAIL_USER = 'test@example.org';
  process.env.EMAIL_APP_PASSWORD = 'test-only';
  const sendMail = t.mock.fn(async () => {});
  t.mock.method(nodemailer, 'createTransport', () => ({ sendMail }));
  let run;
  require('../src/jobs/reminderJob')({ define(name, handler) { run = handler; } });
  const contest = new Contest({ platform: 'codeforces', startTime: Date.now() + 86400000 });
  const user = new User({ email: 'user@example.org' });
  t.mock.method(Contest, 'findById', async () => contest);
  t.mock.method(User, 'find', async filter => {
    assert.equal(filter['notificationPreferences.channels'], 'email');
    assert.equal(filter['notificationPreferences.followedPlatforms'], 'codeforces');
    return [user];
  });
  const claims = new Map();
  t.mock.method(Log, 'create', async data => {
    const key = data.reminderTime;
    if (claims.has(key)) throw Object.assign(new Error('duplicate'), { code: 11000 });
    assert.equal(data.status, 'sending');
    const claim = new Log(data);
    await Promise.resolve().then(() => claim.validate());
    if (claims.has(key)) throw Object.assign(new Error('duplicate'), { code: 11000 });
    claims.set(key, claim);
    claim.save = async () => claim.validate();
    return claim;
  });
  for (const reminderMins of [60, 180, 1440]) {
    const data = { contestId: contest._id, reminderMins, startTime: contest.startTime };
    const job = { attrs: { data } };
    await Promise.all([run(job), run(job)]);
    await run(job);
    assert.equal(claims.get(reminderMins).status, 'sent');
  }
  claims.clear();
  await run({ attrs: { data: { startTime: new Date(1), reminderMins: 60 } } });
  assert.equal(sendMail.mock.callCount(), 3);
});

test('both ratings survive a provider failure and profile reload', async t => {
  const user = new User({ platformHandles: { codeforces: 'a', leetcode: 'b' } });
  const get = t.mock.method(axios, 'get', async url => ({
    data: { status: 'OK', result: url.includes('user.info') ? [{ rating: 1710 }] : [] },
  }));
  t.mock.method(axios, 'post', async () => ({
    data: { data: { matchedUser: {}, userContestRanking: { rating: 1900 } } },
  }));
  await syncUserPlatforms(user);
  const first = user.platformStats.codeforces.lastSyncedAt;
  get.mock.mockImplementation(async () => ({ data: { status: 'FAILED' } }));
  await syncUserPlatforms(user);
  t.mock.method(User, 'findById', async () => User.hydrate(user.toObject()));
  let profile;
  await require('../src/controllers/authController').getUserProfile({ user }, {
    json(data) { profile = data; },
  });
  assert.equal(profile.platformStats.codeforces.rating, 1710);
  assert.deepEqual(profile.platformStats.codeforces.lastSyncedAt, first);
  assert.ok(profile.platformStats.codeforces.error);
  assert.equal(profile.platformStats.leetcode.rating, 1900);
});

test('exactly nine application routes', () => {
  const routes = ['auth', 'contest', 'user'].flatMap(group =>
    require('../src/routes/' + group + 'Routes').stack.map(({ route }) =>
      Object.keys(route.methods)[0] + ' ' + group + route.path));
  assert.deepEqual(routes.sort(), [
    'post auth/register', 'post auth/login', 'post auth/refresh', 'post auth/logout',
    'get auth/me', 'get contest/', 'put user/preferences', 'put user/handles',
    'post user/sync-stats',
  ].sort());
});
