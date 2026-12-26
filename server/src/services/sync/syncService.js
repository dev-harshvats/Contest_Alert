const { syncCodeforces } = require('./codeforcesSync');
const { syncLeetCode } = require('./leetcodeSync');

async function syncUserPlatforms(user) {
  for (const [platform, fetchStats] of Object.entries({
    codeforces: syncCodeforces, leetcode: syncLeetCode,
  })) {
    const handle = user.platformHandles[platform];
    if (!handle) continue;
    const result = await fetchStats(handle);
    if (result.error) {
      // Keep the rating and timestamp from the last successful sync.
      user.set(`platformStats.${platform}.error`, result.error);
    } else {
      user.platformStats[platform] = { ...result, lastSyncedAt: new Date() };
    }
  }
  return user.platformStats;
}

module.exports = { syncUserPlatforms };
