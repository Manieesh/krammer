import "dotenv/config";

function deriveTestUri(uri) {
  const match = uri.match(/^(.+\/)([^/?]+)(\?.*)?$/);
  if (!match) throw new Error("MONGODB_URI must include a database name.");
  return `${match[1]}krammer_test${match[3] || ""}`;
}

const testUri = process.env.TEST_MONGODB_URI || deriveTestUri(process.env.MONGODB_URI || "");
if (!testUri) throw new Error("TEST_MONGODB_URI or MONGODB_URI must be configured.");
process.env.MONGODB_URI = testUri;

export { testUri };
