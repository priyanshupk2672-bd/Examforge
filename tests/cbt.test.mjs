import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreAttempt, isAnswerCorrect } from '../server/cbtScoring.js';
import { createStorage } from '../server/storage.js';

const sampleQuestions = [
  {
    id: 'q1',
    examId: 'ntpc_cbt1',
    section: 'Mathematics',
    topic: 'Speed',
    type: 'mcq_single',
    stem: { en: '1+1?', hi: '1+1?' },
    options: [
      { id: 'a', text: { en: '1' } },
      { id: 'b', text: { en: '2' } },
    ],
    answer: 'b',
    explanation: { en: '2' },
    marks: 1,
    negative: 1 / 3,
    difficulty: 1,
    sourceLicense: 'own',
  },
  {
    id: 'q2',
    examId: 'ntpc_cbt1',
    section: 'Mathematics',
    topic: 'Algebra',
    type: 'numeric',
    stem: { en: 'x^2+1/x^2 if x+1/x=5' },
    answer: '23',
    explanation: { en: '25-2=23' },
    marks: 1,
    negative: 1 / 3,
    difficulty: 2,
    sourceLicense: 'own',
  },
  {
    id: 'q3',
    examId: 'ntpc_cbt1',
    section: 'General Awareness',
    topic: 'Polity',
    type: 'mcq_single',
    stem: { en: 'Article 32?' },
    options: [
      { id: 'a', text: { en: 'Remedies' } },
      { id: 'b', text: { en: 'Equality' } },
    ],
    answer: 'a',
    explanation: { en: 'Constitutional remedies' },
    marks: 1,
    negative: 1 / 3,
    difficulty: 1,
    sourceLicense: 'own',
  },
  {
    id: 'q4',
    examId: 'ntpc_cbt1',
    section: 'Reasoning',
    topic: 'Multi',
    type: 'mcq_multi',
    stem: { en: 'Select a and c' },
    options: [
      { id: 'a', text: { en: 'A' } },
      { id: 'b', text: { en: 'B' } },
      { id: 'c', text: { en: 'C' } },
    ],
    answer: ['a', 'c'],
    explanation: { en: 'a and c' },
    marks: 1,
    negative: 1 / 3,
    difficulty: 2,
    sourceLicense: 'own',
  },
];

test('scoreAttempt applies +1 and -1/3 negative marking accurately', () => {
  const report = scoreAttempt({
    questions: sampleQuestions,
    responses: {
      q1: 'b', // correct +1
      q2: '23.0', // numeric correct +1
      q3: 'b', // wrong -0.333...
      q4: null, // skipped 0
    },
    timeMsByQuestion: { q1: 12000, q2: 28000, q3: 8000 },
  });

  assert.equal(report.correct, 2);
  assert.equal(report.wrong, 1);
  assert.equal(report.skipped, 1);
  assert.equal(report.score, 1.67);
  assert.equal(report.penalty, 0.33);
  assert.equal(report.accuracy, 66.67);
  assert.equal(report.sections.length, 3);
});

test('isAnswerCorrect handles mcq_multi order-independently', () => {
  assert.equal(isAnswerCorrect(sampleQuestions[3], ['c', 'a']), true);
  assert.equal(isAnswerCorrect(sampleQuestions[3], ['a']), false);
});

test('saveAttemptIdempotent skips duplicate clientId submissions', async () => {
  const storage = createStorage({
    useFirestore: false,
    dailyLimit: 10,
    timezone: 'Asia/Kolkata',
    projectId: 'test',
    firestoreDatabaseId: 'test',
  });
  const first = await storage.saveAttemptIdempotent({
    clientId: 'att-abc-1',
    packId: 'p1',
    startedAt: new Date().toISOString(),
    submittedAt: new Date().toISOString(),
  });
  const second = await storage.saveAttemptIdempotent({
    clientId: 'att-abc-1',
    packId: 'p1',
    startedAt: new Date().toISOString(),
    submittedAt: new Date().toISOString(),
  });
  assert.equal(first.duplicate, false);
  assert.equal(second.duplicate, true);
});
