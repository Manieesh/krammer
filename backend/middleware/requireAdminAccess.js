function requireAdminAccess(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      code: "AUTH_REQUIRED",
      message: "Authentication required.",
    });
  }

  const role = req.user.role;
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
