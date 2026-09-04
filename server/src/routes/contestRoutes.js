const express = require('express');
const router = express.Router();
const { getUpcomingContests, testIngest } = require('../controllers/contestController');
const { protect } = require('../middleware/authMiddleware');

router.get('/test-ingest', testIngest);
router.get('/', protect, getUpcomingContests);

module.exports = router;
