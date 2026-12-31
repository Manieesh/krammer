function requireAdminAccess(req, res, next) {
  const role = req.user?.role || "admin";
  const hasRoleAccess = role === "admin" || role === "superadmin";
  if (!hasRoleAccess) {
    return res.status(403).json({
      success: false,
      code: "ADMIN_ROLE_REQUIRED",
      message: "Administrator role access is required.",
    });
  }
  return next();
}

export default requireAdminAccess;
