const express = require('express');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const SavingsGoal = require('../models/SavingsGoal');
const { protect, adminOnly } = require('../middleware/auth');

const router = express.Router();
router.use(protect, adminOnly);

// GET /api/admin/stats
router.get('/stats', async (req, res) => {
  try {
    const [totalUsers, activeUsers, totalTransactions, totalGoals] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isActive: true }),
      Transaction.countDocuments(),
      SavingsGoal.countDocuments()
    ]);

    const volumeAgg = await Transaction.aggregate([
      { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } }
    ]);

    const topCategories = await Transaction.aggregate([
      { $match: { type: 'expense' } },
      { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
      { $sort: { total: -1 } },
      { $limit: 6 }
    ]);

    res.json({
      totalUsers,
      activeUsers,
      totalTransactions,
      totalGoals,
      totalIncomeVolume: volumeAgg.find((v) => v._id === 'income')?.total || 0,
      totalExpenseVolume: volumeAgg.find((v) => v._id === 'expense')?.total || 0,
      topCategories: topCategories.map((c) => ({ category: c._id, total: c.total, count: c.count }))
    });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to load admin statistics.' });
  }
});

// GET /api/admin/users
router.get('/users', async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    const txCounts = await Transaction.aggregate([
      { $group: { _id: '$user', count: { $sum: 1 }, volume: { $sum: '$amount' } } }
    ]);

    const result = users.map((u) => {
      const stat = txCounts.find((t) => String(t._id) === String(u._id));
      return {
        id: u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        currency: u.currency,
        isActive: u.isActive,
        createdAt: u.createdAt,
        transactionCount: stat?.count || 0,
        transactionVolume: stat?.volume || 0
      };
    });

    res.json({ users: result });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to load users.' });
  }
});

// PATCH /api/admin/users/:id/toggle
router.patch('/users/:id/toggle', async (req, res) => {
  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot deactivate your own admin account.' });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    user.isActive = !user.isActive;
    await user.save();

    res.json({
      message: `User ${user.isActive ? 'activated' : 'deactivated'}.`,
      user: { id: user._id, name: user.name, email: user.email, isActive: user.isActive }
    });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to update user status.' });
  }
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', async (req, res) => {
  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot delete your own admin account.' });
    }

    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    await Promise.all([
      Transaction.deleteMany({ user: req.params.id }),
      Budget.deleteMany({ user: req.params.id }),
      SavingsGoal.deleteMany({ user: req.params.id })
    ]);

    res.json({ message: 'User and related records deleted.' });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to delete user.' });
  }
});

module.exports = router;
