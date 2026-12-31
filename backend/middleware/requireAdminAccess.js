function requireAdminAccess(req, res, next) {
  const role = req.user?.role || "admin";
  const hasRoleAccess = role === "admin" || role === "superadmin";
  const hasVerifiedPinAccess = Number(req.session?.adminAccessExpiresAt || 0) > Date.now();
  if (!hasRoleAccess && !hasVerifiedPinAccess) {
    return res.status(403).json({
      success: false,
      code: "ADMIN_ROLE_REQUIRED",
      message: "Administrator access is required. Verify your six-digit Admin PIN and try again.",
    });
  }
  return next();
}
export default requireAdminAccess;
