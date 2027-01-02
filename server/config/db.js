const mongoose = require('mongoose');

let isConnected = false;

const connectDB = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/fintrack';

  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 15000
    });
    isConnected = true;
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  } catch (err) {
    isConnected = false;
    console.warn('MongoDB connection warning:', err.message);
    console.warn(
      'Frontend pages will still load. To enable database/API features, start local MongoDB or set a MongoDB Atlas MONGODB_URI in .env'
    );
  }

  mongoose.connection.on('connected', () => {
    isConnected = true;
  });

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
  });
};

const getDBStatus = () => isConnected && mongoose.connection.readyState === 1;

module.exports = { connectDB, getDBStatus };
