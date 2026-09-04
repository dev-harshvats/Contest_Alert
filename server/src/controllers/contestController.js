const Contest = require('../models/Contest');
const { runContestIngestion } = require('../services/ingestionService');

// @desc    Get upcoming contests
// @route   GET /api/contests
// @access  Private
const getUpcomingContests = async (req, res) => {
  try {
    // Only return contests that have not started yet (or just started), sorted by upcoming first
    const contests = await Contest.find({ startTime: { $gt: new Date() } })
      .sort({ startTime: 1 });

    res.json(contests);
  } catch (error) {
    console.error('Error fetching contests:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Force a contest ingestion (for testing Socket.io)
// @route   GET /api/contests/test-ingest
// @access  Public
const testIngest = async (req, res) => {
  try {
    // Run asynchronously so we can return immediate response
    runContestIngestion().catch(console.error);
    res.json({ message: 'Ingestion started! Check your dashboard for the realtime update.' });
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

module.exports = {
  getUpcomingContests,
  testIngest,
};
