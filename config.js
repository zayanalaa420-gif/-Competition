function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

function getConfig() {
  return {
    sheetId: required("GOOGLE_SHEET_ID"),
    serviceAccountEmail: required("GOOGLE_SERVICE_ACCOUNT_EMAIL"),
    privateKey: required("GOOGLE_PRIVATE_KEY").replace(/\\n/g, "\n"),
    pageId: required("META_PAGE_ID"),
    pageAccessToken: required("META_PAGE_ACCESS_TOKEN"),
    appSecret: required("META_APP_SECRET"),
    verifyToken: required("META_VERIFY_TOKEN"),
    cronSecret: required("CRON_SECRET"),
    graphVersion: process.env.META_GRAPH_API_VERSION || "v27.0",
    timezone: process.env.TIMEZONE || "Africa/Cairo"
  };
}

module.exports = { getConfig, required };
