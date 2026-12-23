const { getRows, appendRow } = require("./sheets");
const { rebuildScores } = require("./scoring");
const { localDate, localMinute, addDays } = require("./time");

function normalizeLetter(value) {
  const raw = String(value || "").trim().toUpperCase();
  const map = { "أ": "A", "ا": "A", "إ": "A", "آ": "A", "ب": "B", "ج": "C", "د": "D" };
  const normalized = map[raw] || raw;
  return ["A", "B", "C", "D"].includes(normalized) ? normalized : null;
}

async function processComment(event) {
  const value = event.value || {};
  if (value.item !== "comment" || value.verb !== "add") return { ignored: true, reason: "not_new_comment" };

  const postId = value.post_id;
  const commentId = value.comment_id || value.id;
  const from = value.from || {};
  const facebookUserId = from.id;
  const name = from.name || "مشارك";
  const answer = normalizeLetter(value.message);

  if (!postId || !commentId || !facebookUserId || !answer) {
    return { ignored: true, reason: "missing_fields_or_invalid_letter" };
  }

  const [questions, participants, answers] = await Promise.all([
    getRows("Questions"), getRows("Participants"), getRows("Answers")
  ]);
  const question = questions.find(q => String(q.Facebook_Post_ID) === String(postId));
  if (!question || question.Published_Status !== "PUBLISHED") {
    return { ignored: true, reason: "unknown_question_post" };
  }

  if (answers.some(a => String(a.Comment_ID) === String(commentId))) {
    return { ignored: true, reason: "duplicate_comment" };
  }
  const participantId = `FB_${facebookUserId}`;
  if (answers.some(a => a.Question_ID === question.Question_ID && a.Participant_ID === participantId)) {
    return { ignored: true, reason: "already_answered_this_question" };
  }

  const nowDate = localDate();
  const nowMinute = localMinute();
  const closeDate = addDays(String(question.Publish_Date), 1);
  const isBeforeClose = nowDate < closeDate || (nowDate === closeDate && nowMinute < "16:50");
  const isAfterPublish = nowDate > String(question.Publish_Date) ||
    (nowDate === String(question.Publish_Date) && nowMinute >= String(question.Publish_Time || "17:00"));
  if (!isBeforeClose || !isAfterPublish || question.Answer_Status === "CLOSED") {
    return { ignored: true, reason: "answer_window_closed" };
  }

  let participant = participants.find(p => String(p.Facebook_User_ID) === String(facebookUserId));
  if (!participant) {
    participant = {
      Participant_ID: participantId,
      Facebook_User_ID: String(facebookUserId),
      Participant_Name: name,
      Facebook_Profile_URL: from.link || "",
      Registration_Date: `${nowDate} ${nowMinute}`,
      Registration_Status: "ACTIVE"
    };
    await appendRow("Participants", [
      participant.Participant_ID, participant.Facebook_User_ID,
      participant.Participant_Name, participant.Facebook_Profile_URL,
      participant.Registration_Date, participant.Registration_Status
    ]);
  }

  const correct = normalizeLetter(question.Correct_Answer);
  const isCorrect = Boolean(correct && answer === correct);
  const points = isCorrect ? 1 : 0;
  const answerId = `A_${commentId}`;
  await appendRow("Answers", [
    answerId, question.Question_ID, participantId, String(facebookUserId),
    answer, String(commentId), nowDate, nowMinute,
    "TRUE", isCorrect ? "TRUE" : "FALSE", points, "PROCESSED"
  ]);
  await rebuildScores();
  return { accepted: true, correct: isCorrect, points };
}

module.exports = { normalizeLetter, processComment };
