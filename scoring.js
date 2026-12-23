const { getRows, replaceTable, SHEETS } = require("./sheets");
const { localDateTime } = require("./time");

async function rebuildScores() {
  const [participants, answers] = await Promise.all([
    getRows("Participants"), getRows("Answers")
  ]);
  const totals = new Map();
  for (const p of participants) {
    totals.set(p.Participant_ID, {
      id: p.Participant_ID,
      name: p.Participant_Name,
      days: Array(30).fill(0),
      total: 0,
      correct: 0
    });
  }
  const questions = await getRows("Questions");
  const qDay = new Map(questions.map(q => [q.Question_ID, Number(q.Day_Number)]));
  for (const a of answers) {
    const item = totals.get(a.Participant_ID);
    if (!item) continue;
    const points = Number(a.Points || 0);
    const day = qDay.get(a.Question_ID);
    if (day >= 1 && day <= 30) item.days[day - 1] += points;
    item.total += points;
    if (String(a.Is_Correct).toUpperCase() === "TRUE") item.correct += 1;
  }
  const rows = [...totals.values()].map(x => [
    x.id, x.name, ...x.days, x.total, x.correct, localDateTime()
  ]);
  await replaceTable("Scores", SHEETS.Scores, rows);
  return [...totals.values()];
}

module.exports = { rebuildScores };
