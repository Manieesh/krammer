function requireAdminAccess(req, res, next) {
  const role = req.user?.role || "admin";
  if (role !== "admin" && role !== "superadmin") {
    return res.status(403).json({ success: false, code: "ADMIN_ROLE_REQUIRED", message: "Administrator role is required." });
  }
  if (role === "superadmin") return next();
  const expiresAt = Number(req.session?.adminAccessExpiresAt || 0);
  if (!req.session?.userId || !expiresAt || expiresAt <= Date.now()) {
    if (req.session) delete req.session.adminAccessExpiresAt;
    return res.status(403).json({ success: false, code: "ADMIN_ACCESS_REQUIRED", message: "Administrator PIN verification is required for this action." });
  }
  return next();
}
export default requireAdminAccess;
