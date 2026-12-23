const { google } = require("googleapis");
const { getConfig } = require("./config");

const SHEETS = {
  Settings: ["Setting_Name", "Setting_Value"],
  Questions: [
    "Question_ID", "Day_Number", "Question_Number", "Question_Text",
    "Option_A", "Option_B", "Option_C", "Option_D", "Correct_Answer",
    "Publish_Date", "Publish_Time", "Facebook_Post_ID", "Published_Status",
    "Answer_Reveal_Status", "Answer_Status"
  ],
  Participants: [
    "Participant_ID", "Facebook_User_ID", "Participant_Name",
    "Facebook_Profile_URL", "Registration_Date", "Registration_Status"
  ],
  Answers: [
    "Answer_ID", "Question_ID", "Participant_ID", "Facebook_User_ID",
    "Answer_Text", "Comment_ID", "Answer_Date", "Answer_Time",
    "Is_Valid", "Is_Correct", "Points", "Processing_Status"
  ],
  Scores: [
    "Participant_ID", "Participant_Name",
    ...Array.from({ length: 30 }, (_, i) => `Day_${i + 1}_Points`),
    "Total_Points", "Correct_Answers", "Last_Updated"
  ],
  Rankings: [
    "Ranking_ID", "Ranking_Type", "Period_Number", "Participant_ID",
    "Participant_Name", "Total_Points", "Position", "Is_Winner", "Calculation_Date"
  ],
  PublicationLog: [
    "Publication_ID", "Publication_Type", "Day_Number", "Period_Number",
    "Scheduled_Date", "Scheduled_Time", "Facebook_Post_ID",
    "Publication_Status", "Published_At", "Error_Message"
  ]
};

let sheetsClient;
async function client() {
  if (sheetsClient) return sheetsClient;
  const c = getConfig();
  const auth = new google.auth.JWT({
    email: c.serviceAccountEmail,
    key: c.privateKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"]
  });
  sheetsClient = google.sheets({ version: "v4", auth });
  return sheetsClient;
}

async function getRows(tab) {
  const api = await client();
  const res = await api.spreadsheets.values.get({
    spreadsheetId: getConfig().sheetId,
    range: `${tab}!A:AZ`
  });
  const values = res.data.values || [];
  if (!values.length) return [];
  const headers = values[0];
  return values.slice(1).filter(row => row.some(v => v !== "")).map((row, idx) => {
    const obj = { _row: idx + 2 };
    headers.forEach((h, i) => obj[h] = row[i] ?? "");
    return obj;
  });
}

async function appendRow(tab, values) {
  const api = await client();
  await api.spreadsheets.values.append({
    spreadsheetId: getConfig().sheetId,
    range: `${tab}!A:AZ`,
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [values] }
  });
}

async function updateRow(tab, rowNumber, values) {
  const api = await client();
  const endCol = columnName(values.length);
  await api.spreadsheets.values.update({
    spreadsheetId: getConfig().sheetId,
    range: `${tab}!A${rowNumber}:${endCol}${rowNumber}`,
    valueInputOption: "RAW",
    requestBody: { values: [values] }
  });
}

async function replaceTable(tab, headers, rows) {
  const api = await client();
  await api.spreadsheets.values.clear({
    spreadsheetId: getConfig().sheetId,
    range: `${tab}!A:AZ`
  });
  await api.spreadsheets.values.update({
    spreadsheetId: getConfig().sheetId,
    range: `${tab}!A1`,
    valueInputOption: "RAW",
    requestBody: { values: [headers, ...rows] }
  });
}

function columnName(n) {
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

async function getSettings() {
  const rows = await getRows("Settings");
  return Object.fromEntries(rows.map(r => [r.Setting_Name, r.Setting_Value]));
}

async function ensureTabs() {
  const api = await client();
  const id = getConfig().sheetId;
  const meta = await api.spreadsheets.get({ spreadsheetId: id });
  const existing = new Set((meta.data.sheets || []).map(s => s.properties.title));
  const requests = Object.keys(SHEETS).filter(t => !existing.has(t)).map(title => ({
    addSheet: { properties: { title } }
  }));
  if (requests.length) await api.spreadsheets.batchUpdate({ spreadsheetId: id, requestBody: { requests } });

  for (const [tab, headers] of Object.entries(SHEETS)) {
    const res = await api.spreadsheets.values.get({ spreadsheetId: id, range: `${tab}!A1:AZ1` });
    if (!res.data.values || !res.data.values.length || !res.data.values[0].length) {
      await api.spreadsheets.values.update({
        spreadsheetId: id, range: `${tab}!A1`,
        valueInputOption: "RAW", requestBody: { values: [headers] }
      });
    }
  }

  const settings = await getRows("Settings");
  if (!settings.length) {
    const defaults = [
      ["Contest_Start_Date", ""],
      ["Contest_Duration", "30"],
      ["Questions_Per_Day", "3"],
      ["Daily_Publish_Time", "17:00"],
      ["Answers_Close_Time", "16:50"],
      ["Answers_Reveal_Time", "16:55"],
      ["Results_Publish_Time", "17:05"],
      ["Timezone", "Africa/Cairo"],
      ["Points_Per_Correct", "1"],
      ["Answer_Limit", "1"],
      ["Answer_Deadline_Hours", "24"],
      ["Ranking_Interval_Days", "5"]
    ];
    const api2 = await client();
    await api2.spreadsheets.values.update({
      spreadsheetId: id, range: "Settings!A2",
      valueInputOption: "RAW", requestBody: { values: defaults }
    });
  }
  return Object.keys(SHEETS);
}

module.exports = { SHEETS, client, getRows, appendRow, updateRow, replaceTable, getSettings, ensureTabs };
