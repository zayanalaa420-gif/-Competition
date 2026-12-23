module.exports = async function handler(req, res) {
  const names = [
    "GOOGLE_SHEET_ID", "GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_PRIVATE_KEY",
    "META_PAGE_ID", "META_PAGE_ACCESS_TOKEN", "META_APP_SECRET",
    "META_VERIFY_TOKEN", "CRON_SECRET"
  ];
  const missing = names.filter(name => !process.env[name]);
  return res.status(missing.length ? 503 : 200).json({
    status: missing.length ? "configuration_incomplete" : "configured",
    missingEnvironmentVariables: missing
  });
};
