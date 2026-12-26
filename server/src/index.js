const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const connectDB = require('./config/db');
require('dotenv').config();

const NotificationLog = require('./models/NotificationLog');

const app = express();
const PORT = process.env.PORT || 5001;

const allowedOrigins = process.env.CLIENT_URL
  ? [new URL(process.env.CLIENT_URL).origin]
  : ['http://localhost:5173'];

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());
app.use(cookieParser());

const http = require('http');
const { initSocket } = require('./config/socket');
const agenda = require('./config/agenda');

const authRoutes = require('./routes/authRoutes');
const contestRoutes = require('./routes/contestRoutes');
const userRoutes = require('./routes/userRoutes');
const defineReminderJob = require('./jobs/reminderJob');
const defineContestIngestionJob = require('./jobs/contestIngestionJob');
const defineProfileSyncJob = require('./jobs/profileSyncJob');

app.use('/api/auth', authRoutes);
app.use('/api/contests', contestRoutes);
app.use('/api/users', userRoutes);

// Initialize Socket.io
const server = http.createServer(app);
initSocket(server, allowedOrigins);

// Start background jobs (Agenda)
(async () => {
  await connectDB();
  await NotificationLog.init();
  defineReminderJob(agenda);
  defineContestIngestionJob();
  defineProfileSyncJob();
  
  await agenda.start();
  
  // We can schedule recurring ingestion if it doesn't exist
  const ingestJobs = await agenda.jobs({ name: 'ingest-contests' });
  if (ingestJobs.length === 0) {
    await agenda.every('6 hours', 'ingest-contests');
    console.log('[Agenda] Scheduled recurring contest ingestion.');
  }

  // Schedule recurring profile sync
  const syncJobs = await agenda.jobs({ name: 'sync-profiles' });
  if (syncJobs.length === 0) {
    await agenda.every('6 hours', 'sync-profiles');
    console.log('[Agenda] Scheduled recurring profile sync.');
  }

  server.listen(PORT, process.env.HOST, () => {
    console.log(`Server is running on port ${PORT}`);
  });
})();
