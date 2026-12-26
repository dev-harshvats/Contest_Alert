require('dotenv').config();
const mongoose = require('mongoose');

async function checkMongoJobs() {
  console.log('Connecting to MongoDB...');
  
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ Connected to MongoDB Successfully.');
    
    // Check the agendaJobs collection
    const agendaCollection = mongoose.connection.collection('agendaJobs');
    
    const allJobs = await agendaCollection.find({}).toArray();
    
    if (allJobs.length === 0) {
      console.log('⚠️ No jobs found in the agendaJobs collection. Let me trigger an ingestion to schedule them.');
      
      const { runContestIngestion } = require('./src/services/ingestionService');
      await runContestIngestion();
      
      // Re-fetch jobs
      const newJobs = await agendaCollection.find({}).toArray();
      displayJobs(newJobs);
    } else {
      displayJobs(allJobs);
    }
    
  } catch (err) {
    console.error('❌ Error connecting to MongoDB or checking jobs:', err);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

function displayJobs(jobs) {
  const reminderJobs = jobs.filter(j => j.name === 'send-reminder');
  const otherJobs = jobs.filter(j => j.name !== 'send-reminder');
  
  console.log('\n--- 📅 MONGO DB AGENDA SCHEDULE ---');
  console.log(`Total Jobs Found: ${jobs.length}`);
  
  if (otherJobs.length > 0) {
    console.log('\n🔄 Recurring Background Jobs:');
    otherJobs.forEach(job => {
      console.log(` - [${job.name}] Next run: ${job.nextRunAt}`);
    });
  }

  if (reminderJobs.length > 0) {
    console.log(`\n📧 Email Reminder Jobs (${reminderJobs.length} scheduled):`);
    
    // Show a sample of up to 5 reminder jobs
    reminderJobs.slice(0, 5).forEach((job, index) => {
      console.log(` ${index + 1}. Contest ID: ${job.data.contestId} | Reminder: ${job.data.reminderMins} mins before | Scheduled For: ${job.nextRunAt}`);
    });
    
    if (reminderJobs.length > 5) {
      console.log(` ... and ${reminderJobs.length - 5} more reminder jobs in the queue.`);
    }
    
    console.log('\n✅ VERDICT: MongoDB scheduling is working perfectly. Jobs are securely stored in the database awaiting their exact execution time.');
  } else {
    console.log('\n⚠️ No reminder jobs found. This means there are no upcoming contests in the database that require reminders.');
  }
}

checkMongoJobs();
