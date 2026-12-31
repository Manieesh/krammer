function requireAdminAccess(req, res, next) {
  const role = req.user?.role || "admin";
  if (role !== "admin" && role !== "superadmin") {
    return res.status(403).json({ success: false, code: "ADMIN_ROLE_REQUIRED", message: "Only an organisation Admin can perform this action." });
  }
  return next();
}
export default requireAdminAccess;
