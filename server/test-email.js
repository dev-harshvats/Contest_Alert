require('dotenv').config();
const { sendContestReminder } = require('./src/services/mailerService');

async function testMail() {
  console.log('Testing Mailer Service Pipeline...');

  const mockUser = {
    email: process.env.EMAIL_USER, // send to yourself
    timezone: 'Asia/Kolkata',
  };

  const mockContest = {
    name: 'Demo Contest (Testing Event-Driven Pipeline)',
    platform: 'codeforces',
    startTime: new Date(Date.now() + 60 * 60 * 1000), // starts in 1 hour
    duration: 120, // 2 hours
    url: 'https://codeforces.com/contests',
  };

  console.log(`Attempting to send test email to ${mockUser.email}...`);

  try {
    const success = await sendContestReminder(mockUser, mockContest, 60);
    
    if (success) {
      console.log('✅ Success! The test email has been sent successfully.');
    } else {
      console.error('❌ Failed! The mailer service returned false. Check your EMAIL_USER and EMAIL_APP_PASSWORD credentials.');
    }
  } catch (err) {
    console.error('❌ Error sending email:', err);
  }

  process.exit(0);
}

testMail();
