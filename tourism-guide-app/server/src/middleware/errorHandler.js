export function notFound(req, res) {
  res.status(404).json({ message: "Not found." });
}

export function errorHandler(err, req, res, next) {
  // Two sign-ups with the same email at the same moment
  if (err.code === "ERR_SQLITE_ERROR" && /UNIQUE constraint failed: users\.email/i.test(err.message)) {
    return res.status(409).json({ message: "An account with this email already exists." });
  }
  if (err.type === "entity.parse.failed") return res.status(400).json({ message: "Invalid JSON." });
  if (err.type === "entity.too.large") return res.status(413).json({ message: "That request is too large." });

  // Say which request failed, so the cause is easy to find in the terminal
  console.error(`Server error on ${req.method} ${req.originalUrl}:`, err);
  res.status(500).json({ message: "Something went wrong on the server." });
}
