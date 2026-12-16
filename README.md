# Smart Way Traffic 🚦

**Smart Way Traffic** is an intelligent, AI-powered traffic management system designed to analyze traffic flow in real-time, detect congestion, and identify emergency situations (accidents, fires, rollovers) using computer vision and Generative AI. 

The system provides a comprehensive dashboard for city planners and traffic controllers, featuring live video analysis, forensic accident reporting via Google Gemini, and a 3D signal simulator that compares fixed timing, Webster's method and queue-based control.

---

## 🚀 Key Features

*   **Real-Time Visualization**: Live video processing with YOLOv8 to track vehicle counts (Cars, Buses, Trucks, Motorcycles) and signal status.
*   **AI-Powered Forensics**: Automated accident analysis using **Google Gemini 2.5 Flash**. Generates detailed HTML reports and SMS summaries for detected incidents (Fire, Rollovers, Collisions).
*   **Intelligent Alerting**: Immediate multi-channel notifications via **Email (NodeMailer)** and **WhatsApp (Twilio)** when emergencies are detected.
*   **Signal Simulator**: A four-way junction in 3D (three.js) with its own traffic model, Webster's method, and ambulance priority.
*   **Historical Analytics**: Supabase (PostgreSQL) backend to store and visualize long-term traffic data and incident logs.

---

## 🛠️ Technology Stack

### **Frontend**
*   **Framework**: React (Vite)
*   **Styling**: Tailwind CSS
*   **Charts**: Recharts
*   **State**: React Hooks & Context API

### **Backend (API)**
*   **Runtime**: Node.js (Express)
*   **Database**: Supabase (PostgreSQL)
*   **AI Integration**: Google Generative AI SDK (Gemini 2.5 Flash)
*   **Communication**: Axios (HTTP), Twilio (WhatsApp), Nodemailer (Email)

### **AI Engine (Vision)**
*   **Language**: Python 3.11+
*   **Framework**: FastAPI
*   **Models**: Ultralytics YOLOv8 (Tracking & Detection)
*   **Streaming**: SSE (Server-Sent Events) for real-time frontend updates

---

## 📂 Project Structure

Each of the three apps is a modular monolith: one deployable, split by feature.

```text
smartway-traffic/
├── ai_engine/                  # Python: YOLOv8 + FastAPI
│   ├── main.py                 # Entry point, puts the routes together
│   ├── core/                   # Access checks, storage
│   ├── modules/                # detection, media, analysis, streaming, counting
│   └── tests/
├── backend/                    # Node: Express + Gemini + Supabase
│   ├── index.js                # Entry point
│   ├── src/app.js              # Puts the modules together
│   ├── src/modules/            # members, videos, traffic, incidents, reports, alerts
│   ├── src/shared/             # Settings, security, storage, mail
│   ├── migrations/             # Database schema
│   └── tests/
└── smarttraffic-frontend/      # React
    └── src/
        ├── app/                # Routes and layout
        ├── features/           # auth, videos, live-detection, traffic, incidents, analytics, signals, about
        └── shared/             # UI parts and helpers
```

### Module rules

* Another module is used only through what it exports: `index.js` in the backend and frontend, the package `__init__.py` in the AI engine (`main.py` also imports the HTTP routes).
* Shared code (`shared/`, `core/`) imports no module.
* A test in each app fails when a rule is broken.

### Tests

```bash
cd backend && node --test
cd ai_engine && python -m unittest
cd smarttraffic-frontend && npm test
cd smarttraffic-frontend && npm run benchmark   # rewrites docs/benchmark.md
```

---

## ⚡ Getting Started

You need Node.js 20+, Python 3.11+, a Supabase project and a Google Gemini API key.

### 1. Database
In the Supabase SQL Editor run the files in `backend/migrations/` in order. Before `002_ownership.sql`,
add yourself as the first admin, as described at the end of `001_security.sql`.
Create a **private** storage bucket named `media`.

### 2. Settings
Copy each `.env.example` to `.env` (in `backend/`, `ai_engine/` and `smarttraffic-frontend/`) and fill it in.
`AI_SHARED_SECRET` must be the same in the backend and the AI engine. The service role key belongs
only on the two servers, never in the frontend.

Settings and HTTP routes are listed in [docs/API.md](docs/API.md).

### 3. Run, in three terminals
```bash
cd backend && npm install && npm start                 # http://localhost:5000
cd ai_engine && pip install -r requirements.txt && python main.py   # http://localhost:8000
cd smarttraffic-frontend && npm install && npm run dev # http://localhost:5173
```

---

## 🚦 Usage

1. **Videos**: upload footage. It is analyzed in the background and appears on the Dashboard and Analytics.
2. **Live detection**: watch the model work, pause or stop it, then save to get an AI report. A confirmed
   accident sends the alerts.
   **Count traffic** (on a video): draw a line across the road to count what crosses it, by direction
   and vehicle type, with an hourly estimate. See `SDLC.md` for how far to trust it.
3. **Reports, Emergencies, Alerts**: review what was found.
4. **Signal simulator**: compare fixed time, Webster's method and a queue-based controller on a four-way
   junction, with one road at a time (with turns) or opposite roads together. The 3D view shows countdowns,
   queues, ambulance and accident, and has overview, top and follow-ambulance cameras. "Traffic from a video" loads
   a counted direction into one road (rate, vehicle mix, data quality). A road can be closed only for a
   video whose accident was confirmed, and only when you tick the box. This is a scenario, not live control.

---

## Deploying

The frontend runs on Vercel, the backend and AI engine on Render. Pushing `main` deploys. On Render's free
plan the AI engine has 512 MB and a fraction of a CPU: it sleeps when idle, the first request after that
can take about a minute, it handles one video at a time, and counting takes far longer than on a laptop.
Uploads are limited to 50 MB and counting to the first 3 minutes of a video.

---

## 🤝 Contributors
*   **Smart Way Traffic Team**

## 📄 License
This project is licensed under the MIT License.
