const { successResponse } = require("../utils/apiResponse");
const { runImageUploadPipeline } = require("../services/upload/uploadPipelineService");

async function uploadImage(req, res) {
  if (!req.file) {
    const error = new Error("Image file is required.");
    error.statusCode = 400;
    throw error;
  }

  const result = await runImageUploadPipeline(req.file);

  res.status(200).json(
    successResponse(
      {
        sessionId: result.sessionId,
        attributes: result.attributes,
        results: result.similarityResults,
        analytics: result.analytics,
      },
      "Image processed successfully."
    )
  );
}

module.exports = { uploadImage };
