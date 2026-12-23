const { getConfig } = require("../src/config");
const { ensureTabs } = require("../src/sheets");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST" });
  try {
    const c = getConfig();
    if ((req.headers.authorization || "") !== `Bearer ${c.cronSecret}`) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const tabs = await ensureTabs();
    return res.status(200).json({
      success: true,
      sheets: tabs,
      nextStep: "Set Settings!B2 (Contest_Start_Date) to YYYY-MM-DD and fill 90 question rows."
    });
  } catch (error) {
    console.error("SETUP_ERROR", error);
    return res.status(500).json({ error: error.message });
  }
};
