# SSB PrepCommand — AI-Powered SSB Assessment & Practice Platform

A full-stack **Node.js + Express + Socket.io + React + Tailwind CSS** simulator for Indian Armed Forces Services Selection Board (SSB) preparation across all 5 stages.

Works **immediately out-of-the-box** using the built-in Offline SSB NLP, Multi-Persona Voice Engine, and Rubric Evaluator, and optionally connects to **Groq** (`llama-3.3-70b-versatile` + Whisper), **OpenRouter**, or **Google Gemini** via `.env` or the in-app **AI Engine Settings** modal.

## Core Modules

1. **Dashboard (Command Hub) & Theme Support**
   - Tactical Dark Mode (`#0F172A` / `#1E293B` + Olive Drab + Tactical Amber) and a clean Light Mode toggle.
   - Readiness metrics (`Tests Completed`, `Avg. WAT Response Time`, `OIR Accuracy %`, `Daily Streak`) and a 5-Day SSB Module Grid.
2. **Stage 1 & 2 Psych & OIR Simulator (`OIR`, `WAT`, `TAT`, `SRT`, `SDT`)**
   - **WAT**: 15s auto-advancing words with shrinking progress bar, typing mode or **Pen & Paper Mode** (15s audio/visual chime), and response-time tracking.
   - **TAT / PPDT**: 30s hazy/grayscale projection + 4m **lined-paper** writing area + **Character Marker** widget (`Age`, `Sex`, `Mood: +, -, 0`).
   - **OIR**: Timed Verbal & Non-Verbal reasoning drills with explanations and accuracy % tracking.
   - **Post-Test Review Drawer**: Side-by-side comparison of candidate responses with OLQ tips and sample positive responses.
3. **Multi-Agent AI & Live Peer PPDT / GD Arena**
   - **Solo Multi-Agent ("Fish Market" Simulator)**: Practice PPDT or Direct GTO GD with 5 audible AI archetypes (`#03 Vikram`, `#07 Ananya`, `#11 Rohan`, `#18 Meera`, `#22 Siddharth`), distinct browser TTS voices, **Auto-Debate** mode, AI GTO Moderator flags, **AI GD Coach** real-time point suggestions, and End-of-Session OLQ report.
   - **Live Multiplayer Room (Socket.io + WebRTC)**: Create/join 6–10 candidate rooms by Room Code with synchronized server timers, interruption detection, consensus voting, TTS peer playback, and WebRTC audio signaling.
4. **PIQ-Grounded AI Interviewer**
   - Tabbed Digital PIQ dossier with completeness tracker and academic-dip probe alerts, injected into the Interviewing Officer's audible rapid-fire CIQ questioning and debrief.
5. **Interactive GPE & Lecturette Studio**
   - **GPE**: HTML5 Canvas sand-model map with route drawing, priority pins, **Distance Ruler** (`100px = 2km`), speed/distance/time calculator, and threat-prioritization rubric.
   - **Lecturette**: Draw 1 of 4 random cards across 4 tiers, 3:00 prep + 3:00 speaking timer with live audio spectrum meter, transcription, WPM, and filler-word analysis.
6. **OLQ Consistency Dashboard**
   - 30-day session log, 4-Factor SVG Radar Chart, 15 OLQ profile, and Cross-Test Semantic Consistency checks (`TAT/WAT/SRT` vs `SDT/PIQ` and `Psych` vs `GTO/IO`).

## Quick Start

```bash
# 1. Install dependencies
npm run install:all

# 2. Run in development (Server on :4000 + Vite Client on :5173)
npm run dev

# Or build and serve production bundle from Express on :4000
npm run build
npm start
```

## Optional Live LLM / Whisper Setup
Copy `.env.example` to `.env` and add your key, or configure directly from the **AI Engine** button in the top navigation bar.
