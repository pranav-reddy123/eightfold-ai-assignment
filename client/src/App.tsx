import { useEffect, useRef, useState } from "react";
import "./App.css";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type Profile = {
  role: string;
  seniority: string;
  focus: string;
};

type BotState = "idle" | "listening" | "thinking" | "speaking";

type Feedback = {
  text: string;
  ts: number;
};

const apiBase = import.meta.env.VITE_API_BASE || "http://localhost:4000";

const kickoffPrompt = (p: Profile) =>
  `Start the mock interview now. Role: ${p.role}. Seniority: ${p.seniority}. Focus areas: ${p.focus}. Greet me once, confirm details, then immediately ask "Tell me about yourself." Do not ask again about level or role; proceed with questions and feedback.`;

const endPrompt = `Give a concise final evaluation now: strengths, communication, confidence, technical depth, and top 3 improvements.`;

function App() {
  const [profile, setProfile] = useState<Profile>({
    role: "Software Engineer",
    seniority: "Mid-level",
    focus: "Backend systems and reliability",
  });
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: "Set your role and start. I’ll greet you, ask for an intro, then drive the interview with feedback each turn.",
    },
  ]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [note, setNote] = useState("");
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [botState, setBotState] = useState<BotState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"intro" | "live">("intro");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    return () => {
      stopRecording();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const speak = (text: string) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    utterance.pitch = 1.0;
    setBotState("speaking");
    utterance.onend = () => setBotState("idle");
    utterance.onerror = () => setBotState("idle");
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  const startRecording = async () => {
    if (isRecording) return;
    try {
      setError(null);
      setAudioBlob(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setAudioBlob(blob);
        setIsRecording(false);
        setBotState("idle");
        stream.getTracks().forEach((t) => t.stop());
      };

      recorder.start();
      setIsRecording(true);
      setBotState("listening");
    } catch (err: any) {
      console.error(err);
      setError("Mic unavailable. Check permissions or type your answer.");
      setBotState("idle");
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setIsRecording(false);
    setBotState("idle");
  };

  const sendToServer = async (payload: { transcript?: string; end?: boolean }) => {
    setIsLoading(true);
    setBotState("thinking");
    setError(null);

    try {
      const fd = new FormData();
      fd.append("role", profile.role);
      fd.append(
        "messages",
        JSON.stringify(messages.map((m) => ({ role: m.role, content: m.content })).slice(-8))
      );
      if (payload.transcript) fd.append("transcript", payload.transcript);
      if (audioBlob && !payload.end) fd.append("audio", audioBlob, "speech.webm");

      const response = await fetch(`${apiBase}/api/interview`, {
        method: "POST",
        body: fd,
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(
          body.detail || body.error || body.message || JSON.stringify(body) || "Request failed"
        );
      }

      const data = await response.json();
      const assistantMsg: ChatMessage = { role: "assistant", content: data.replyText };
      const userMsg: ChatMessage | null = payload.transcript
        ? { role: "user", content: data.transcript }
        : null;

      setMessages((prev) => [
        ...prev,
        ...(userMsg ? [userMsg] : []),
        assistantMsg,
      ]);
      setFeedback((prev) => [...prev, { text: data.replyText, ts: Date.now() }]);
      setNote("");
      setAudioBlob(null);
      setBotState("speaking");
      speak(assistantMsg.content);
    } catch (err: any) {
      console.error(err);
      setError(err?.message || "Something went wrong.");
      setBotState("idle");
    } finally {
      setIsLoading(false);
    }
  };

  const kickoffInterview = async () => {
    setPhase("live");
    await sendToServer({ transcript: kickoffPrompt(profile) });
  };

  const handleSend = async () => {
    if (isLoading) return;
    const userInput = note.trim();
    if (!userInput && !audioBlob) {
      setError("Speak or type your answer first.");
      return;
    }
    stopRecording();
    await sendToServer({ transcript: userInput || undefined });
  };

  const handleEndInterview = async () => {
    if (isLoading) return;
    stopRecording();
    await sendToServer({ transcript: endPrompt, end: true });
  };

  const userIndicator = () => {
    if (isRecording) return { label: "You speaking", tone: "you-speaking" };
    if (audioBlob) return { label: "You recorded", tone: "you-speaking" };
    if (note.trim()) return { label: "You typing", tone: "you-typing" };
    return { label: "You idle", tone: "idle" };
  };

  const botIndicator = () => {
    if (botState === "speaking") return { label: "Bot speaking", tone: "bot-speaking" };
    if (botState === "thinking") return { label: "Bot thinking", tone: "bot-thinking" };
    if (botState === "listening") return { label: "Bot ready", tone: "idle" };
    return { label: "Bot ready", tone: "idle" };
  };

  const queueIndicator = () => {
    if (isLoading) return { label: "Waiting for response", tone: "waiting" };
    return { label: "Live", tone: "idle" };
  };

  return (
    <div className="page">
      <div className="halo" />
      <header className="hero">
        <div className="eyebrow">Voice-first mock interviews</div>
        <h1>Interview Studio</h1>
        <p className="lede">
          Configure once, then run a voice-led mock interview with live feedback and a closing
          evaluation.
        </p>
      </header>

      <main className="layout">
        <section className="panel intro">
          <p className="pill">Setup</p>
          <div className="intro-grid">
            <label>
              Role
              <input
                value={profile.role}
                onChange={(e) => setProfile({ ...profile, role: e.target.value })}
                placeholder="e.g., Backend Engineer"
              />
            </label>
            <label>
              Seniority
              <select
                value={profile.seniority}
                onChange={(e) => setProfile({ ...profile, seniority: e.target.value })}
              >
                <option>Junior</option>
                <option>Mid-level</option>
                <option>Senior</option>
                <option>Lead</option>
              </select>
            </label>
            <label className="full">
              Focus areas
              <input
                value={profile.focus}
                onChange={(e) => setProfile({ ...profile, focus: e.target.value })}
                placeholder="e.g., system design, delivery, stakeholder mgmt"
              />
            </label>
          </div>
          <div className="actions">
            <button className="send" onClick={kickoffInterview} disabled={isLoading}>
              {isLoading ? "Starting…" : "Start interview"}
            </button>
            <button className="ghost" onClick={handleEndInterview} disabled={isLoading || phase === "intro"}>
              End interview & get feedback
            </button>
          </div>
          <p className="muted">No repeated role questions; the bot will start immediately.</p>
        </section>

        <section className="panel chat">
          <div className="panel-header">
            <div>
              <p className="pill">Conversation</p>
              <h2>Live chat</h2>
              <p className="muted">Speak or type; replies arrive with feedback and follow-ups.</p>
            </div>
            <div className="status-cluster">
              {[botIndicator(), userIndicator(), queueIndicator()].map((s, idx) => (
                <div key={idx} className={`status state-${s.tone}`}>
                  <span className="dot" />
                  <span>{s.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="chat-window">
            {messages.map((msg, idx) => (
              <div key={idx} className={`bubble ${msg.role}`}>
                <div className="bubble-head">
                  <span>{msg.role === "assistant" ? "Interviewer" : "You"}</span>
                </div>
                <p>{msg.content}</p>
              </div>
            ))}
            {phase === "intro" ? (
              <div className="bubble helper">
                <p>Press start to begin the interview.</p>
              </div>
            ) : null}
          </div>

          <div className="composer">
            <div className="recorder">
              <button
                className={`record ${isRecording ? "stop" : "start"}`}
                onClick={isRecording ? stopRecording : startRecording}
              >
                {isRecording ? "Stop" : audioBlob ? "Re-record" : "Speak"}
              </button>
              <div>
                <p className="label">Voice answer</p>
                <p className="muted">
                  {isRecording
                    ? "Recording…"
                    : audioBlob
                    ? "Audio ready"
                    : "Use your mic to capture your answer"}
                </p>
              </div>
            </div>

            <div className="text-area">
              <label htmlFor="note">Or type instead</label>
              <textarea
                id="note"
                placeholder="Outline your story or paste your answer"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            {error ? <div className="chip error">{error}</div> : null}

            <button className="send" onClick={handleSend} disabled={isLoading || phase === "intro"}>
              {isLoading ? "Sending…" : "Send answer"}
            </button>
          </div>
        </section>

        <section className="panel feedback-panel">
          <p className="pill">Feedback trail</p>
          <h3>Coach notes</h3>
          <p className="muted">Every interviewer reply is stored here.</p>
          <div className="feedback-list">
            {feedback.length === 0 ? <p className="muted">No feedback yet.</p> : null}
            {feedback.map((f, idx) => (
              <div key={idx} className="feedback-item">
                <span className="stamp">{new Date(f.ts).toLocaleTimeString()}</span>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
