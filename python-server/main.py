import os
import json
import logging
from pathlib import Path
from typing import List

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Request
from fastapi.middleware.cors import CORSMiddleware
from groq import Groq
from pydantic import BaseModel

# Load env from python-server/.env, and also try server/.env one level up
here = Path(__file__).resolve().parent
load_dotenv(here / ".env")
load_dotenv(here.parent / "server" / ".env")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("interview-agent")

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.1-70b-versatile")
PORT = int(os.getenv("PORT", "4000"))

if not GROQ_API_KEY:
    raise RuntimeError("GROQ_API_KEY is not set. Add it to python-server/.env (or server/.env) and restart.")

# Groq client (chat + whisper transcription)
groq_client = Groq(api_key=GROQ_API_KEY)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatMessage(BaseModel):
    role: str
    content: str


system_prompt = """
You are a rigorous but supportive interviewer.
Flow:
1) Greet, confirm the role/seniority, then ask "Tell me about yourself."
2) For each answer: give 1-2 lines of feedback (communication + role signals), then ask the next question. Vary behavioral and technical depth for the role/seniority. Keep replies concise (3-6 sentences) and include one clear follow-up question.
3) After several turns, conclude with a succinct performance summary plus top 3 improvements.
Do not ask again about role or level after the initial greeting.
Tone: professional, encouraging, realistic.
"""


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/api/interview")
async def interview(
    request: Request,
    transcript: str = Form("", description="User transcript if already available"),
    role: str = Form("Product Manager"),
    messages: str = Form("[]"),
    audio: UploadFile = File(None),
):
    """Accepts either text transcript or an audio file; transcribes audio with Groq Whisper. Also allows JSON bodies."""
    user_text = transcript.strip() if transcript else ""
    incoming_messages = messages

    if request.headers.get("content-type", "").startswith("application/json"):
        try:
            data = await request.json()
            if isinstance(data, dict):
                if not user_text:
                    user_text = (data.get("transcript") or "").strip()
                role = data.get("role", role)
                incoming_messages = data.get("messages", incoming_messages)
        except Exception:
            logger.warning("Could not parse JSON body")

    parsed_messages: List[ChatMessage] = []
    if incoming_messages:
        try:
            loaded = json.loads(incoming_messages) if isinstance(incoming_messages, str) else incoming_messages
            if isinstance(loaded, list):
                parsed_messages = [
                    ChatMessage(role=m.get("role"), content=m.get("content"))
                    for m in loaded
                    if isinstance(m, dict) and m.get("role") and m.get("content")
                ]
        except Exception:
            logger.warning("Could not parse messages payload")

    if not user_text and audio is not None:
        try:
            audio_bytes = await audio.read()
            transcription = groq_client.audio.transcriptions.create(
                model="whisper-large-v3",
                file=(audio.filename or "audio.webm", audio_bytes, audio.content_type or "audio/webm"),
                response_format="text",
            )
            user_text = transcription.strip() if isinstance(transcription, str) else ""
        except Exception as exc:
            logger.exception("Transcription failed")
            raise HTTPException(status_code=500, detail=f"Transcription failed: {exc}") from exc

    if not user_text:
        raise HTTPException(status_code=400, detail="Missing transcript text")

    chat_messages = [
        {"role": "system", "content": f"{system_prompt}\nTarget role: {role}"},
        *[{"role": m.role, "content": m.content} for m in parsed_messages],
        {"role": "user", "content": user_text},
    ]

    try:
        completion = groq_client.chat.completions.create(
            model=GROQ_MODEL,
            temperature=0.65,
            max_tokens=350,
            tool_choice="none",
            messages=chat_messages,
        )
    except Exception as exc:
        logger.exception("Groq call failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    reply_text = (
        completion.choices[0].message.content.strip()
        if completion and completion.choices
        else "I had trouble generating a reply. Can you try again?"
    )

    return {"transcript": user_text, "replyText": reply_text}


def run():
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=PORT, reload=True)


if __name__ == "__main__":
    run()
