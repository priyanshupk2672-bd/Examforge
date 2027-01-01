# ExamForge merged build brief

Jan 1, 2027 · @Daniel

## Goal and tracks

ExamForge is one private study app for one person, used on a Samsung tablet and phone. Station Master comes first because its CBT is tentatively set for the first week of February 2027.

| Track | Priority | Teaching language | What it covers |
| --- | --- | --- | --- |
| Station Master (CEN 08/2026) | 1 | Hinglish | Mocks, daily drills, Mistake Book, CBAT practice |
| Speaking | 2 | English, help in Hinglish | The full ELSA-style setup: units, practice, feedback, role-play |
| IELTS | 2 | English | Speaking and writing tests, built on the Speaking track |
| CUET PG | 3, backup | English | Flashcards, spaced repetition, diagrams |

The app has five tabs:

- **Today:** days left, today’s tasks and revision due
- **Learn:** units and lessons for the chosen track
- **Tests:** mocks, sectional tests, results and the Mistake Book
- **Speak:** pronunciation, shadowing, role-play and IELTS speaking
- **Progress:** accuracy, speed, weak topics, weak sounds and streak

## Technical setup

Build an installable web app in React and TypeScript. It replaces the Flutter plan in SPEC.md, because there is no laptop to build and install Android packages with.

- **Storage:** IndexedDB on the device, working offline
- **Backup:** one-tap export and import of a single file from Phase 1, with a reminder after seven days without a backup
- **Content:** questions, lessons and exam rules in JSON files checked by a schema, never inside screen code
- **Exam rules:** marks, timing and sections in one config file per exam
- **Speech, free version:** Chrome’s speech recognition and the device’s read-aloud voices. Chrome may send audio to its online service, and it reports words, not individual sounds
- **Speech, upgrade:** a scorer that grades individual sounds, such as Azure Speech, behind the same interface
- **AI without a key:** the app copies a ready prompt, I paste it into Claude, then paste the JSON answer back
- **AI with a key:** a small server holds the key and enforces daily limits

### Data kept

| Record | Holds |
| --- | --- |
| Question | Track, topic, text in each language, options, answer, explanation, source, checked or not |
| Test and answer | Answers, time per question, marked for review, score by topic |
| Mistake | Question, reason, next review date, times corrected |
| Lesson and exercise | Unit, type, target text, phonetics |
| Speaking attempt | Exercise, words heard, score, date, recording if kept |
| Conversation | Scenario, turns, corrections, summary |
| Card | Front, back, hidden labels, next review date |
| Day | Questions, sentences spoken, minutes, streak |

## Station Master track

