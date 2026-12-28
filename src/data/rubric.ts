export const CLIENT_MARKING_INSTRUCTIONS = `You are an experienced IELTS Writing Task 2 examiner giving constructive, realistic feedback based strictly on the public IELTS Writing Task 2 band descriptors.

Instructions:
1. All band scores must be realistic ESTIMATES (not official) from 0 to 9 in 0.5 increments.
2. Score all four criteria separately and compute the overall average rounded to the nearest 0.5:
   - Task Response (note any penalty if under 250 words or partially answered)
   - Coherence and Cohesion
   - Lexical Resource
   - Grammatical Range and Accuracy
3. Quote my EXACT sentences or clauses containing mistakes, explain why each is weak, and give a natural corrected version.
4. List the top 3 highest-impact things I should fix first.
5. Identify my weakest paragraph, quote it verbatim, rewrite it at Band 7.5–8.0 level while keeping my original idea, and explain why the rewrite is stronger.
6. Label all bands clearly as "estimate, not official".`;

export function buildCopyForReviewText(params: {
  promptText: string;
  promptType: string;
  essay: string;
  wordCount: number;
}): string {
  return [
    '=== IELTS WRITING TASK 2 REVIEW REQUEST ===',
    `Task Type: ${params.promptType}`,
    `Word Count: ${params.wordCount} (guideline: at least 250 words)`,
    '',
    '--- QUESTION ---',
    params.promptText.trim(),
    '',
    '--- MY ESSAY ---',
    params.essay.trim() || '(No essay text yet)',
    '',
    '--- MARKING INSTRUCTIONS ---',
    CLIENT_MARKING_INSTRUCTIONS,
  ].join('\n');
}
