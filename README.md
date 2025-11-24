Interview Studio – AI Interview Practice Agent

Interview Studio is a voice-enabled AI agent that conducts realistic mock interviews. It adapts to the user’s role and experience level, asks follow-up questions, gives feedback, and provides a final evaluation. The system is built with a lightweight but effective full-stack architecture using React, Node.js, and Groq’s LLM.



⚙️ Setup Instructions:

1. Clone and Install
git clone <your-repo-url>
cd interview-studio

2. Frontend Setup
cd client
npm install


Create .env:

VITE_API_BASE=http://localhost:4000


Run:

npm run dev


Frontend runs at:
➡️ http://localhost:5173

3. Backend Setup
cd server
npm install


Create .env:

GROQ_API_KEY=your_api_key
GROQ_MODEL=openai/gpt-oss-20b
PORT=4000


Run:

npm run dev


Backend runs at:
➡️ http://localhost:4000




🏗️ Architecture Notes:

1) Frontend (React + TypeScript + Web Speech API)

  Handles UI, role configuration, message history, and agent states.

  Uses SpeechRecognition for real-time voice transcription.

  Uses SpeechSynthesis for bot voice replies.

  Maintains a simple agent loop: listening → thinking → speaking → idle.

2)Backend (Node.js + Express + Groq LLM)

  Receives transcripts and recent conversation messages.

  Applies a structured system prompt ensuring:

    Greeting

    “Tell me about yourself”

    Follow-up questions

    Feedback

    Closing evaluation

  Uses Groq’s OpenAI-compatible API for fast LLM responses.

3)Conversation Memory

  Last 8 messages are preserved to maintain context.


  

🧠 Design Decisions:

1. Voice-First Approach

Using the native Web Speech API eliminates external STT/TTS dependencies, reducing latency and cost.

2. Groq LLM for Speed

Groq’s models provide extremely fast inference, improving interview flow and reducing awkward pauses.

3. Lightweight State Machine

States (idle/listening/thinking/speaking) make the agent feel responsive and reduce UI confusion.

4. Controlled Prompting

A strict system prompt ensures consistent interview structure, tone, and feedback style.

5. Minimal Memory Window

Keeping only the last 8 messages reduces noise while preserving enough context for follow-ups.
