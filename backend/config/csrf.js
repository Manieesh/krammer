
import { csrfSync } from "csrf-sync";

const {
  generateToken,
  csrfSynchronisedProtection,
} = csrfSync({
  ignoredMethods: ["GET", "HEAD", "OPTIONS"],
  getTokenFromRequest: (req) => req.headers["x-csrf-token"],
});

export { generateToken, csrfSynchronisedProtection };
