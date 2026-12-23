const { getConfig } = require("../src/config");
const { runScheduler } = require("../src/scheduler");

module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const c = getConfig();
    const auth = req.headers.authorization || "";
    if (auth !== `Bearer ${c.cronSecret}`) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const result = await runScheduler();
    return res.status(200).json(result);
  } catch (error) {
    console.error("CRON_ERROR", error);
    return res.status(500).json({ error: error.message });
  }
};
