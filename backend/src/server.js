const { createApp } = require("./app");
const { port } = require("./config/env");
const { connectDatabase } = require("./config/db");
const { errorResponse } = require("./utils/apiResponse");

async function startServer() {
  try {
    await connectDatabase();
    const app = createApp();

    app.listen(port, () => {
      console.log(`Server ${port} portunda calisiyor`);
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    const safeError = errorResponse("Server startup failed", {
      reason: error.message,
    });
    console.error(JSON.stringify(safeError));
    process.exit(1);
  }
}

module.exports = { startServer };
