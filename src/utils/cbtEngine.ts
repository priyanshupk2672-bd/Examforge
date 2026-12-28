import { SECTION_WEIGHT_MAP } from '../data/ntpcConfig';
import type {
  CbtAttemptRecord,
  CbtQuestion,
  CbtResponseValue,
  CbtScoreReport,
  CbtSection,
  PaletteState,
  TestPack,
  TopicMasteryMetric,
} from '../types';

export function isResponseEmpty(resp: CbtResponseValue | undefined): boolean {
  if (resp === null || resp === undefined) return true;
  if (typeof resp === 'string') return resp.trim().length === 0;
  if (Array.isArray(resp)) return resp.length === 0;
  return true;
}

export function getPaletteState(params: {
  questionId: string;
  visitedIds: Set<string>;
  markedIds: Set<string>;
  responses: Record<string, CbtResponseValue>;
}): PaletteState {
  const { questionId, visitedIds, markedIds, responses } = params;
  const hasAnswer = !isResponseEmpty(responses[questionId]);
  const isMarked = markedIds.has(questionId);
  if (hasAnswer && isMarked) return 'answered_marked';
  if (hasAnswer) return 'answered';
  if (isMarked) return 'marked';
  if (visitedIds.has(questionId)) return 'not_answered';
  return 'not_visited';
}

export function isAnswerCorrect(question: CbtQuestion, response: CbtResponseValue | undefined): boolean {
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
    const a = Number(String(question.answer).trim());
    const b = Number(String(response).trim());
    return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-4;
  }
  return (
    String(response).trim().toLowerCase().replace(/\s+/g, ' ') ===
    String(question.answer).trim().toLowerCase().replace(/\s+/g, ' ')
  );
}

export function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function scoreAttemptClient(params: {
  questions: CbtQuestion[];
  responses: Record<string, CbtResponseValue>;
  timeMsByQuestion: Record<string, number>;
}): CbtScoreReport {
  const { questions, responses, timeMsByQuestion } = params;
  let correct = 0;
  let wrong = 0;
  let skipped = 0;
  let grossMarks = 0;
  let penalty = 0;
  let maxScore = 0;

  const sections: Record<string, CbtScoreReport['sections'][number]> = {};
  const topics: Record<string, CbtScoreReport['topics'][number]> = {};
  const questionResults: CbtScoreReport['questionResults'] = [];

  for (const q of questions) {
    const marks = q.marks ?? 1;
    const neg = q.negative ?? 1 / 3;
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
        marksAwarded: round2(marks),
        timeMs,
      });
    } else {
      wrong += 1;
      penalty += neg;
      sections[q.section].wrong += 1;
      sections[q.section].score -= neg;
      topics[q.topic].wrong += 1;
      questionResults.push({
        questionId: q.id,
        status: 'wrong',
        isCorrect: false,
        marksAwarded: round2(-neg),
        timeMs,
      });
    }
  }

  const attempted = correct + wrong;
  return {
    totalQuestions: questions.length,
    attempted,
    correct,
    wrong,
    skipped,
    grossMarks: round2(grossMarks),
    penalty: round2(penalty),
    score: round2(grossMarks - penalty),
    maxScore: round2(maxScore),
    accuracy: attempted > 0 ? round2((correct / attempted) * 100) : 0,
    sections: Object.values(sections).map((s) => ({
      ...s,
      score: round2(s.score),
      maxScore: round2(s.maxScore),
    })),
    topics: Object.values(topics),
    questionResults,
  };
}

/**
 * SPEC.md Section 6 mastery formula:
 *   mastery = (correct_w + 1) / (attempts_w + 2)
 * with exponential decay half-life ~14 days so recent performance matters most.
 */
