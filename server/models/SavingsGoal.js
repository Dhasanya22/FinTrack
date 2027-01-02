const mongoose = require('mongoose');

const savingsGoalSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    title: {
      type: String,
      required: [true, 'Goal title is required'],
      trim: true,
      maxlength: 100
    },
    targetAmount: {
      type: Number,
      required: true,
      min: [1, 'Target amount must be greater than zero']
    },
    currentAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    targetDate: {
      type: Date,
      required: false
    },
    category: {
      type: String,
      default: 'Emergency Fund',
      trim: true
    },
    notes: {
      type: String,
      default: '',
      maxlength: 250
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('SavingsGoal', savingsGoalSchema);
