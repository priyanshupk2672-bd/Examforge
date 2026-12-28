import type { CbtSection } from '../types';

export interface ExamConfig {
  code: string;
  name: string;
  shortName: string;
  stageLabel: string;
  totalQuestions: number;
  totalMarks: number;
  durationSec: number;
  marksPerQuestion: number;
  negativePerWrong: number;
  verifiedAgainst: string;
  sections: Array<{
    key: CbtSection;
    label: string;
    officialQuestions: number;
    weight: number;
  }>;
}

export const NTPC_CBT1_CONFIG: ExamConfig = {
  code: 'ntpc_cbt1',
  name: 'RRB NTPC Station Master — CBT 1',
  shortName: 'NTPC CBT 1',
  stageLabel: 'CEN 06/2026 pattern',
  totalQuestions: 100,
  totalMarks: 100,
  durationSec: 90 * 60, // 5400 seconds
  marksPerQuestion: 1,
  negativePerWrong: 1 / 3,
  verifiedAgainst:
    'Official pattern summary (100 Qs, 90 min, +1 mark, −1/3 negative marking; Maths 30, Reasoning 30, General Awareness 40). Confirm latest RRB notification before publishing.',
  sections: [
    { key: 'Mathematics', label: 'Mathematics', officialQuestions: 30, weight: 0.3 },
    { key: 'Reasoning', label: 'Reasoning', officialQuestions: 30, weight: 0.3 },
    { key: 'General Awareness', label: 'General Awareness', officialQuestions: 40, weight: 0.4 },
  ],
};

export const SECTION_WEIGHT_MAP: Record<CbtSection, number> = {
  Mathematics: 1.0,
  Reasoning: 1.0,
  'General Awareness': 1.33,
};
