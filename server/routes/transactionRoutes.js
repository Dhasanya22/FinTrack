const express = require('express');
const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const SavingsGoal = require('../models/SavingsGoal');
const { protect } = require('../middleware/auth');

const router = express.Router();

const getMonthRange = (monthStr) => {
  const now = new Date();
  const [year, month] = monthStr
    ? monthStr.split('-').map(Number)
    : [now.getFullYear(), now.getMonth() + 1];

  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 1, 0, 0, 0));
  const key = `${year}-${String(month).padStart(2, '0')}`;
  return { start, end, key };
};

router.use(protect);

// GET /api/transactions/summary?month=YYYY-MM (Aggregation pipeline)
router.get('/summary', async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user._id);
    const { start, end, key } = getMonthRange(req.query.month);

    // 1. Totals for selected month
    const monthlyTotals = await Transaction.aggregate([
      { $match: { user: userId, date: { $gte: start, $lt: end } } },
      { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } }
    ]);

    const income = monthlyTotals.find((t) => t._id === 'income')?.total || 0;
    const expense = monthlyTotals.find((t) => t._id === 'expense')?.total || 0;

    // 2. All-time balance
    const allTimeTotals = await Transaction.aggregate([
      { $match: { user: userId } },
      { $group: { _id: '$type', total: { $sum: '$amount' } } }
    ]);
    const totalIncomeAll = allTimeTotals.find((t) => t._id === 'income')?.total || 0;
    const totalExpenseAll = allTimeTotals.find((t) => t._id === 'expense')?.total || 0;

    // 3. Expense category breakdown for selected month
    const categoryBreakdown = await Transaction.aggregate([
      { $match: { user: userId, type: 'expense', date: { $gte: start, $lt: end } } },
      { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
      { $sort: { total: -1 } }
    ]);

    // 4. Last 6 months trend
    const sixMonthsStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 5, 1));
    const trendRaw = await Transaction.aggregate([
      { $match: { user: userId, date: { $gte: sixMonthsStart, $lt: end } } },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' },
            type: '$type'
          },
          total: { $sum: '$amount' }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    const monthlyTrend = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - i, 1));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const label = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
      const inc = trendRaw.find((r) => r._id.year === y && r._id.month === m && r._id.type === 'income')?.total || 0;
      const exp = trendRaw.find((r) => r._id.year === y && r._id.month === m && r._id.type === 'expense')?.total || 0;
      monthlyTrend.push({ month: `${y}-${String(m).padStart(2, '0')}`, label, income: inc, expense: exp });
    }

    // 5. Budget progress for selected month
    const budgets = await Budget.find({ user: req.user._id, month: key });
    const overallBudget = budgets.find((b) => b.category === 'Overall');

    // 6. Total savings progress
    const goals = await SavingsGoal.find({ user: req.user._id });
    const totalSaved = goals.reduce((sum, g) => sum + g.currentAmount, 0);
    const totalGoalTarget = goals.reduce((sum, g) => sum + g.targetAmount, 0);

    res.json({
      month: key,
      monthlyIncome: income,
      monthlyExpense: expense,
      monthlySavings: income - expense,
      totalBalance: totalIncomeAll - totalExpenseAll,
      savingsRate: income > 0 ? Math.round(((income - expense) / income) * 100) : 0,
      overallBudget: overallBudget ? overallBudget.limit : 0,
      categoryBreakdown: categoryBreakdown.map((c) => ({
        category: c._id,
        total: c.total,
        count: c.count
      })),
      monthlyTrend,
      savingsSummary: {
        totalSaved,
        totalTarget: totalGoalTarget,
        goalCount: goals.length
      }
    });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to compute summary.' });
  }
});

// GET /api/transactions?type=&category=&month=&search=
router.get('/', async (req, res) => {
  try {
    const query = { user: req.user._id };

    if (req.query.type === 'income' || req.query.type === 'expense') {
      query.type = req.query.type;
    }
    if (req.query.category && req.query.category !== 'All') {
      query.category = req.query.category;
    }
    if (req.query.month) {
      const { start, end } = getMonthRange(req.query.month);
      query.date = { $gte: start, $lt: end };
    }
    if (req.query.search) {
      const term = req.query.search.trim();
      query.$or = [
        { title: { $regex: term, $options: 'i' } },
        { category: { $regex: term, $options: 'i' } },
        { notes: { $regex: term, $options: 'i' } }
      ];
    }

    const transactions = await Transaction.find(query).sort({ date: -1, createdAt: -1 }).limit(200);
    res.json({ transactions });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to fetch transactions.' });
  }
});

// POST /api/transactions
router.post('/', async (req, res) => {
  try {
    const { type, title, category, amount, date, paymentMethod, notes } = req.body;

    if (!type || !title || !category || amount === undefined) {
      return res.status(400).json({ message: 'Type, title, category, and amount are required.' });
    }

    const tx = await Transaction.create({
      user: req.user._id,
      type,
      title: title.trim(),
      category: category.trim(),
      amount: Number(amount),
      date: date ? new Date(date) : new Date(),
      paymentMethod: paymentMethod || 'UPI',
      notes: notes || ''
    });

    res.status(201).json({ message: 'Transaction added.', transaction: tx });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Could not create transaction.' });
  }
});

// PUT /api/transactions/:id
router.put('/:id', async (req, res) => {
  try {
    const { type, title, category, amount, date, paymentMethod, notes } = req.body;
    const tx = await Transaction.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      {
        ...(type && { type }),
        ...(title && { title: title.trim() }),
        ...(category && { category: category.trim() }),
        ...(amount !== undefined && { amount: Number(amount) }),
        ...(date && { date: new Date(date) }),
        ...(paymentMethod && { paymentMethod }),
        ...(notes !== undefined && { notes })
      },
      { new: true, runValidators: true }
    );

    if (!tx) {
      return res.status(404).json({ message: 'Transaction not found.' });
    }

    res.json({ message: 'Transaction updated.', transaction: tx });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Could not update transaction.' });
  }
});

// DELETE /api/transactions/:id
router.delete('/:id', async (req, res) => {
  try {
    const tx = await Transaction.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!tx) {
      return res.status(404).json({ message: 'Transaction not found.' });
    }
    res.json({ message: 'Transaction deleted.' });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Could not delete transaction.' });
  }
});

module.exports = router;
