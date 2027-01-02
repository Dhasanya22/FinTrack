const express = require('express');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const SavingsGoal = require('../models/SavingsGoal');
const { protect } = require('../middleware/auth');
const { getAIInsights, askAIAssistant } = require('../services/aiService');

const router = express.Router();
router.use(protect);

const loadUserFinancialPayload = async (user, month) => {
  const [transactions, budgets, savingsGoals] = await Promise.all([
    Transaction.find({ user: user._id }).sort({ date: -1 }).limit(500).lean(),
    Budget.find({ user: user._id }).lean(),
    SavingsGoal.find({ user: user._id }).lean()
  ]);

  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  return {
    month: month && /^\d{4}-\d{2}$/.test(month) ? month : defaultMonth,
    currency: user.currency || 'INR',
    transactions: transactions.map((t) => ({
      _id: String(t._id),
      type: t.type,
      title: t.title,
      category: t.category,
      amount: t.amount,
      date: t.date ? new Date(t.date).toISOString() : new Date().toISOString()
    })),
    budgets: budgets.map((b) => ({
      month: b.month,
      category: b.category,
      limit: b.limit
    })),
    savingsGoals: savingsGoals.map((g) => ({
      title: g.title,
      targetAmount: g.targetAmount,
      currentAmount: g.currentAmount
    }))
  };
};

// GET /api/ai/insights?month=YYYY-MM
router.get('/insights', async (req, res) => {
  try {
    const payload = await loadUserFinancialPayload(req.user, req.query.month);
    const insights = await getAIInsights(payload);
    res.json(insights);
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to generate AI insights.' });
  }
});

// POST /api/ai/assistant
router.post('/assistant', async (req, res) => {
  try {
    const question = String(req.body.question || req.body.message || '').trim();
    if (!question) {
      return res.status(400).json({ message: 'Please enter a financial question.' });
    }

    const payload = await loadUserFinancialPayload(req.user, req.body.month);
    const response = await askAIAssistant({ ...payload, question });
    res.json(response);
  } catch (err) {
    res.status(500).json({ message: err.message || 'AI Assistant could not process your request.' });
  }
});

module.exports = router;
