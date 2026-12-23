const crypto = require("crypto");
const { getConfig } = require("../src/config");
const { processComment } = require("../src/answers");

async function rawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

module.exports = async function handler(req, res) {
  try {
    const c = getConfig();

    if (req.method === "GET") {
      const mode = req.query["hub.mode"];
      const token = req.query["hub.verify_token"];
      const challenge = req.query["hub.challenge"];
      if (mode === "subscribe" && token === c.verifyToken) {
        return res.status(200).send(challenge);
      }
      return res.status(403).send("Webhook verification failed");
    }

    if (req.method !== "POST") return res.status(405).send("Method not allowed");

    const body = await rawBody(req);
    const signature = req.headers["x-hub-signature-256"];
    if (!signature || !String(signature).startsWith("sha256=")) {
      return res.status(401).send("Missing signature");
    }
    const expected = "sha256=" + crypto
      .createHmac("sha256", c.appSecret)
      .update(body)
      .digest("hex");
    const a = Buffer.from(String(signature));
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).send("Invalid signature");
    }

    const payload = JSON.parse(body.toString("utf8"));
    if (payload.object !== "page") return res.status(200).send("Ignored");

    const outcomes = [];
    for (const entry of payload.entry || []) {
      for (const change of entry.changes || []) {
        if (change.field === "feed") {
          outcomes.push(await processComment({ value: change.value || {} }));
        }
      }
    }
    return res.status(200).json({ received: true, processed: outcomes.length });
  } catch (error) {
    console.error("WEBHOOK_ERROR", error);
    return res.status(500).json({ error: "Webhook processing failed" });
  }
};

module.exports.config = {
  api: { bodyParser: false }
};
