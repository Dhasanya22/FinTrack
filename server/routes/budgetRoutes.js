const express = require('express');
const mongoose = require('mongoose');
const Budget = require('../models/Budget');
const Transaction = require('../models/Transaction');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const getMonthKey = (monthStr) => {
  if (monthStr && /^\d{4}-\d{2}$/.test(monthStr)) return monthStr;
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

// GET /api/budgets?month=YYYY-MM
router.get('/', async (req, res) => {
  try {
    const month = getMonthKey(req.query.month);
    const [year, m] = month.split('-').map(Number);
    const start = new Date(Date.UTC(year, m - 1, 1));
    const end = new Date(Date.UTC(year, m, 1));

    const budgets = await Budget.find({ user: req.user._id, month }).sort({ category: 1 });

    const spentByCategory = await Transaction.aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(req.user._id),
          type: 'expense',
          date: { $gte: start, $lt: end }
        }
      },
      { $group: { _id: '$category', spent: { $sum: '$amount' } } }
    ]);

    const totalSpent = spentByCategory.reduce((sum, item) => sum + item.spent, 0);

    const enriched = budgets.map((b) => {
      const spent =
        b.category === 'Overall'
          ? totalSpent
          : spentByCategory.find((s) => s._id === b.category)?.spent || 0;
      return {
        _id: b._id,
        month: b.month,
        category: b.category,
        limit: b.limit,
        spent,
        remaining: b.limit - spent,
        percentUsed: Math.min(Math.round((spent / b.limit) * 100), 999)
      };
    });

    res.json({ month, budgets: enriched, totalSpent });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to load budgets.' });
  }
});

// POST /api/budgets (Create or update budget for month + category)
router.post('/', async (req, res) => {
  try {
    const month = getMonthKey(req.body.month);
    const category = (req.body.category || 'Overall').trim();
    const limit = Number(req.body.limit);

    if (!limit || limit <= 0) {
      return res.status(400).json({ message: 'Please provide a positive budget limit.' });
    }

    const budget = await Budget.findOneAndUpdate(
      { user: req.user._id, month, category },
      { user: req.user._id, month, category, limit },
      { upsert: true, new: true, runValidators: true }
    );

    res.status(201).json({ message: 'Budget saved.', budget });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Failed to save budget.' });
  }
});

// DELETE /api/budgets/:id
router.delete('/:id', async (req, res) => {
  try {
    const budget = await Budget.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!budget) return res.status(404).json({ message: 'Budget not found.' });
    res.json({ message: 'Budget removed.' });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to delete budget.' });
  }
});

module.exports = router;
