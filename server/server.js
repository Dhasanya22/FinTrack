require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const { connectDB, getDBStatus } = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const budgetRoutes = require('./routes/budgetRoutes');
const savingsRoutes = require('./routes/savingsRoutes');
const adminRoutes = require('./routes/adminRoutes');
const aiRoutes = require('./routes/aiRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static frontend files (HTML5, CSS3, Bootstrap, JS)
app.use(express.static(path.join(__dirname, '..', 'public')));

// Health check route
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'FinTrack – Personal Finance Manager',
    database: getDBStatus() ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
});

// Inform API consumers cleanly if MongoDB is not yet connected
app.use('/api', (req, res, next) => {
  if (!getDBStatus()) {
    return res.status(503).json({
      message:
        'Database not connected yet. Start MongoDB locally or add your MongoDB Atlas MONGODB_URI to .env, then restart the server.'
    });
  }
  next();
});

// REST API Routes
app.use('/api/auth', authRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/budgets', budgetRoutes);
app.use('/api/savings', savingsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', aiRoutes);

// Catch unknown API routes
app.use('/api/*', (req, res) => {
  res.status(404).json({ message: 'API endpoint not found.' });
});

// Default fallback to Home page
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

const start = async () => {
  await connectDB();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FinTrack server running on port ${PORT}`);
  });
};

start();
