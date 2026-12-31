import Organisation from "../models/Organisation.js";

async function requireOrganisationContext(req, res, next) {
  try {
    let organisationId = req.user?.organisationId || null;
    if (req.user?.role === "superadmin") {
      organisationId = req.session?.activeOrganisationId || null;
      if (!organisationId) return res.status(409).json({ success: false, code: "ORGANISATION_NOT_SELECTED", message: "Select an organisation from the Platform Control Center first." });
      const organisation = await Organisation.findById(organisationId).select("_id status");
      if (!organisation || organisation.status !== "active") {
        delete req.session.activeOrganisationId;
        return res.status(403).json({ success: false, code: "ORGANISATION_UNAVAILABLE", message: "The selected organisation is unavailable or suspended." });
      }
    }
    if (!organisationId) return res.status(403).json({ success: false, code: "ORGANISATION_SETUP_REQUIRED", message: "Your account is not assigned to an organisation." });
    req.organisationId = organisationId;
    return next();
  } catch (error) { return next(error); }
}
export default requireOrganisationContext;
