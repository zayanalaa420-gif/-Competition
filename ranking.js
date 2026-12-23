const { getRows, appendRow } = require("./sheets");
const { localDateTime } = require("./time");

function rankParticipants(items) {
  const sorted = [...items].sort((a, b) =>
    b.total - a.total || a.name.localeCompare(b.name, "ar")
  );
  let previous = null;
  let position = 0;
  return sorted.map((item, index) => {
    if (previous === null || item.total !== previous) position = index + 1;
    previous = item.total;
    return { ...item, position, isWinner: position <= 3 };
  });
}

async function saveRanking(type, period, ranked) {
  const existing = await getRows("Rankings");
  const rankingId = `${type}_${period}`;
  if (existing.some(r => r.Ranking_ID === rankingId)) return;
  const date = localDateTime();
  for (const p of ranked) {
    await appendRow("Rankings", [
      rankingId, type, period, p.id, p.name, p.total,
      p.position, p.isWinner ? "TRUE" : "FALSE", date
    ]);
  }
}

module.exports = { rankParticipants, saveRanking };
