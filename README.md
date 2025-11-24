# Interview Practice Partner

Voice-first mock interview coach using Groq for interviewer logic. Frontend handles speech capture (browser Speech Recognition API) and speaks replies with browser TTS. Backend options: Python FastAPI (recommended) or the existing Node server.

## Prerequisites
- Node 18+ for frontend
- Python 3.10+ for FastAPI backend
- API key: `GROQ_API_KEY`
- Modern Chromium-based browser for speech recognition + TTS (desktop Chrome/Edge work best).

## Backend (Python, recommended)
```bash
cd python-server
cp .env.example .env   # add GROQ_API_KEY (and optional GROQ_MODEL)
python -m venv .venv && .venv/Scripts/activate  # Windows PowerShell
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 4000 --reload
```

## Backend (Node, fallback)
```bash
cd server
cp .env.example .env   # add GROQ_API_KEY
npm install
npm run dev            # port 4000
```

## Frontend
```bash
cd client
npm install
npm run dev            # proxies /api to http://localhost:4000
```

## How it works
- Browser captures your spoken answer via the Speech Recognition API (or you can type).
- Transcript + recent chat history go to `/api/interview`, which calls Groq (`llama-3.1-70b-versatile` by default) for realistic interviewer follow-ups (greet ? tell me about yourself ? behavioral/technical with feedback ? evaluation).
- Replies are spoken back with the browser Speech Synthesis API and shown as text.

## Production notes
- Set `VITE_API_BASE` in the client build if your API is on a different origin.
- For Python: deploy with `uvicorn`/`gunicorn` behind a reverse proxy; keep `PORT=4000` or update Vite proxy.
- Browser speech APIs are client-side; ensure HTTPS in production so mic permissions work smoothly.
