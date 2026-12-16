# SmartWay Traffic: design document

A research and demonstration prototype. It analyzes recorded road footage and simulates
signal control. It is not connected to cameras or signals on any real road.

## 1. Parts

| Part | Technology | Job |
|---|---|---|
| Frontend | React, Vite, Tailwind, Three.js, Recharts | Screens and the 3D signal simulator |
| Backend | Node.js, Express | Accounts, uploads, AI verdict, reports, alerts |
| AI engine | Python, FastAPI, YOLOv8 nano, OpenCV | Detects and tracks vehicles, picks frames for review |
| Data | Supabase (Auth, PostgreSQL, private storage) | Records, videos, snapshots |
| Vision model | Google Gemini 2.5 Flash | Decides whether a clip shows an accident; writes reports |

## 2. Architecture

```mermaid
graph TD
    User --> FE[React frontend]
    FE -->|REST| BE[Express backend]
    FE -->|live stream, pause| AI[FastAPI AI engine]
    FE -->|read own records| DB[(Supabase)]
    BE --> DB
    BE -->|analyze video| AI
    BE -->|frames, report| GEM[Gemini]
    BE -->|alerts| OUT[Email and WhatsApp]
    AI -->|videos, snapshots| DB
```

Each of the three applications is a modular monolith. See the README for the layout and rules.

## 3. Workflows

### Upload
1. The backend stores the video privately and records it with status `processing`.
2. The AI engine reads every 10th frame, tracks road vehicles and picks frames for review.
3. Gemini judges those frames. Its verdict, not the motion rules, decides if there was an accident.
4. The result is saved for every video, with or without an incident. No alert is sent yet.

### Live detection
1. The browser opens a signed, short-lived event stream to the AI engine and watches each frame.
2. Pause stops processing on the server. A run paused for 5 minutes in total is ended.
3. Saving stores the counts, writes a report and, if Gemini confirmed an accident, sends alerts once.

### Count traffic
1. `GET /api/videos/:id/frame` returns the first picture; the user draws a line on it.
2. `POST /api/videos/:id/count` with `{ "line": [x1, y1, x2, y2] }` (fractions of the picture) starts the
   count and answers 202. The result appears in `analysis_summary.traffic`.
3. The AI engine tracks cars, motorcycles, buses and trucks at about 10 frames a second and counts each
   track once per direction when it crosses the line. Videos are limited to 3 minutes.
4. The hourly figure is the count scaled up from the clip length, with a 95% range for chance alone.
   Quality is *good* from 120 seconds and 30 vehicles, *fair* from 45 seconds and 10, otherwise *low*.

The browser cannot write these numbers, and each admin has a daily limit.

### Signal simulator
Runs entirely in the browser with its own traffic model. There are two ways to phase the signals:

* **One road at a time** (the default): each road gets the green in turn, and its vehicles go left,
  straight or right. All arrows of a road light together; there are no separate turn lanes or turn-only
  phases. By default 20% turn left and 20% right. Videos do not measure turns.
* **Opposite roads together**: north with south, then east with west, straight-through only.

The first has much less capacity, so benchmarks scale demand to 60% for it; results of the two are not
directly comparable. The 3D view (`features/signals/scene/`) only draws what the model says: countdowns,
standing and arriving vehicles per road, queue shading, the ambulance's path and a closed road.
Pedestrians are decoration and affect nothing.

Three controllers, one file each in
`features/signals/controllers/`, are compared on identical, seeded arrivals. A controller only reads an
observation of the junction and says whether the green should end; yellow (3 s), all-red (2 s) and
ambulance priority are enforced by the model for all of them.

| Controller | Rule |
|---|---|
| Fixed time | 20 s per road, or 30 s per pair of roads |
| Webster | Cycle and split from the hourly demand set for each road; a closed road gets no share |
| Queue-based | From queues, recent arrivals and waiting times. At least 7 s of green; rests while nobody else is waiting; changes when its own side is empty, after 60 s, when someone has stood 120 s (once it has had 25 s), or when another phase's score exceeds 4 times its own plus 4. The next green goes to whoever is overdue, else to the most demand |

The queue-based thresholds were chosen by trying a few values on seeds 101 to 115. Benchmarks use other
seeds. It sees every vehicle on the 90 m approach perfectly, which real detectors would not.

A counted direction can be loaded into one road: the hourly estimate becomes its arrival rate (capped at
1800, what one lane takes) and the counted categories its vehicle mix (bicycles behave as motorcycles).
The scenario is kept in the browser, per account.

## 4. Data

| Table | Holds |
|---|---|
| `videos` | File, location, status, `analysis_summary` |
| `traffic_logs` | One record per analyzed video: vehicle count, incident flag, report, snapshot |
| `alert_messages` | What was sent, to whom, and whether it went out |
| `app_members` | Who may use the app, and their role |
| `usage_events` | Daily limits for admins |

Row level security lets each person read only their own records. Writes go through the backend.
The schema is in `backend/migrations/`.

## 5. Limits

* Recorded footage only. A short clip says little about hourly traffic.
* Accident detection has been checked on a handful of clips, too few to state an accuracy.
* Severity is an AI estimate from a few frames.
* Counts miss vehicles the model does not recognise (small, hidden, or unusual such as an overturned bus),
  and a vehicle whose track breaks on the line can be missed or counted twice. Counting accuracy has not
  been measured against a hand count, and no night footage has been tested.
* A count assumes a fixed camera.
