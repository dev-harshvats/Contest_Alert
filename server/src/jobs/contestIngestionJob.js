const { runContestIngestion } = require('../services/ingestionService');
const agenda = require('../config/agenda');

/**
 * Defines the Agenda job for contest ingestion.
 */
const defineContestIngestionJob = () => {
  agenda.define('ingest-contests', async (job) => {
    try {
      console.log('[Agenda] Running scheduled contest ingestion...');
      await runContestIngestion();
    } catch (error) {
      console.error('[Agenda] Error running contest ingestion:', error);
      throw error;
    }
  });

  console.log('[Agenda] Defined "ingest-contests" job.');

  // Run immediately upon startup to fetch initial data (useful in development)
  if (process.env.NODE_ENV !== 'production') {
    console.log('[Agenda] Running initial contest ingestion on startup...');
    // Add a slight delay to ensure DB and Agenda are fully connected
    setTimeout(() => {
      runContestIngestion().catch(err => console.error(err));
    }, 2000);
  }
};

module.exports = defineContestIngestionJob;
