const mongoose = require("mongoose");
const { mongoUri } = require("./env");

async function connectDatabase() {
  await mongoose.connect(mongoUri);
  return mongoose.connection;
}

module.exports = { connectDatabase };
