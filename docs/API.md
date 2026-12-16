# HTTP routes and settings

## Backend

Every route except `/` and `/api/approvals` needs `Authorization: Bearer <Supabase access token>` from an
approved member. People see and change only their own records. Admins have daily limits: 5 uploads,
10 reports or re-checks, 20 counts. There are also per-address rate limits (600 requests, and 40 costly
ones, per 15 minutes).

| Method and path | Does |
|---|---|
| `GET /` | Health check |
| `GET /api/me` | Who is signed in, and their role |
| `POST /api/videos` | Upload (multipart field `video`, up to 50 MB); analysis runs afterwards |
| `GET /api/videos` | Your videos with `analysis_summary` |
| `DELETE /api/videos/:id` | Delete a video |
| `POST /api/videos/:id/stream-ticket` | Short-lived link for live detection |
| `PUT /api/videos/:id/analysis` | Save a live run: report, and alerts if an accident is confirmed |
| `POST /api/videos/:id/verify` | Ask the video check again |
| `GET /api/videos/:id/frame` | First picture of a video, to draw the counting line on |
| `POST /api/videos/:id/count` | `{ "line": [x1, y1, x2, y2] }`, fractions of the picture; answers 202 |
| `GET /api/emergencies` | Your incidents |
| `GET /api/snapshots/:name` | A snapshot you are allowed to see |
| `GET /api/members`, `POST /api/members`, `PATCH /api/members/:email` | Super admin: who may use the app |
| `POST /api/approvals` | Approve or reject from the signed link in an email |

## AI engine

Only the backend may call it (`X-Internal-Secret`), except the two live routes the browser uses.

| Method and path | Does |
|---|---|
| `GET /` | Health check and whether the model loaded |
| `POST /api/process_video/` | Analyze a stored video or image |
| `POST /api/first_frame/` | First frame and duration |
| `POST /api/count_traffic/` | Count vehicles crossing a line |
| `GET /api/live-detect-sse/` | Live detection stream (signed ticket) |
| `POST /api/live-detect-control/` | Pause or resume a run (needs the run's random id) |

## Settings

Start from each app's `.env.example`. Never put a server key in a `VITE_` variable: those are public.

| App | Variable | Needed for |
|---|---|---|
| Backend | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Database and storage (required) |
| Backend | `AI_SHARED_SECRET` (32+ characters), `AI_ENGINE_URL` | Talking to the AI engine (required) |
| Backend | `FRONTEND_URL` | Allowed origins, comma separated (required) |
| Backend | `PORT` | Defaults to 5000 |
| Backend | `GEMINI_API_KEY`, `GEMINI_VERIFY_MODEL` | Accident check and reports; without a key videos are marked "needs review" |
| Backend | `EMAIL_USER`, `EMAIL_PASS` | Email alerts |
| Backend | `MAIL_RELAY_URL`, `MAIL_RELAY_SECRET` | Sending mail through Vercel, where SMTP is blocked |
| Backend | `TWILIO_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `ALERT_DESTINATION_PHONE` | WhatsApp alerts |
| AI engine | `AI_SHARED_SECRET`, `FRONTEND_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Required |
| AI engine | `PORT` (8000), `TORCH_THREADS` (1) | Optional |
| Frontend | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_BACKEND_URL`, `VITE_AI_ENGINE_URL` | Required |
| Vercel function | `MAIL_RELAY_SECRET`, `EMAIL_USER`, `EMAIL_PASS` | Mail relay |
