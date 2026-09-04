const User = require('../models/User');
const Contest = require('../models/Contest');
const NotificationLog = require('../models/NotificationLog');
const { sendContestReminder } = require('../services/mailerService');
const agenda = require('../config/agenda');

const defineReminderJob = () => {
  agenda.define('send-reminder', async (job) => {
    const { contestId, reminderMins } = job.attrs.data;
    
    try {
      console.log(`[ReminderJob] Executing reminder (${reminderMins}m) for contest ${contestId}...`);
      
      const contest = await Contest.findById(contestId);
      if (!contest) {
        console.warn(`[ReminderJob] Contest ${contestId} not found, skipping.`);
        return;
      }

      // Find users following this platform who have email enabled and requested this specific reminder time
      const users = await User.find({
        'notificationPreferences.followedPlatforms': contest.platform,
        'notificationPreferences.channels': 'email',
        'notificationPreferences.reminderTimes': reminderMins
      });

      if (users.length === 0) {
        console.log(`[ReminderJob] No users to notify for contest ${contestId} (${reminderMins}m).`);
        return;
      }

      let sentCount = 0;

      for (const user of users) {
        // Check if we already sent this specific reminder
        const existingLog = await NotificationLog.findOne({
          user: user._id,
          contest: contest._id,
          reminderTime: reminderMins,
          channel: 'email',
        });

        if (!existingLog) {
          // Send the email!
          const success = await sendContestReminder(user, contest, reminderMins);
          
          // Log the result
          await NotificationLog.create({
            user: user._id,
            contest: contest._id,
            channel: 'email',
            reminderTime: reminderMins,
            status: success ? 'sent' : 'failed',
            errorDetail: success ? undefined : 'Mailer service returned false',
          });
          
          if (success) {
            sentCount++;
          }
        }
      }
      
      console.log(`[ReminderJob] Sent ${sentCount} reminders for contest ${contest.name} (${reminderMins}m).`);
      
    } catch (error) {
      console.error('[ReminderJob] Error during execution:', error);
      throw error; // Let agenda know it failed
    }
  });
  
  console.log('[Agenda] Defined "send-reminder" job.');
};

module.exports = defineReminderJob;
