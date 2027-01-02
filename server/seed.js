require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const Transaction = require('./models/Transaction');
const Budget = require('./models/Budget');
const SavingsGoal = require('./models/SavingsGoal');

const seed = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/fintrack';
  await mongoose.connect(uri);
  console.log('Connected to MongoDB for seeding...');

  await Promise.all([
    User.deleteMany({}),
    Transaction.deleteMany({}),
    Budget.deleteMany({}),
    SavingsGoal.deleteMany({})
  ]);

  const admin = await User.create({
    name: 'FinTrack Admin',
    email: 'admin@fintrack.app',
    password: 'password123',
    role: 'admin',
    currency: 'INR'
  });

  const user = await User.create({
    name: 'Karthik Rajan',
    email: 'karthik@fintrack.app',
    password: 'password123',
    role: 'user',
    currency: 'INR',
    monthlyIncomeTarget: 65000
  });

  const now = new Date();
  const makeDate = (monthsAgo, day) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, day));

  const currentMonthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

  await Transaction.insertMany([
    // Current month
    { user: user._id, type: 'income', title: 'Monthly Salary', category: 'Salary', amount: 58000, date: makeDate(0, 1), paymentMethod: 'Bank Transfer' },
    { user: user._id, type: 'income', title: 'Freelance Landing Page', category: 'Freelance', amount: 12000, date: makeDate(0, 9), paymentMethod: 'UPI' },
    { user: user._id, type: 'expense', title: 'Apartment Rent', category: 'Housing', amount: 14000, date: makeDate(0, 3), paymentMethod: 'Bank Transfer' },
    { user: user._id, type: 'expense', title: 'Supermarket Groceries', category: 'Food & Dining', amount: 4200, date: makeDate(0, 6), paymentMethod: 'UPI' },
    { user: user._id, type: 'expense', title: 'Metro & Fuel', category: 'Transport', amount: 2350, date: makeDate(0, 10), paymentMethod: 'Card' },
    { user: user._id, type: 'expense', title: 'Electricity & Broadband', category: 'Utilities', amount: 1950, date: makeDate(0, 12), paymentMethod: 'UPI' },
    { user: user._id, type: 'expense', title: 'Weekend Dinner', category: 'Food & Dining', amount: 1450, date: makeDate(0, 15), paymentMethod: 'Card' },
    { user: user._id, type: 'expense', title: 'Online Course Subscription', category: 'Education', amount: 999, date: makeDate(0, 18), paymentMethod: 'Card' },
    { user: user._id, type: 'expense', title: 'Movies & Streaming', category: 'Entertainment', amount: 1100, date: makeDate(0, 20), paymentMethod: 'UPI' },
    { user: user._id, type: 'expense', title: 'Pharmacy & Checkup', category: 'Healthcare', amount: 850, date: makeDate(0, 22), paymentMethod: 'Cash' },
    // Previous months for smooth trend chart
    { user: user._id, type: 'income', title: 'Monthly Salary', category: 'Salary', amount: 58000, date: makeDate(1, 1), paymentMethod: 'Bank Transfer' },
    { user: user._id, type: 'expense', title: 'Monthly Living Expenses', category: 'Housing', amount: 31500, date: makeDate(1, 10), paymentMethod: 'Bank Transfer' },
    { user: user._id, type: 'income', title: 'Monthly Salary', category: 'Salary', amount: 55000, date: makeDate(2, 1), paymentMethod: 'Bank Transfer' },
    { user: user._id, type: 'income', title: 'Festive Bonus', category: 'Bonus', amount: 10000, date: makeDate(2, 14), paymentMethod: 'Bank Transfer' },
    { user: user._id, type: 'expense', title: 'Monthly Living & Travel', category: 'Travel', amount: 34200, date: makeDate(2, 15), paymentMethod: 'Card' },
    { user: user._id, type: 'income', title: 'Monthly Salary', category: 'Salary', amount: 55000, date: makeDate(3, 1), paymentMethod: 'Bank Transfer' },
    { user: user._id, type: 'expense', title: 'Monthly Living Expenses', category: 'Food & Dining', amount: 28900, date: makeDate(3, 12), paymentMethod: 'UPI' },
    { user: user._id, type: 'income', title: 'Monthly Salary', category: 'Salary', amount: 52000, date: makeDate(4, 1), paymentMethod: 'Bank Transfer' },
    { user: user._id, type: 'expense', title: 'Monthly Living Expenses', category: 'Utilities', amount: 27400, date: makeDate(4, 11), paymentMethod: 'UPI' },
    { user: user._id, type: 'income', title: 'Monthly Salary', category: 'Salary', amount: 52000, date: makeDate(5, 1), paymentMethod: 'Bank Transfer' },
    { user: user._id, type: 'expense', title: 'Monthly Living Expenses', category: 'Shopping', amount: 30100, date: makeDate(5, 9), paymentMethod: 'Card' }
  ]);

  await Budget.insertMany([
    { user: user._id, month: currentMonthKey, category: 'Overall', limit: 35000 },
    { user: user._id, month: currentMonthKey, category: 'Food & Dining', limit: 8000 },
    { user: user._id, month: currentMonthKey, category: 'Transport', limit: 4000 },
    { user: user._id, month: currentMonthKey, category: 'Entertainment', limit: 3000 }
  ]);

  await SavingsGoal.insertMany([
    { user: user._id, title: 'Emergency Fund', targetAmount: 150000, currentAmount: 82000, category: 'Safety Net', targetDate: makeDate(-6, 1) },
    { user: user._id, title: 'New Laptop Upgrade', targetAmount: 75000, currentAmount: 48000, category: 'Tech', targetDate: makeDate(-3, 15) },
    { user: user._id, title: 'Goa Weekend Trip', targetAmount: 25000, currentAmount: 16500, category: 'Travel', targetDate: makeDate(-2, 20) }
  ]);

  console.log('Seed complete!');
  console.log(`Admin login -> email: ${admin.email} | password: password123`);
  console.log(`User login  -> email: ${user.email}  | password: password123`);
  await mongoose.disconnect();
};

seed().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
