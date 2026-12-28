import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countWords,
  roundIeltsBand,
  computeOverallBand,
  extractJsonObject,
  validateAndNormalizeFeedback,
  buildSampleFeedback,
} from '../server/rubric.js';
import {
  verifyPasscode,
  createSessionToken,
  verifySessionToken,
} from '../server/auth.js';
import { createStorage, getDateKey } from '../server/storage.js';

test('countWords handles whitespace and empty input', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n\t  '), 0);
  assert.equal(countWords('Remote work changes cities.\n\nIt lowers rent.'), 7);
});

test('roundIeltsBand rounds to nearest 0.5 and clamps 0..9', () => {
  assert.equal(roundIeltsBand(6.25), 6.5);
  assert.equal(roundIeltsBand(6.125), 6.0);
  assert.equal(roundIeltsBand(6.75), 7.0);
  assert.equal(roundIeltsBand(10.5), 9.0);
  assert.equal(roundIeltsBand(-1), 0.0);
});

test('computeOverallBand averages all four criteria to IELTS half-band', () => {
  const overall = computeOverallBand({
    taskResponse: { band: 6.5, summary: 'a' },
    coherenceCohesion: { band: 6.0, summary: 'b' },
    lexicalResource: { band: 6.5, summary: 'c' },
    grammaticalRange: { band: 6.0, summary: 'd' },
  });
  assert.equal(overall, 6.5);
});

test('extractJsonObject strips markdown fences cleanly', () => {
  const parsed = extractJsonObject('```json\n{"overallBand": 6.5}\n```');
  assert.deepEqual(parsed, { overallBand: 6.5 });
});

test('validateAndNormalizeFeedback enforces estimate flag, recomputes overall, and verifies quotes', () => {
  const essay = 'Many people believes technology always improve education. However, human teachers provide empathy.';
  const normalized = validateAndNormalizeFeedback(
    {
      overallBand: 9,
      criteria: {
        taskResponse: { band: 6.0, summary: 'Solid position.' },
        coherenceCohesion: { band: 6.0, summary: 'Clear links.' },
        lexicalResource: { band: 6.0, summary: 'Adequate range.' },
        grammaticalRange: { band: 5.5, summary: 'Agreement slips.' },
      },
      mistakes: [
        {
          quote: 'Many people believes technology always improve education.',
          category: 'grammar',
          explanation: 'Subject-verb agreement errors.',
          correction: 'Many people believe technology always improves education.',
        },
        {
          quote: 'This sentence does not appear in the essay at all.',
          category: 'grammar',
          explanation: 'Test non-existent quote.',
          correction: 'Corrected sentence.',
        },
      ],
      topThreeFixes: ['Fix agreement', 'Add examples', 'Vary openings'],
      weakestParagraphRewrite: {
        label: 'Paragraph 1',
        original: essay,
        rewritten: 'While technology enhances classroom learning, human teachers remain irreplaceable.',
        whyBetter: 'Stronger grammar and precision.',
      },
    },
    essay
  );

  assert.equal(normalized.isEstimate, true);
  assert.equal(normalized.overallBand, 6.0);
  assert.equal(normalized.mistakes[0].quoteVerified, true);
  assert.equal(normalized.mistakes[1].quoteVerified, false);
});

test('buildSampleFeedback marks estimate and flags under 250 words', () => {
  const sample = buildSampleFeedback('Short essay text for preview purposes.', 6);
  assert.equal(sample.isEstimate, true);
  assert.match(sample.wordCountPenaltyNote, /250/);
  assert.match(sample.topThreeFixes[0], /SAMPLE/i);
});

test('passcode verification and HMAC session token check', () => {
  assert.equal(verifyPasscode('secret-123', 'secret-123'), true);
  assert.equal(verifyPasscode('wrong', 'secret-123'), false);
  assert.equal(verifyPasscode('', 'secret-123'), false);

  const cfg = { hasPasscode: true, passcode: 'my-pass', sessionSecret: '' };
  const token = createSessionToken(cfg, 1000);
  assert.equal(verifySessionToken(token, cfg, 2000), true);
  assert.equal(verifySessionToken(`${token}x`, cfg, 2000), false);
  assert.equal(verifySessionToken(token, { ...cfg, passcode: 'changed' }, 2000), false);
});

test('daily quota enforces exactly 10/day and supports rollback', async () => {
  const storage = createStorage({
    useFirestore: false,
    dailyLimit: 10,
    timezone: 'Asia/Kolkata',
    projectId: 'test',
    firestoreDatabaseId: 'test',
  });

  for (let i = 1; i <= 10; i++) {
    const res = await storage.reserveQuotaSlot();
    assert.equal(res.allowed, true, `slot ${i} should succeed`);
    assert.equal(res.quota.used, i);
  }
  const eleventh = await storage.reserveQuotaSlot();
  assert.equal(eleventh.allowed, false);
  assert.equal(eleventh.quota.remaining, 0);

  await storage.releaseQuotaSlot(getDateKey('Asia/Kolkata'));
  const retry = await storage.reserveQuotaSlot();
  assert.equal(retry.allowed, true);
  assert.equal(retry.quota.used, 10);
});
