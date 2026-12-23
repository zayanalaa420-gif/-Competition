const { getSettings, getRows } = require("./sheets");
const { localDate, localMinute, dayNumber, addDays } = require("./time");
const {
  publishDailyQuestions, closeDay, revealDayAnswers, publishResults
} = require("./publishing");
const { rebuildScores } = require("./scoring");

async function runScheduler(now = new Date()) {
  const settings = await getSettings();
  const startDate = String(settings.Contest_Start_Date || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    throw new Error("Set Settings → Contest_Start_Date in YYYY-MM-DD format before starting.");
  }
  const date = localDate(now);
  const minute = localMinute(now);
  const day = dayNumber(startDate, date);
  if (day < 1 || day > 31) return { status: "outside_contest", day, date, minute };

  const results = [];

  // 4:50 PM: the previous day's answer window ends.
  if (minute >= "16:50" && day >= 2 && day <= 31) {
    await closeDay(day - 1);
    results.push({ task: "close_previous_day", day: day - 1 });
  }

  // 4:55 PM: reveal the previous day's three correct answers in one post.
  if (minute >= "16:55" && day >= 2 && day <= 31) {
    results.push({
      task: "reveal_previous_day",
      day: day - 1,
      result: await revealDayAnswers(day - 1, date)
    });
  }

  // 5:00 PM: publish today's three separate questions (days 1–30 only).
  if (minute >= "17:00" && day >= 1 && day <= 30) {
    const questions = await getRows("Questions");
    const dateForQuestions = addDays(startDate, day - 1);
    for (const q of questions.filter(x => Number(x.Day_Number) === day)) {
      if (q.Publish_Date && q.Publish_Date !== dateForQuestions) {
        throw new Error(`Question ${q.Question_ID} Publish_Date does not match contest calendar.`);
      }
    }
    results.push({
      task: "publish_today_questions",
      day,
      result: await publishDailyQuestions(day, dateForQuestions)
    });
  }

  // 5:05 PM: report only after a full five-day block has closed.
  if (minute >= "17:05" && day >= 6 && day <= 31 && (day - 1) % 5 === 0) {
    const completedDays = day - 1;
    const scores = await rebuildScores();
    const type = completedDays === 30 ? "FINAL" : "PERIODIC";
    results.push({
      task: "publish_results",
      completedDays,
      result: await publishResults(type, completedDays, date, scores)
    });
  }

  return { status: "ok", day, date, minute, tasks: results };
}

module.exports = { runScheduler };
