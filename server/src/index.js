const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const connectDB = require('./config/db');
require('dotenv').config();

// Connect to database
connectDB();

const app = express();
const PORT = process.env.PORT || 5001;

const allowedOrigins = [
  'http://localhost:5173',
  'https://contest-alert-one.vercel.app' // Explicitly allow the known frontend
];

if (process.env.CLIENT_URL) {
  // Clean up the URL just in case (remove spaces and trailing slashes)
  allowedOrigins.push(process.env.CLIENT_URL.trim().replace(/\/$/, ''));
}

app.use(cors({
  origin: (origin, callback) => {
    // allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    const isAllowed = allowedOrigins.includes(origin) || origin.includes('vercel.app');
    
    if (!isAllowed) {
      console.error(`CORS Blocked: Origin '${origin}' is not in allowedOrigins:`, allowedOrigins);
      const msg = 'The CORS policy for this site does not allow access from the specified Origin.';
      return callback(new Error(msg), false);
    }
    return callback(null, true);
  },
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

const http = require('http');
const { initSocket } = require('./config/socket');
const agenda = require('./config/agenda');

const indexRoutes = require('./routes/index');
const authRoutes = require('./routes/authRoutes');
const contestRoutes = require('./routes/contestRoutes');
const userRoutes = require('./routes/userRoutes');
const defineReminderJob = require('./jobs/reminderJob');
const defineContestIngestionJob = require('./jobs/contestIngestionJob');
const defineProfileSyncJob = require('./jobs/profileSyncJob');

app.use('/api', indexRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/contests', contestRoutes);
app.use('/api/users', userRoutes);

// Initialize Socket.io
const server = http.createServer(app);
initSocket(server, allowedOrigins);

// Start background jobs (Agenda)
(async () => {
  // Define jobs before starting
  defineReminderJob();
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

  server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
})();