export function computeTopicMastery(
  attempts: CbtAttemptRecord[],
  nowMs = Date.now()
): TopicMasteryMetric[] {
  const HALF_LIFE_DAYS = 14;
  const buckets = new Map<
    string,
    {
      topic: string;
      section: CbtSection;
      rawAttempts: number;
      rawCorrect: number;
      weightedAttempts: number;
      weightedCorrect: number;
      totalTimeMs: number;
      lastPracticedAt: string;
    }
  >();

  for (const att of attempts) {
    if (att.status !== 'submitted' || !att.report) continue;
    const submittedMs = Date.parse(att.submittedAt || att.startedAt) || nowMs;
    const ageDays = Math.max(0, (nowMs - submittedMs) / (1000 * 60 * 60 * 24));
    const decay = Math.pow(0.5, ageDays / HALF_LIFE_DAYS);

    for (const q of att.questions) {
      const qr = att.report.questionResults.find((r) => r.questionId === q.id);
      if (!qr) continue;

      let b = buckets.get(q.topic);
      if (!b) {
        b = {
          topic: q.topic,
          section: q.section,
          rawAttempts: 0,
          rawCorrect: 0,
          weightedAttempts: 0,
          weightedCorrect: 0,
          totalTimeMs: 0,
          lastPracticedAt: att.submittedAt || att.startedAt,
        };
        buckets.set(q.topic, b);
      }

      if (qr.status !== 'skipped') {
        b.rawAttempts += 1;
        b.weightedAttempts += decay;
        b.totalTimeMs += qr.timeMs;
        if (qr.isCorrect) {
          b.rawCorrect += 1;
          b.weightedCorrect += decay;
        }
      }
      if ((att.submittedAt || att.startedAt) > b.lastPracticedAt) {
        b.lastPracticedAt = att.submittedAt || att.startedAt;
      }
    }
  }

  return [...buckets.values()]
    .map((b) => ({
      topic: b.topic,
      section: b.section,
      attempts: b.rawAttempts,
      correct: b.rawCorrect,
      accuracyPct: b.rawAttempts > 0 ? Math.round((b.rawCorrect / b.rawAttempts) * 100) : 0,
      avgTimeSec: b.rawAttempts > 0 ? round2(b.totalTimeMs / 1000 / b.rawAttempts) : 0,
      mastery: round2((b.weightedCorrect + 1) / (b.weightedAttempts + 2)),
      examWeight: SECTION_WEIGHT_MAP[b.section] ?? 1,
      lastPracticedAt: b.lastPracticedAt,
    }))
    .sort((a, b) => a.mastery - b.mastery);
}

export function computeReadinessEstimate(metrics: TopicMasteryMetric[]): number {
  if (metrics.length === 0) return 0;
  let weightedSum = 0;
  let totalWeight = 0;
  for (const m of metrics) {
    weightedSum += m.mastery * m.examWeight;
    totalWeight += m.examWeight;
  }
  return totalWeight > 0 ? Math.round((weightedSum / totalWeight) * 100) : 0;
}

