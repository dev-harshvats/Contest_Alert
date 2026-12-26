const User = require('../models/User');
const Contest = require('../models/Contest');
const NotificationLog = require('../models/NotificationLog');
const { sendContestReminder } = require('../services/mailerService');

async function runReminder(job) {
  const { contestId, reminderMins, startTime } = job.attrs.data;
  const contest = await Contest.findById(contestId);
  if (!contest || contest.startTime <= Date.now()) return;
  // Ignore a job already picked up before a contest was rescheduled.
  if (startTime && new Date(startTime).getTime() !== contest.startTime.getTime()) return;

  const users = await User.find({
    'notificationPreferences.followedPlatforms': contest.platform,
    'notificationPreferences.channels': 'email',
    'notificationPreferences.reminderTimes': reminderMins,
  });

  for (const user of users) {
    if (contest.startTime <= Date.now()) break;
    let claim;
    try {
      // The compound unique index elects one sender even across workers.
      claim = await NotificationLog.create({
        user: user._id, contest: contest._id, channel: 'email',
        reminderTime: reminderMins, status: 'sending',
      });
    } catch (error) {
      if (error.code === 11000) continue;
      throw error;
    }

    // A crash after SMTP acceptance leaves a claim. Never blindly resend it.
    const sent = await sendContestReminder(user, contest, reminderMins);
    claim.status = sent ? 'sent' : 'failed';
    if (!sent) claim.errorDetail = 'Email delivery was not confirmed';
    await claim.save();
  }
}

module.exports = (agenda = require('../config/agenda')) => {
  agenda.define('send-reminder', runReminder);
};
