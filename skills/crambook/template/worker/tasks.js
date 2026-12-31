// The three things the AI does. They run on the server, or in the student's browser when everyone uses their own key.
import { streamAnswer, askJSON, AIError } from './ai.js';
import { chatOptions, quizOptions, cleanQuestion, gradeOptions, cleanGrade } from './chat.js';

export async function chat(env, body, onText, signal) {
  const options = chatOptions(env, body);
  if (!options) throw new AIError('Ask a question first.', 400);
  if (!await streamAnswer(env, options, onText, signal)) throw new AIError('No answer came back. Try again.');
}
/** Is there something to do at all? Asked before a request is counted, so an empty one costs nobody anything. */
export const ready = { chat: chatOptions, grade: gradeOptions, quiz: () => true };
export async function quiz(env, body) {
  const { count, options, fits } = quizOptions(body);
  for (let i = 0; i < 2; i++) {
    const data = await askJSON(env, options);
    if (data?.offTopic) throw new AIError('That topic is not part of this course. Pick one from the list.', 400);
    const questions = (Array.isArray(data?.questions) ? data.questions : []).map(cleanQuestion).filter(q => q && fits(q)).slice(0, count);
    if (questions.length) return { questions };
  }
  throw new AIError('The questions did not come out right. Try again.');
}
export async function grade(env, body) {
  const job = gradeOptions(env, body);
  if (!job) throw new AIError('Write an answer first.', 400);
  const result = cleanGrade(await askJSON(env, job.options), job.marks);
  if (!result) throw new AIError('The marking did not come out right. Try again.');
  return result;
}
