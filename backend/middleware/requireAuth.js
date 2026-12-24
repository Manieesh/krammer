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
      return res.status(401).json({
        success: false,
        message: "Your session is no longer valid. Please sign in again.",
      });
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export default requireAuth;