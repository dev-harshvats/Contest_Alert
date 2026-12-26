const Agenda = require('agenda');

const agenda = new Agenda({
  db: { 
    address: process.env.MONGO_URI, 
    collection: 'agendaJobs',
    options: { useUnifiedTopology: true }
  },
  processEvery: '1 minute'
});

agenda.on('ready', () => {
  console.log('[Agenda] Connected to MongoDB and ready.');
});

agenda.on('error', (err) => {
  console.error('[Agenda] Error connecting to MongoDB:', err);
});

module.exports = agenda;
