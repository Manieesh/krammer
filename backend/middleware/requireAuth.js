import User from "../models/User.js";

async function requireAuth(req, res, next) {
  try {
    const userId = req.session?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const user = await User.findById(userId);

    if (
      !user ||
      user.accountStatus !== "active" ||
      (req.session.sessionVersion ?? 0) !== (user.sessionVersion || 0)
    ) {
      if (!req.session) {
        return res.status(401).json({
          success: false,
          message: "Your session is no longer valid. Please sign in again.",
        });
      }

      return req.session.destroy((error) => {
        if (error) return next(error);
        res.clearCookie("krammer.sid", {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
        });
        return res.status(401).json({
          success: false,
          message: "Your session is no longer valid. Please sign in again.",
        });
      });
    }

    if (!user.role) user.role = "admin"; // Legacy accounts created before role-based access are Admins.
    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

export default requireAuth;