export function formatPackSizeKb(pack: TestPack): string {
  const bytes = new Blob([JSON.stringify(pack)]).size;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

// ---- RFC-4180 CSV parser & question-pack validator ----

export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

const VALID_SECTIONS = new Set<CbtSection>(['Mathematics', 'Reasoning', 'General Awareness']);

function normalizeSection(raw: string): CbtSection | null {
  const val = raw.trim().toLowerCase();
  if (val.startsWith('math')) return 'Mathematics';
  if (val.includes('reason') || val.includes('intel')) return 'Reasoning';
  if (val.includes('general') || val === 'ga' || val.includes('aware')) return 'General Awareness';
  return VALID_SECTIONS.has(raw as CbtSection) ? (raw as CbtSection) : null;
}

export function buildTemplateCsv(): string {
  return [
    'section,topic,type,stem_en,stem_hi,option_a_en,option_a_hi,option_b_en,option_b_hi,option_c_en,option_c_hi,option_d_en,option_d_hi,correct_option,explanation_en,explanation_hi,difficulty,source_license',
    'Mathematics,Percentages,mcq_single,"What is 15% of 200?","200 का 15% क्या है?","20","20","25","25","30","30","35","35",c,"15/100 × 200 = 30.","15/100 × 200 = 30।",1,own',
    'General Awareness,Geography,mcq_single,"Which river is called Dakshin Ganga?","किस नदी को दक्षिण गंगा कहा जाता है?","Krishna","कृष्णा","Godavari","गोदावरी","Kaveri","कावेरी","Mahanadi","महानदी",b,"Godavari is the longest peninsular river.","गोदावरी प्रायद्वीपीय भारत की सबसे लंबी नदी है।",1,own',
  ].join('\n');
}

export function parseQuestionImportFile(params: {
  text: string;
  fileName: string;
  packTitle: string;
  durationMinutes: number;
  sourceLicense: CbtQuestion['sourceLicense'];
}): { pack: TestPack; warnings: string[] } {
  const warnings: string[] = [];
  const trimmed = params.text.trim();
  const isJson = params.fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[');
  const packId = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const questions: CbtQuestion[] = [];

  if (isJson) {
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.questions)
        ? parsed.questions
        : null;
    if (!list) {
      throw new Error('JSON must be an array of questions or a TestPack object with a "questions" array.');
    }
    list.forEach((raw: Record<string, unknown>, idx: number) => {
      const section = normalizeSection(String(raw.section || ''));
      if (!section) {
        warnings.push(`Row ${idx + 1}: invalid section "${String(raw.section || '')}", skipped.`);
        return;
      }
      const stemObj = raw.stem as { en?: string; hi?: string } | undefined;
      const stemEn = typeof raw.stem === 'string' ? raw.stem : String(stemObj?.en || '');
      if (!stemEn.trim()) {
        warnings.push(`Row ${idx + 1}: missing English stem, skipped.`);
        return;
      }
      const expObj = raw.explanation as { en?: string; hi?: string } | undefined;
      const expEn = typeof raw.explanation === 'string' ? raw.explanation : String(expObj?.en || 'No explanation provided.');
      const type = (['mcq_single', 'mcq_multi', 'numeric', 'fill_blank'].includes(String(raw.type))
        ? String(raw.type)
        : 'mcq_single') as CbtQuestion['type'];

      const rawOptions = Array.isArray(raw.options) ? raw.options : undefined;
      const options = rawOptions?.map((o: { id?: string; text?: string | { en?: string; hi?: string } }, oi: number) => ({
        id: String(o.id || String.fromCharCode(97 + oi)).toLowerCase(),
        text:
          typeof o.text === 'string'
            ? { en: o.text }
            : { en: String(o.text?.en || ''), hi: o.text?.hi ? String(o.text.hi) : undefined },
      }));

      questions.push({
        id: String(raw.id || `${packId}-q${idx + 1}`),
        examId: 'ntpc_cbt1',
        section,
        topic: String(raw.topic || section),
        type,
        stem: { en: stemEn, hi: stemObj?.hi ? String(stemObj.hi) : undefined },
        options,
        answer: Array.isArray(raw.answer)
          ? raw.answer.map((a) => String(a).toLowerCase())
          : String(raw.answer || '').trim(),
        explanation: { en: expEn, hi: expObj?.hi ? String(expObj.hi) : undefined },
        marks: Number(raw.marks) > 0 ? Number(raw.marks) : 1,
        negative: Number(raw.negative) >= 0 ? Number(raw.negative) : 1 / 3,
        difficulty: Math.min(5, Math.max(1, Math.round(Number(raw.difficulty) || 2))),
        sourceLicense: params.sourceLicense,
      });
    });
  } else {
    const rows = parseCsvRows(trimmed);
    if (rows.length < 2) {
      throw new Error('CSV must contain a header row and at least one question row.');
    }
    const headers = rows[0].map((h) => h.toLowerCase().trim());
    const idxOf = (name: string) => headers.indexOf(name);

    for (let r = 1; r < rows.length; r++) {
      const cols = rows[r];
      const get = (name: string) => {
        const i = idxOf(name);
        return i >= 0 ? (cols[i] || '').trim() : '';
      };

      const section = normalizeSection(get('section'));
      if (!section) {
        warnings.push(`Row ${r + 1}: invalid section "${get('section')}", skipped.`);
        continue;
      }
      const stemEn = get('stem_en');
      const answer = get('correct_option');
      if (!stemEn || !answer) {
        warnings.push(`Row ${r + 1}: missing stem_en or correct_option, skipped.`);
        continue;
      }

      const qType = (['mcq_single', 'mcq_multi', 'numeric', 'fill_blank'].includes(get('type'))
        ? get('type')
        : 'mcq_single') as CbtQuestion['type'];

      const opts = ['a', 'b', 'c', 'd']
        .map((id) => {
          const en = get(`option_${id}_en`);
          const hi = get(`option_${id}_hi`);
          return en ? { id, text: { en, hi: hi || undefined } } : null;
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      questions.push({
        id: `${packId}-q${r}`,
        examId: 'ntpc_cbt1',
        section,
        topic: get('topic') || section,
        type: qType,
        stem: { en: stemEn, hi: get('stem_hi') || undefined },
        options: qType.startsWith('mcq') ? opts : undefined,
        answer: qType === 'mcq_multi' ? answer.split(/[;|]/).map((s) => s.trim().toLowerCase()) : answer.toLowerCase(),
        explanation: {
          en: get('explanation_en') || 'Explanation not supplied.',
          hi: get('explanation_hi') || undefined,
        },
        marks: 1,
        negative: 1 / 3,
        difficulty: Math.min(5, Math.max(1, Number.parseInt(get('difficulty') || '2', 10) || 2)),
        sourceLicense: (['own', 'licensed', 'official_public', 'ai_reviewed'].includes(get('source_license'))
          ? get('source_license')
          : params.sourceLicense) as CbtQuestion['sourceLicense'],
      });
    }
  }

  if (questions.length === 0) {
    throw new Error(`No valid questions found. ${warnings.slice(0, 2).join(' ')}`);
  }

  const safeMinutes = Math.max(1, Math.min(180, Math.round(params.durationMinutes) || Math.ceil(questions.length * 0.9)));

  return {
    pack: {
      id: packId,
      examCode: 'ntpc_cbt1',
      title: params.packTitle.trim() || params.fileName.replace(/\.(csv|json)$/i, ''),
      kind: 'sectional',
      description: `Imported pack (${questions.length} questions, provenance: ${params.sourceLicense}).`,
      durationSec: safeMinutes * 60,
      marksPerQuestion: 1,
      negativePerWrong: 1 / 3,
      sourceLicense: params.sourceLicense,
      version: 1,
      questions,
      downloadedAt: Date.now(),
      isCustom: true,
    },
    warnings,
  };
}