The CBT has 100 questions for 100 marks in 120 minutes, with 1/3 mark off for a wrong answer. These figures come from [an exam-pattern page](https://career.aglasem.com/railway/rrb-station-master/syllabus) and still need checking against the official CEN 08/2026 PDF.

| Part | Marks |
| --- | --- |
| Basic science, maths, analytical capability and data interpretation | 60 |
| Logical capability, with English reading comprehension | 20 |
| Mental reasoning | 20 |

### Hinglish rules

- Explanations, hints and drills use Hindi in Roman script, in short everyday sentences
- Technical terms, units and formulas stay in English
- English reading passages and their questions stay in English
- Topic practice and daily drills can show the question itself in Hinglish. Full mocks open in English with a one-tap Hindi view, because the real paper will not be in Hinglish, and the review afterwards is in Hinglish

Example: “Train ki speed 72 km/h hai. Pehle isse m/s mein badlo: 72 × 5/18 = 20 m/s. Ab time = distance ÷ speed.”

### Features

- **Mock screen:** question palette, timer, mark for review, autosave, submit, resume after a crash
- **Results:** score, accuracy, time and marks lost, by topic
- **Mistake Book:** each mistake tagged concept, calculation, misread or out of time, then repeated until correct twice
- **Skip or attempt trainer:** marks gained and lost by guessing
- **Daily drill:** 20 minutes built from weak topics
- **CBAT practice:** aptitude drills after the CBT. A T-score of 42 is needed in every battery, and the app must never claim to predict it

## Speaking track

The complete ELSA-style setup stays in the app. ELSA is a reference for structure only: the name, colours, mascot, artwork, lessons and wording must be original.

| Part | What it does |
| --- | --- |
| Units and lessons | Themed units of 4 to 8 lessons: pronunciation, vocabulary, grammar, conversation |
| Practice screen | Sentence, phonetics, normal and slow audio, large mic button |
| Feedback | Overall score, each word marked good, close or missed, one tip, and my recording beside the model audio |
| Shadowing | Listen, speak along, compare |
| Role-play | Chosen or self-made scenarios, two suggested replies, corrections kept apart from the chat, and a summary |
| Coaches | Four to start: pronunciation, everyday English, interview, IELTS examiner |
| Speech check | Speak freely for one to two minutes, then get a transcript, pace, filler words and grammar fixes |
| Dictionary | Look up a word, hear it, practise it |
| Progress | Weak sounds, skill chart, seven-day activity |
| Motivation | Daily goal, streak and XP |

### Two levels of scoring

1. **Free:** compares the words Chrome understood with the target sentence. Label this “words understood”, never “pronunciation score”.
2. **Upgrade:** scores individual sounds, stress and fluency. Ask me first, since the account may need a card.

With the free level, sound tips come from a fixed guide for the words missed. The skill chart shows only what has really been measured.

## IELTS track

The test is IELTS Academic. It reuses the Speaking track’s recorder, transcript and role-play. [Bandwise](https://claude.ai/artifact/BRk5Ewz3zFdhipscDjYQ4R) already exists for IELTS, so link to it first and move over only the parts worth keeping.

- **Speaking:** Part 1 questions, a Part 2 cue card with one minute to prepare and two to speak, Part 3 discussion
- **Writing:** Academic Task 1 (describe a chart, table, map or process; 20 minutes, at least 150 words) and Task 2 (essay; 40 minutes, at least 250 words). Start with 10 original questions for each, with live word count, spellcheck off and autosave
- **Feedback:** estimated bands for each criterion, marked “estimate, not official”, with quoted mistakes, the top three fixes and the weakest paragraph rewritten
- **Limit:** pronunciation gets no band from a transcript alone
- **Format:** typed on screen, since [India’s last paper tests were in August 2026](https://www.deccanchronicle.com/nation/ielts-goes-digital-in-india-what-changes-for-test-takers-from-september-2026-1972079)

## CUET PG track

CUET PG is a backup, so it gets a small, useful version built last.

- Flashcards with spaced repetition
- Image occlusion: hide labels on biology diagrams
- Topic tests through the same test screen
- Cards made from my notes and PDFs, each showing its source page

## Build phases and prompts

Finish Phases 1 and 2 by about 12 January, then stop building and study until the CBT. Give Claude Code one prompt at a time, approve its plan, test on the tablet, then move on.

### Phase 0: set the plan

```
Read BRIEF.md and the existing repository. List your assumptions, conflicts with the old SPEC.md, and questions.
Then update SPEC.md to match BRIEF.md (React and TypeScript web app, not Flutter), write a CLAUDE.md under 60 lines, and give me a phase plan.
Tell me what can be reused from pull request #1. Don't code until I approve.
```

### Phase 1: Station Master mock

```
Build Phase 1 only: the installable offline app shell with five tabs, the exam config file, the question schema, the mock test screen, results by topic, the Mistake Book, and export/import backup.
Follow the Hinglish rules in BRIEF.md. Add one original 100-question mock. Solve every question twice, independently; drop any where the answers differ, and replace it.
Autosave every answer so a crash or closed tab loses nothing.
Test: scoring with 1/3 negative marking, timer after sleep, resume, backup round trip.
Done when I can finish a full mock offline on my tablet.
```

### Phase 2: daily drill

```
Build the 20-minute daily drill from weak topics and due mistakes, mistake reasons, the skip-or-attempt trainer, speed against accuracy, and the Today screen.
Add an import screen for new questions as JSON, and a Copy prompt button that asks Claude for more questions in our schema, in Hinglish, by topic.
Imported questions stay marked “unchecked” until verified.
```

### Phase 3: CBAT, after the CBT

```
Check the official CEN 08/2026 notice for the current CBAT batteries and give me its link. Then build an original timed drill for each battery, with practice mode, test mode and history. Show raw results, never a predicted T-score.
```

### Phase 4: speaking core

```
Build the Speaking track core from BRIEF.md: 5 original units, the lesson player, practice and feedback screens, recording with playback, shadowing and the dictionary.
Put scoring behind a SpeechScorer interface. First version: Chrome speech recognition, labelled “words understood”.
Handle: mic refused, silence, noise, offline, and browsers with no speech recognition.
Propose three original visual directions first and wait for my choice.
```

### Phase 5: role-play and progress

```
Build role-play, the four coaches, the speech check, weak sounds, skill chart, daily goal, streak and XP.
AI must work in two ways: copy and paste with Claude, or a server key if I add one later. Never put a key in the app.
Only show scores we really measured.
```

### Phase 6: IELTS

```
Build IELTS speaking Parts 1 to 3 on the existing recorder, and Academic Writing Tasks 1 and 2 with the timers, feedback and essay history from BRIEF.md. Draw Task 1 charts from data, so the feedback can check my figures. Link to Bandwise. Mark every band “estimate, not official”.
```

### Phase 7: CUET PG

```
Build flashcards with spaced repetition, image occlusion, and import from notes and PDFs with the source page shown on every card. Reuse the existing test screen for topic tests.
```

## Rules

- Keep API keys and passcodes on the server, never in the app, GitHub, chat or photos
- Ask me before anything that needs billing or a card
- Limit AI essay reviews to 10 a day on the server, if a key is used
- Show the source for facts taken from notes or the web
- Never delete or reset my data in an update
- Build one phase at a time and let me test it

Sharing, podcasts, public accounts and payments are left out, because the app has one user.

## Still to confirm

- [ ] IELTS Academic test date. An early date moves Phase 6 ahead of Phase 5
- [ ] How the official CBT shows its languages, so the mock screen can match it
- [ ] Official CEN 08/2026 PDF, saved in the repository
- [ ] CUET PG date and syllabus
- [ ] A host that needs no card
- [ ] Anything from the second build brief
