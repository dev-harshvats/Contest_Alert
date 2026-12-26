require('dotenv').config();
const mongoose = require('mongoose');
const agenda = require('./src/config/agenda');
const User = require('./src/models/User');
const Contest = require('./src/models/Contest');
const defineReminderJob = require('./src/jobs/reminderJob');

async function runEndToEndTest() {
  console.log('🔄 Starting Full End-to-End Pipeline Test...');
  
  // 1. Connect to DB
  await mongoose.connect(process.env.MONGO_URI);
  console.log('✅ Connected to MongoDB.');

  // 2. Setup Test User
  const testEmail = process.env.EMAIL_USER;
  let user = await User.findOne({ email: testEmail });
  
  if (!user) {
    user = new User({
      email: testEmail,
      password: 'TestPassword123!',
      notificationPreferences: {
        channels: ['email'],
        followedPlatforms: ['codeforces'],
        reminderTimes: [60]
      }
    });
    console.log(`👤 Created dummy user: ${testEmail}`);
  } else {
    // Ensure preferences are set for the test
    user.notificationPreferences.channels = ['email'];
    if (!user.notificationPreferences.followedPlatforms.includes('codeforces')) {
      user.notificationPreferences.followedPlatforms.push('codeforces');
    }
    if (!user.notificationPreferences.reminderTimes.includes(60)) {
      user.notificationPreferences.reminderTimes.push(60);
    }
    console.log(`👤 Found existing user, updated preferences for test: ${testEmail}`);
  }
  await user.save();

  // 3. Setup Test Contest in Database
  const mockContest = new Contest({
    externalId: 'test_contest_' + Date.now(),
    name: 'End-to-End Pipeline Test Contest',
    platform: 'codeforces',
    startTime: new Date(Date.now() + 60 * 60 * 1000), // starts in exactly 1 hour
    duration: 120, // 2 hours
    url: 'https://codeforces.com',
  });
  await mockContest.save();
  console.log(`🏆 Inserted mock contest into MongoDB: ${mockContest.name}`);

  // 4. Initialize Agenda and define the job handler
  defineReminderJob();
  await agenda.start();
  console.log('✅ Agenda Started.');

  // 5. Schedule the job using Agenda (in 3 seconds)
  // Usually this runs at exactly (startTime - 60 mins), but for testing we run it immediately
  console.log('⏳ Scheduling Agenda job to run in 3 seconds...');
  await agenda.schedule('in 3 seconds', 'send-reminder', {
    contestId: mockContest._id,
    reminderMins: 60 // This will match the user's preference
  });

  // We wait for the job to complete
  console.log('⏳ Waiting for Agenda to pick up the job and send the email...');
  
  // Wait 10 seconds to allow the job to run
  await new Promise(resolve => setTimeout(resolve, 10000));
  
  console.log('🎉 Test sequence finished. Check your terminal output above for [ReminderJob] logs, and check your email inbox!');
  
  // Cleanup
  await Contest.findByIdAndDelete(mockContest._id);
  await mongoose.disconnect();
  process.exit(0);
}

runEndToEndTest().catch(err => {
  console.error('❌ Error during E2E test:', err);
  process.exit(1);
});
