const express = require('express');
const SavingsGoal = require('../models/SavingsGoal');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

// GET /api/savings
router.get('/', async (req, res) => {
  try {
    const goals = await SavingsGoal.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json({ goals });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to load savings goals.' });
  }
});

// POST /api/savings
router.post('/', async (req, res) => {
  try {
    const { title, targetAmount, currentAmount, targetDate, category, notes } = req.body;
    if (!title || !targetAmount) {
      return res.status(400).json({ message: 'Goal title and target amount are required.' });
    }

    const goal = await SavingsGoal.create({
      user: req.user._id,
      title: title.trim(),
      targetAmount: Number(targetAmount),
      currentAmount: Number(currentAmount) || 0,
      targetDate: targetDate ? new Date(targetDate) : undefined,
      category: category || 'General',
      notes: notes || ''
    });

    res.status(201).json({ message: 'Savings goal created.', goal });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Failed to create savings goal.' });
  }
});

// PATCH /api/savings/:id/contribute
router.patch('/:id/contribute', async (req, res) => {
  try {
    const amount = Number(req.body.amount);
    if (!amount || amount <= 0) {
      return res.status(400).json({ message: 'Contribution amount must be positive.' });
    }

    const goal = await SavingsGoal.findOne({ _id: req.params.id, user: req.user._id });
    if (!goal) return res.status(404).json({ message: 'Savings goal not found.' });

    goal.currentAmount += amount;
    await goal.save();

    res.json({ message: 'Contribution added.', goal });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Failed to add contribution.' });
  }
});

// DELETE /api/savings/:id
router.delete('/:id', async (req, res) => {
  try {
    const goal = await SavingsGoal.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!goal) return res.status(404).json({ message: 'Savings goal not found.' });
    res.json({ message: 'Savings goal deleted.' });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to delete savings goal.' });
  }
});

module.exports = router;
