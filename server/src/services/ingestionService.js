const Contest = require('../models/Contest');
const { fetchCodeforcesContests, fetchClistContests } = require('./contestProviders');
const agenda = require('../config/agenda');
const { getIo } = require('../config/socket');

/**
 * Main ingestion logic: fetches from all providers and upserts to DB.
 */
const runContestIngestion = async () => {
  console.log(`[Ingestion] Starting contest ingestion at ${new Date().toISOString()}`);

  try {
    // 1. Fetch from providers
    const [cfContests, clistContests] = await Promise.all([
      fetchCodeforcesContests(),
      fetchClistContests(),
    ]);

    const allContests = [...cfContests, ...clistContests];

    if (allContests.length === 0) {
      console.log('[Ingestion] No upcoming contests found to ingest.');
      return;
    }

    // 2. Upsert into database
    let inserted = 0;
    let updated = 0;
    const changedContests = [];

    for (const contest of allContests) {
      const result = await Contest.findOneAndUpdate(
        { externalId: contest.externalId }, // Search by unique ID
        { $set: contest }, // Update all fields if exists
        { upsert: true, new: true, includeResultMetadata: true } // Get metadata to check if new
      );

      // includeResultMetadata returns { value, lastErrorObject } in older mongoose or { document, ok } but usually it's better to just check result.
      // Actually in Mongoose 7+, findOneAndUpdate just returns the document unless rawResult: true is used.
      // To keep it simple, we will just assume all these contests are relevant for scheduling.
      // But we should clean up old scheduled jobs for these contests first just in case start times changed.
      
      const savedContest = result.value || result; // Fallback in case rawResult structure
      
      if (savedContest) {
        changedContests.push(savedContest);
        // We can't strictly distinguish inserted vs updated without rawResult, but for logging we can just say processed.
        updated++; 
      }
    }

    console.log(`[Ingestion] Processed ${changedContests.length} upcoming contests.`);

    if (changedContests.length > 0) {
      // 3. Schedule Agenda reminder jobs
      for (const contest of changedContests) {
        // Cancel any existing reminder jobs for this contest
        await agenda.cancel({ name: 'send-reminder', 'data.contestId': contest._id });

        // Schedule new jobs for 1h, 3h, 24h reminders
        const reminderOptions = [60, 180, 1440];
        
        for (const mins of reminderOptions) {
          const runAt = new Date(contest.startTime.getTime() - mins * 60 * 1000);
          
          // Only schedule if the run time is in the future
          if (runAt > new Date()) {
            await agenda.schedule(runAt, 'send-reminder', {
              contestId: contest._id,
              reminderMins: mins
            });
          }
        }
      }
      
      console.log(`[Ingestion] Rescheduled reminder jobs for upcoming contests.`);

      // 4. Emit Socket.io event for real-time frontend update
      try {
        const io = getIo();
        io.emit('contestsUpdated');
        console.log(`[Ingestion] Emitted contestsUpdated socket event.`);
      } catch (e) {
        // io might not be initialized if run from a script outside the server
        console.warn(`[Ingestion] Socket.io not available to emit updates: ${e.message}`);
      }
    }

    // Optional: Clean up past contests that are very old to save space (e.g. older than 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const deleted = await Contest.deleteMany({ startTime: { $lt: thirtyDaysAgo } });
    if (deleted.deletedCount > 0) {
      console.log(`[Ingestion] Cleaned up ${deleted.deletedCount} old contests.`);
    }

  } catch (error) {
    console.error('[Ingestion] Fatal error during contest ingestion:', error);
  }
};

module.exports = {
  runContestIngestion,
};
