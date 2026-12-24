export default function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const candidateStatus = error.statusCode ?? error.status;
  const statusCode =
    Number.isInteger(candidateStatus) &&
    candidateStatus >= 400 &&
    candidateStatus <= 599
      ? candidateStatus
      : 500;

  if (statusCode >= 500) {
    // Keep detailed diagnostics in the local development terminal, never in the API response.
    if (process.env.NODE_ENV !== "production") {
      console.error("API error details:", error);
    } else {
      console.error("Request failed with an internal server error.", {
        method: req.method,
        path: req.path,
      });
    }
  } else if (process.env.NODE_ENV !== "production") {
    console.warn("Request rejected:", error.message);
  }

  res.status(statusCode).json({
    success: false,
    message:
      error.expose === true
        ? error.message
        : statusCode >= 500
          ? "Internal server error"
          : error.message || "Request failed",
  });
}
