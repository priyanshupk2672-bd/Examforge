import { z } from 'zod';

export const cbtQuestionSchema = z.object({
  id: z.string().min(1).max(80),
  examId: z.string().min(1).max(40).default('ntpc_cbt1'),
  section: z.enum(['Mathematics', 'Reasoning', 'General Awareness']),
  topic: z.string().min(1).max(80),
  type: z.enum(['mcq_single', 'mcq_multi', 'numeric', 'fill_blank']).default('mcq_single'),
  stem: z.object({
    en: z.string().min(1).max(1500),
    hi: z.string().max(1500).optional(),
  }),
  options: z
    .array(
      z.object({
        id: z.string().min(1).max(10),
        text: z.object({
          en: z.string().min(1).max(500),
          hi: z.string().max(500).optional(),
        }),
      })
    )
    .optional(),
  answer: z.union([z.string().min(1).max(100), z.array(z.string().min(1).max(20)).min(1)]),
  explanation: z.object({
    en: z.string().min(1).max(1500),
    hi: z.string().max(1500).optional(),
  }),
  marks: z.number().positive().max(10).default(1),
  negative: z.number().min(0).max(5).default(1 / 3),
  difficulty: z.number().int().min(1).max(5).default(2),
  sourceLicense: z.enum(['own', 'licensed', 'official_public', 'ai_reviewed']).default('own'),
});

export const testPackSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  examCode: z.string().min(1).max(40).default('ntpc_cbt1'),
  title: z.string().min(1).max(160),
  kind: z.enum(['full', 'mini', 'sectional', 'topic', 'daily', 'mistakes']).default('sectional'),
  description: z.string().max(400).optional().default(''),
  durationSec: z.number().int().min(60).max(10800),
  marksPerQuestion: z.number().positive().max(10).default(1),
  negativePerWrong: z.number().min(0).max(5).default(1 / 3),
  sourceLicense: z.enum(['own', 'licensed', 'official_public', 'ai_reviewed']).default('own'),
  version: z.number().int().min(1).default(1),
  questions: z.array(cbtQuestionSchema).min(1).max(150),
});

export const submitAttemptSchema = z.object({
  clientId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  packId: z.string().min(1).max(80),
  packTitle: z.string().min(1).max(160),
  mode: z.enum(['mock', 'sectional', 'daily', 'mistakes', 'custom']).default('mock'),
  startedAt: z.string().datetime({ offset: true }).max(40),
  elapsedSec: z.number().int().min(0).max(14400),
  responses: z.record(z.string().max(80), z.union([z.string().max(200), z.array(z.string().max(20)), z.null()])),
  timeMsByQuestion: z.record(z.string().max(80), z.number().int().min(0).max(3600000)).default({}),
  markedIds: z.array(z.string().max(80)).max(200).default([]),
  questions: z.array(cbtQuestionSchema).min(1).max(150),
});

export function isResponseEmpty(response) {
  if (response === null || response === undefined) return true;
  if (typeof response === 'string') return response.trim().length === 0;
  if (Array.isArray(response)) return response.length === 0;
  return true;
}

export function isAnswerCorrect(question, response) {
  if (isResponseEmpty(response)) return false;

  if (question.type === 'mcq_single') {
    return String(response).trim().toLowerCase() === String(question.answer).trim().toLowerCase();
  }

  if (question.type === 'mcq_multi') {
    if (!Array.isArray(response) || !Array.isArray(question.answer)) return false;
    const expected = [...new Set(question.answer.map((x) => String(x).trim().toLowerCase()))].sort();
    const got = [...new Set(response.map((x) => String(x).trim().toLowerCase()))].sort();
    return expected.length === got.length && expected.every((v, i) => v === got[i]);
  }

  if (question.type === 'numeric') {
    const expectedNum = Number(String(question.answer).trim());
    const gotNum = Number(String(response).trim());
    if (!Number.isFinite(expectedNum) || !Number.isFinite(gotNum)) return false;
    return Math.abs(expectedNum - gotNum) < 1e-4;
  }

  // fill_blank
  return (
    String(response).trim().toLowerCase().replace(/\s+/g, ' ') ===
    String(question.answer).trim().toLowerCase().replace(/\s+/g, ' ')
  );
}

export function roundScore(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function scoreAttempt({ questions, responses = {}, timeMsByQuestion = {} }) {
  let correct = 0;
  let wrong = 0;
  let skipped = 0;
  let grossMarks = 0;
  let penalty = 0;
  let maxScore = 0;

  const sections = {};
  const topics = {};
  const questionResults = [];

  for (const q of questions) {
    const marks = typeof q.marks === 'number' ? q.marks : 1;
    const negative = typeof q.negative === 'number' ? q.negative : 1 / 3;
    maxScore += marks;

    if (!sections[q.section]) {
      sections[q.section] = {
        section: q.section,
        total: 0,
        correct: 0,
        wrong: 0,
        skipped: 0,
        score: 0,
        maxScore: 0,
        timeMs: 0,
      };
    }
    if (!topics[q.topic]) {
      topics[q.topic] = {
        topic: q.topic,
        section: q.section,
        total: 0,
        correct: 0,
        wrong: 0,
        skipped: 0,
        timeMs: 0,
      };
    }

    const resp = responses[q.id];
    const timeMs = Math.max(0, Number(timeMsByQuestion[q.id] || 0));
    sections[q.section].total += 1;
    sections[q.section].maxScore += marks;
    sections[q.section].timeMs += timeMs;
    topics[q.topic].total += 1;
    topics[q.topic].timeMs += timeMs;

    if (isResponseEmpty(resp)) {
      skipped += 1;
      sections[q.section].skipped += 1;
      topics[q.topic].skipped += 1;
      questionResults.push({
        questionId: q.id,
        status: 'skipped',
        isCorrect: false,
        marksAwarded: 0,
        timeMs,
      });
    } else if (isAnswerCorrect(q, resp)) {
      correct += 1;
      grossMarks += marks;
      sections[q.section].correct += 1;
      sections[q.section].score += marks;
      topics[q.topic].correct += 1;
      questionResults.push({
        questionId: q.id,
        status: 'correct',
        isCorrect: true,
        marksAwarded: roundScore(marks),
        timeMs,
      });
    } else {
      wrong += 1;
      penalty += negative;
      sections[q.section].wrong += 1;
      sections[q.section].score -= negative;
      topics[q.topic].wrong += 1;
      questionResults.push({
        questionId: q.id,
        status: 'wrong',
        isCorrect: false,
        marksAwarded: roundScore(-negative),
        timeMs,
      });
    }
  }

  const netScore = roundScore(grossMarks - penalty);
  const attempted = correct + wrong;
  const accuracy = attempted > 0 ? roundScore((correct / attempted) * 100) : 0;

  return {
    totalQuestions: questions.length,
    attempted,
    correct,
    wrong,
    skipped,
    grossMarks: roundScore(grossMarks),
    penalty: roundScore(penalty),
    score: netScore,
    maxScore: roundScore(maxScore),
    accuracy,
    sections: Object.values(sections).map((s) => ({
      ...s,
      score: roundScore(s.score),
      maxScore: roundScore(s.maxScore),
    })),
    topics: Object.values(topics),
    questionResults,
  };
}
