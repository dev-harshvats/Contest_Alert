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

};

module.exports = defineContestIngestionJob;
