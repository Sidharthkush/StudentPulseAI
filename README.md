# StudentPulse AI

A college demo for comparing academic marks with practical skills and planning targeted practice. Phase 7 adds independent practice, a mistake notebook, matched reassessments and progress analytics to the existing assessments and optional Gemini roadmaps.

React, TypeScript, Vite, Tailwind, React Router, Axios, Lucide, Recharts and Motion form the frontend stack. The backend uses FastAPI, Uvicorn, Pydantic Settings, PyMongo, Firebase Admin and the official Google Gen AI SDK.

## Windows PowerShell

Use Node 22.19, npm, Python 3.13 and a running local MongoDB Community service. Start each terminal at the repository root.

```powershell
Set-Location backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
.venv\Scripts\python seed_questions.py
.venv\Scripts\python -m uvicorn app.main:app --reload
```

```powershell
Set-Location frontend
npm.cmd ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:5173. VITE_API_BASE_URL points to http://127.0.0.1:8000/api. Check /api/health and /api/health/database on the backend. The latter pings MongoDB and returns 503 on connection failure.

The defaults use studentpulse_ai on port 27017. FRONTEND_URL accepts localhost or 127.0.0.1 on port 5173. Missing Firebase settings keep the public demo and health checks available while blocking protected access.

## Firebase setup

Use one Firebase project for both apps. Register a web app in Project settings → General. In Authentication enable Email/Password and Google, select a support email and add 127.0.0.1 and localhost under Settings → Authorized domains.

Copy these web app configuration values into frontend/.env. All VITE_ values are public.

| Variable | Web config field |
| --- | --- |
| VITE_FIREBASE_API_KEY | apiKey |
| VITE_FIREBASE_AUTH_DOMAIN | authDomain |
| VITE_FIREBASE_PROJECT_ID | projectId |
| VITE_FIREBASE_STORAGE_BUCKET | storageBucket (if present) |
| VITE_FIREBASE_MESSAGING_SENDER_ID | messagingSenderId |
| VITE_FIREBASE_APP_ID | appId |

In backend/.env set FIREBASE_PROJECT_ID to the same projectId. Under Project settings → Service accounts obtain a Firebase Admin service account JSON with permission to read Auth users. Store it outside this repository. Set GOOGLE_APPLICATION_CREDENTIALS to its absolute Windows path using forward slashes. Never paste JSON into the frontend or Git. Restart both servers.

Try /register, open the verification link and confirm in the original tab. Test refresh, logout, /forgot-password and Google sign-in. Opening /onboarding as a guest should redirect to /login. Verified sessions must pass GET /api/auth/me with a Firebase bearer ID token. The API checks revocation and email verification and returns only the verified UID. No passwords go to FastAPI or MongoDB.

## Student profiles

Verified users without a completed profile go to /onboarding. The personal, academic and career steps keep a UID-specific draft in session storage through same-tab refreshes. Final submission saves the profile in MongoDB. The dashboard displays saved details and the current verified Firebase email. Use /profile/edit to change any profile field or career goal. Choose Undecided to defer a career decision.

GET /api/profile returns the signed-in student's profile or null. PUT /api/profile validates the complete form and upserts by verified UID in student_profiles. MongoDB enforces a unique UID index. The server manages onboardingComplete, createdAt and updatedAt. Email stays in Firebase.

## Dashboard and academic records

After onboarding, /dashboard shows the student's profile, career goal and Recharts subject chart. Use /academics to add, edit or delete custom subjects. Maximum marks must be positive. Blank obtained marks mean pending and are excluded from the chart and total. A recorded zero counts. The overall percentage is 100 × total obtained ÷ total maximum across graded records, rounded to two decimals.

GET and POST /api/academics list and create records. PUT and DELETE /api/academics/{id} modify one record scoped to the verified Firebase UID. A unique MongoDB index prevents repeated subjects within the same semester and account, ignoring case and extra whitespace.

Use /career to preview and save a goal. PATCH /api/profile/goal updates only the goal and profile timestamp. GET /api/profile/catalogue returns the versioned role, subject, skill and topic catalogue in backend/app/models/catalogue.py. Java Developer has mapped topics for Java, DSA and DBMS. Other roles have no coverage yet.

## Phase 5 demo

1. Sign in with a verified account, complete onboarding and save Java Developer in Career goals.
2. Add available marks using subject names Java, DSA and DBMS. Common aliases are listed in backend/app/services/analysis.py. Unmatched or pending results stay unscored.
3. Open /assessment. Submit an answer and refresh to demonstrate resume. Numbered buttons review locked answers. Finish after the last answer or confirm an early finish.
4. Open /reports to inspect academic marks, topic evidence, suggested exercises and explanations. Previous reports retain their original marks and scoring rules.

The default session samples three topics with three items each. Lower graded subjects come first, followed by subjects without marks. The first rotation prioritises polymorphism, arrays and joins. Later sessions favour less sampled topics. Each topic starts at medium difficulty. Correct answers raise difficulty and mistakes lower it within the available levels.

Each correct answer earns one point. Unanswered items do not count. Marks only determine sampling order. A topic needs three answers by default. Strong requires at least 75% accuracy, two correct answers and an advanced success. Needs practice requires at most 40% accuracy and at least two medium or foundational errors. Other sufficiently sampled topics are Developing. These prototype rules describe this session only.

Optional backend/.env settings are ASSESSMENT_LIMIT (3, 6, 9, 12 or 15), ASSESSMENT_MIN_EVIDENCE (2 or 3), ASSESSMENT_STRONG_PCT (60–100) and ASSESSMENT_PRACTICE_PCT (0–50). Restart FastAPI after edits. New settings apply to new sessions.

The seed script inserts missing versioned questions without overwriting existing documents. To extend the bank, update the career catalogue, add two items per difficulty per topic in a new bank version, then seed it. Keep existing versions available for resumable sessions. Question source and answer keys belong exclusively in the backend.

## AI assessment and tutor

Open /practice?mode=ai with the Java Developer goal. Select a topic, difficulty and format.
Each generated multiple-choice question uses one AI request. Next question moves up one
level after a correct answer and down one after a mistake, within the three available levels.
Provider errors or invalid responses trigger a labelled bank question. Python checks the
choice against the stored answer. Generated answers can be wrong. AI attempts appear in
practice history and stay outside scored assessments and the bank mistake notebook.

Open AI tutor from the dashboard. Gemini receives the question, language, up to three
previous exchanges and the latest completed status per sampled topic. Keep personal details
out of chat. Conversations live in component memory. Clearing the chat removes local history.
The two features share a limit of ten generation requests per verified account per clock minute.

On this Windows setup, if Google requests stall over IPv6, start from backend in PowerShell
with the following process settings. The server listens only on loopback.

```powershell
$env:STUDENTPULSE_IPV4='1'
.venv\Scripts\python -c "import urllib3.util.connection as conn,socket; conn.allowed_gai_family=lambda:socket.AF_INET; import uvicorn; uvicorn.run('app.main:app',host='127.0.0.1',port=8000)"
```

## Phase 6 roadmap

Use a [Google AI Studio](https://aistudio.google.com/apikey) key from a free-tier project without billing. Set GEMINI_API_KEY in backend/.env only and restart FastAPI. GEMINI_MODEL defaults to gemini-3.1-flash-lite. Check [Google's pricing](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite) before changing models. The app does not enable billing or verify the project's billing tier.

Open a completed report and select **Open personalised roadmap** or visit /roadmap. Choose 10–180 minutes per day. Generation sends the report's career, topic labels, answer counts, difficulty history, curated concept notes and time budget. It excludes identifiers, raw student text, individual answer selections, academic records and profile details.

Python assigns findings and priorities. Gemini provides instructional feedback and one activity per sampled topic. Pydantic checks the response, topic coverage and time budget before storage. Practice and progress never affect assessment scores. Review generated exercises for accuracy.

GET /api/roadmaps lists completed reports and saved versions. POST /api/roadmaps reuses a matching report and study budget unless regeneration is explicitly requested. GET /api/roadmaps/{id} retrieves a plan. PATCH /api/roadmaps/{id}/activities/{index} updates progress. Failed generations leave existing versions intact. Without a key, generation is unavailable and students can still use saved plans, reports and assessments.

## Phase 7 demo

Run the seed command above when upgrading an existing installation. It keeps the 90 original questions and adds 60 distinct reserve items. Restart the backend.

1. Open /practice. Choose a topic and difficulty or follow the latest available topic evidence. Bank answers receive immediate explanations. Saved roadmap prompts use written self-review with hints and remain ungraded. Practice does not change assessment scores.
2. Open /mistakes. Filter by subject or topic. Entries group wrong answers from completed assessments and graded practice by question ID. Retries add to the history without replacing earlier attempts.
3. Use **Reassess** for a topic whose latest finding is Needs practice. Finish any active assessment first. The new session uses unseen questions in the original difficulty order and the existing scoring rules. If no fresh matched set remains, the app offers practice instead.
4. Open /progress to explore subject history, topic results, practice, reassessments and roadmap completion. A change in percentage points requires sufficient evidence, the same career, catalogue, topic and difficulty sequence, and distinct questions. The earliest compatible sample is compared with the latest. Completion counts activities only. Continue learning opens the first incomplete activity.

The protected endpoints are /api/practice, /api/mistakes, /api/progress and /api/assessments/reassess. Practice responses live in practice_attempts. Notebook entries and progress are derived from the signed-in student's stored history. Saved plans and assessment sessions retain their existing collections.

## Checks
In frontend run `npm.cmd run lint`, `npm.cmd run build` (includes TypeScript) and `npx.cmd playwright test --workers=1` with Edge installed and Vite running. In backend run `.venv\Scripts\python -m unittest discover -s tests`.

Persistence tests use local studentpulse_test and clean up their own generated UIDs. Academic integration tests inject identities into a separate test app. Dashboard component tests use isolated inputs. For a live check, sign in, add records, refresh, change goals and verify that a second account cannot read or modify the first account's records.

The assessment browser test runs the FastAPI routes through a local test process with an isolated UID and the real question bank in studentpulse_test. Roadmap tests use a test-only provider and an offline SDK transport. Live Firebase and Gemini checks require configured accounts.
