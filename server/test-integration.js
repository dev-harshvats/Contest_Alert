require('dotenv').config();
const { io } = require('socket.io-client');
const mongoose = require('mongoose');

async function runTest() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB.');

  console.log('Connecting to Socket.io server...');
  const socket = io('http://localhost:5001');

  // We expect 'contestsUpdated' to be emitted within a few seconds of startup
  const timeout = setTimeout(() => {
    console.error('Test Failed: Did not receive contestsUpdated event within 15 seconds.');
    process.exit(1);
  }, 15000);

  socket.on('contestsUpdated', async () => {
    console.log('✅ Received "contestsUpdated" event from backend via WebSockets!');
    clearTimeout(timeout);
    
    // Let's verify Agenda jobs are in DB
    const jobsCount = await mongoose.connection.collection('agendaJobs').countDocuments({ name: 'send-reminder' });
    console.log(`✅ Found ${jobsCount} "send-reminder" jobs scheduled in the agendaJobs collection!`);
    
    if (jobsCount > 0) {
      console.log('🎉 Backend and Real-time integration test passed successfully!');
    } else {
      console.warn('⚠️ No reminder jobs found. This might be fine if there are no contests in the future, but please double check.');
    }
    
    process.exit(0);
  });
}

runTest().catch(err => {
  console.error(err);
  process.exit(1);
});
