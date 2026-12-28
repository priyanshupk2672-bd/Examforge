import type { WritingPrompt } from '../types';

export const TASK2_PROMPTS: WritingPrompt[] = [
  {
    id: 't2-01-remote-cities',
    number: 1,
    title: 'Remote Work & Regional Growth',
    topic: 'Work & Urbanisation',
    type: 'Opinion',
    prompt:
      'More professionals are now able to work remotely from smaller towns instead of relocating to crowded capital cities. To what extent do you agree that this trend brings greater benefits to society than drawbacks?',
    focusTip:
      'Take a clear position in your introduction and weigh both economic dispersal and social/infrastructure trade-offs.',
  },
  {
    id: 't2-02-ai-classrooms',
    number: 2,
    title: 'AI Tutors vs. Human Teachers',
    topic: 'Education & Technology',
    type: 'Discuss Both Views',
    prompt:
      'Some educators believe artificial intelligence tutors will soon replace much of the classroom instruction currently delivered by teachers, while others argue that human mentorship remains irreplaceable. Discuss both views and give your own opinion.',
    focusTip:
      'Give fair development to both sides before stating a nuanced, unmistakable opinion tied to your arguments.',
  },
  {
    id: 't2-03-repair-laws',
    number: 3,
    title: 'Right-to-Repair Legislation',
    topic: 'Consumer Policy',
    type: 'Advantages & Disadvantages',
    prompt:
      'Several governments have introduced laws requiring electronics manufacturers to make spare parts and repair guides available to the public. Do the advantages of such regulations outweigh the disadvantages?',
    focusTip:
      'Compare environmental waste and consumer savings against manufacturing costs, safety, and innovation concerns.',
  },
  {
    id: 't2-04-urban-heat',
    number: 4,
    title: 'Rising Heat in Fast-Growing Cities',
    topic: 'Environment',
    type: 'Problem & Solution',
    prompt:
      'Rapidly expanding cities around the world are experiencing dangerously high summer temperatures compared with nearby rural areas. What are the main causes of this problem, and what practical measures can municipal authorities take to reduce it?',
    focusTip:
      'Pair specific causes (heat-retaining surfaces, loss of shade) directly with feasible city-level solutions.',
  },
  {
    id: 't2-05-cashless-divide',
    number: 5,
    title: 'Going Fully Cashless',
    topic: 'Economy & Inclusion',
    type: 'Opinion',
    prompt:
      'Digital payments have made everyday transactions faster and more transparent, yet eliminating cash entirely could leave certain groups behind. Should societies aim to become completely cashless? Give reasons for your answer.',
    focusTip:
      'Address convenience and fraud reduction alongside elderly citizens, rural connectivity, and privacy.',
  },
  {
    id: 't2-06-short-form-reading',
    number: 6,
    title: 'Short-Form Video & Deep Reading',
    topic: 'Media & Culture',
    type: 'Two-Part Question',
    prompt:
      'Many young adults now consume news and educational content through short video clips rather than long articles or books. Why is this shift happening, and how does it affect the way people think and learn?',
    focusTip:
      'Answer both questions evenly — one body paragraph on drivers, one on cognitive/learning consequences.',
  },
  {
    id: 't2-07-public-transit-fares',
    number: 7,
    title: 'Free Public Transport',
    topic: 'Transport & Policy',
    type: 'Discuss Both Views',
    prompt:
      'Some city planners propose making public buses and trains free for all residents to cut traffic congestion and pollution. Others argue that collecting fares is essential to maintain service quality and safety. Discuss both views and state your opinion.',
    focusTip:
      'Explore funding trade-offs honestly — free fares need tax revenue that competes with maintenance and expansion.',
  },
  {
    id: 't2-08-preventive-health',
    number: 8,
    title: 'Taxing Ultra-Processed Food',
    topic: 'Public Health',
    type: 'Advantages & Disadvantages',
    prompt:
      'In an effort to curb lifestyle diseases, some countries impose higher taxes on sugary drinks and ultra-processed foods. What are the advantages and disadvantages of using taxation to change people’s diets?',
    focusTip:
      'Notice the wording does not ask whether one outweighs the other — present balanced pros and cons clearly.',
  },
  {
    id: 't2-09-youth-skills-gap',
    number: 9,
    title: 'Degree Inflation & Job Readiness',
    topic: 'Employment',
    type: 'Problem & Solution',
    prompt:
      'Despite record numbers of university graduates, many employers report difficulty finding candidates with practical workplace skills. Why does this gap exist, and how can universities and industries work together to close it?',
    focusTip:
      'Avoid vague fixes like "improve education"; propose concrete mechanisms such as apprenticeships or curriculum review.',
  },
  {
    id: 't2-10-museum-artifacts',
    number: 10,
    title: 'Digital vs. Physical Museums',
    topic: 'Arts & Heritage',
    type: 'Two-Part Question',
    prompt:
      'High-resolution virtual tours now allow anyone with a smartphone to inspect historical collections from home. Why do people still choose to visit physical museums, and should public money continue to fund museum buildings?',
    focusTip:
      'Connect the sensory and communal experience of museums to the public-funding question with clear logic.',
  },
];

export const QUESTION_TYPES = [
  'All',
  'Opinion',
  'Discuss Both Views',
  'Advantages & Disadvantages',
  'Problem & Solution',
  'Two-Part Question',
] as const;

export function getPromptById(id: string): WritingPrompt | undefined {
  return TASK2_PROMPTS.find((p) => p.id === id);
}
