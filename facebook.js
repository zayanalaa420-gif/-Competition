const { getConfig } = require("./config");

async function graphRequest(path, method = "GET", params = {}) {
  const c = getConfig();
  const url = new URL(`https://graph.facebook.com/${c.graphVersion}/${path}`);
  const options = { method };
  if (method === "GET") {
    Object.entries({ ...params, access_token: c.pageAccessToken }).forEach(([k, v]) =>
      url.searchParams.set(k, String(v))
    );
  } else {
    const body = new URLSearchParams({ ...params, access_token: c.pageAccessToken });
    options.headers = { "Content-Type": "application/x-www-form-urlencoded" };
    options.body = body;
  }
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok || data.error) {
    throw new Error(data.error?.message || `Meta API request failed: ${response.status}`);
  }
  return data;
}

async function publishPost(message) {
  const c = getConfig();
  return graphRequest(`${c.pageId}/feed`, "POST", { message });
}

module.exports = { graphRequest, publishPost };
