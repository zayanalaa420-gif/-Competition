const { getRows, appendRow, updateRow } = require("./sheets");
const { publishPost } = require("./facebook");
const { localDateTime } = require("./time");
const { rankParticipants, saveRanking } = require("./ranking");

async function publishOnce(id, type, day, period, date, time, message) {
  const logs = await getRows("PublicationLog");
  if (logs.some(x => x.Publication_ID === id &&
      ["PUBLISHED", "PENDING"].includes(x.Publication_Status))) {
    return { skipped: true, reason: "already_logged" };
  }
  await appendRow("PublicationLog", [
    id, type, day || "", period || "", date, time, "",
    "PENDING", "", ""
  ]);
  const freshLogs = await getRows("PublicationLog");
  const log = freshLogs.find(x => x.Publication_ID === id);
  try {
    const result = await publishPost(message);
    const row = [
      id, type, day || "", period || "", date, time, result.id || "",
      "PUBLISHED", localDateTime(), ""
    ];
    await updateRow("PublicationLog", log._row, row);
    return { published: true, postId: result.id };
  } catch (error) {
    const row = [
      id, type, day || "", period || "", date, time, "",
      "FAILED", "", String(error.message).slice(0, 500)
    ];
    await updateRow("PublicationLog", log._row, row);
    throw error;
  }
}

function questionMessage(q, day, number) {
  return `مسابقة السؤال اليومي\n\nاليوم ${day} – السؤال ${number}\n\n${q.Question_Text}\n\nأ) ${q.Option_A}\nب) ${q.Option_B}\nج) ${q.Option_C}\nد) ${q.Option_D}\n\nاكتب حرف الاختيار فقط في تعليق واحد. الإجابات تُحتسب حتى الساعة 4:50 مساءً بتوقيت مصر في اليوم التالي.`;
}

async function publishDailyQuestions(day, date) {
  const questions = (await getRows("Questions"))
    .filter(q => Number(q.Day_Number) === day)
    .sort((a, b) => Number(a.Question_Number) - Number(b.Question_Number));
  if (questions.length !== 3) {
    throw new Error(`Day ${day} must have exactly 3 question rows; found ${questions.length}`);
  }
  const results = [];
  for (const q of questions) {
    if (!q.Question_Text || !q.Option_A || !q.Option_B || !q.Option_C || !q.Option_D ||
        !["A", "B", "C", "D"].includes(String(q.Correct_Answer).toUpperCase())) {
      throw new Error(`Question ${q.Question_ID} is incomplete or has invalid Correct_Answer`);
    }
    const id = `QUESTION_${q.Question_ID}`;
    const existing = await getRows("PublicationLog");
    if (existing.some(x => x.Publication_ID === id && ["PUBLISHED", "PENDING"].includes(x.Publication_Status))) {
      results.push({ skipped: true, questionId: q.Question_ID });
      continue;
    }
    const response = await publishOnce(
      id, "QUESTION", day, "", date, "17:00",
      questionMessage(q, day, q.Question_Number)
    );
    if (response.postId) {
      const all = await getRows("Questions");
      const row = all.find(x => x.Question_ID === q.Question_ID);
      await updateRow("Questions", row._row, [
        row.Question_ID, row.Day_Number, row.Question_Number, row.Question_Text,
        row.Option_A, row.Option_B, row.Option_C, row.Option_D, row.Correct_Answer,
        row.Publish_Date || date, "17:00", response.postId, "PUBLISHED",
        row.Answer_Reveal_Status || "PENDING", row.Answer_Status || "OPEN"
      ]);
    }
    results.push(response);
  }
  return results;
}

async function closeDay(day) {
  const rows = await getRows("Questions");
  for (const q of rows.filter(x => Number(x.Day_Number) === day && x.Answer_Status !== "CLOSED")) {
    await updateRow("Questions", q._row, [
      q.Question_ID, q.Day_Number, q.Question_Number, q.Question_Text,
      q.Option_A, q.Option_B, q.Option_C, q.Option_D, q.Correct_Answer,
      q.Publish_Date, q.Publish_Time, q.Facebook_Post_ID, q.Published_Status,
      q.Answer_Reveal_Status, "CLOSED"
    ]);
  }
}

async function revealDayAnswers(day, date) {
  const questions = (await getRows("Questions"))
    .filter(q => Number(q.Day_Number) === day)
    .sort((a, b) => Number(a.Question_Number) - Number(b.Question_Number));
  if (!questions.length) return { skipped: true, reason: "no_questions" };
  const lines = questions.map((q, i) =>
    `${i + 1}. ${q.Question_Text}\nالإجابة الصحيحة: ${String(q.Correct_Answer).toUpperCase()}`
  );
  const result = await publishOnce(
    `DAILY_ANSWERS_${day}`, "DAILY_ANSWERS", day, "", date, "16:55",
    `إجابات أسئلة اليوم ${day}\n\n${lines.join("\n\n")}\n\nبالتوفيق للجميع.`
  );
  if (result.published) {
    for (const q of questions) {
      const fresh = await getRows("Questions");
      const row = fresh.find(x => x.Question_ID === q.Question_ID);
      await updateRow("Questions", row._row, [
        row.Question_ID, row.Day_Number, row.Question_Number, row.Question_Text,
        row.Option_A, row.Option_B, row.Option_C, row.Option_D, row.Correct_Answer,
        row.Publish_Date, row.Publish_Time, row.Facebook_Post_ID, row.Published_Status,
        "PUBLISHED", row.Answer_Status
      ]);
    }
  }
  return result;
}

async function publishResults(type, completedDays, date, scores) {
  const ranked = rankParticipants(scores);
  const period = type === "FINAL" ? 30 : completedDays;
  await saveRanking(type, period, ranked);

  const label = type === "FINAL" ? "الترتيب النهائي للمسابقة" :
    `كشف نقاط أول ${completedDays} أيام`;
  const standings = ranked.length
    ? ranked.map(p => `${p.position}. ${p.name} — ${p.total} نقطة`).join("\n")
    : "لا يوجد مشاركون مسجلون حتى الآن.";
  const winners = ranked.filter(p => p.isWinner);
  const winnerText = winners.length
    ? winners.map(p => `${p.position}. ${p.name} — ${p.total} نقطة`).join("\n")
    : "لا يوجد فائزون مسجلون.";
  await publishOnce(
    `${type}_STANDINGS_${period}`, `${type}_STANDINGS`, "", period,
    date, "17:05", `${label}\n\n${standings}`
  );
  await publishOnce(
    `${type}_WINNERS_${period}`, `${type}_WINNERS`, "", period,
    date, "17:05",
    `${type === "FINAL" ? "الفائزون النهائيون" : "الفائزون في المرحلة"}\n\n${winnerText}\n\nمبروك للفائزين، وشكرًا لجميع المشاركين.`
  );
  return { rankedCount: ranked.length, winnerCount: winners.length };
}

module.exports = {
  publishOnce, publishDailyQuestions, closeDay, revealDayAnswers, publishResults
};
