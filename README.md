# Study Buddy

An AI-powered practice quiz & revision studio built with **React + Tailwind CSS**, **Python + Flask**, **MySQL**, **PyMuPDF**, **Tesseract OCR**, **LLM API**  and **Chart.js**.

> **Note:** "LLP API" in the project prompt has been implemented as a configurable **LLM API** (`GEMINI_API_KEY` or `OPENAI_API_KEY` in `backend/.env`), plus a built-in zero-token smart fallback engine so the app works immediately even without an API key.

## Features

- **Authentication**: Sign up with email & password (hashed with Werkzeug) or log in to an existing account with JWT sessions.
- **Dashboard & Collapsible Sidebar**:
  - Profile button (edit name/goal + view overall accuracy, quizzes completed, strong/weak topic badges, tokens saved)
  - **New Study Chat** button
  - Scrollable **History** in the middle (click any past chat to reload its messages, uploaded docs, quizzes, and results)
  - **Settings** at the bottom (Light/Dark theme, default 5 or 6 questions per quiz, Token-Saver Mode toggle, live MySQL/LLM/OCR health status, logout)
  - **Close / Open Sidebar** toggle
- **Multi-Source Input**: Upload **PDFs** (`PyMuPDF` with automatic **Tesseract OCR** fallback for scanned pages), **images** (`.png/.jpg/.jpeg/.webp/.bmp/.tiff` via Tesseract OCR), or enter **topics / pasted notes**.
- **Format Selection**: Study Buddy always asks which format you want — **MCQ**, **2 Markers**, **5 Markers**, or **Revision** (flip flashcards) — with **5 or 6 questions** per quiz.
- **Results & Detailed Review**:
  - **Chart.js Pie Chart** showing right vs. wrong questions
  - **Side-by-side summary card** showing exact right count, wrong count, marks, accuracy %, and token savings
  - **Scroll-down detailed review** showing **Strong Topics**, **Weak Topics**, per-question feedback, and **clickable Improvements**
- **Improvement Explanations + Notes Upload**: Click any weak topic / improvement card to open a detailed explanation (overview, key points, common mistakes, memory trick, quick self-check). Inside the panel, upload your own **notes, PDF, or image** to generate an explanation tailored directly to your notes.
- **Low-Token Architecture**:
  - Cleans headers/footers/page numbers and extracts highest-signal sentences before calling the LLM API
  - Uses ultra-compact JSON prompt schemas and strict output token caps
  - Batches grading for 2-mark / 5-mark quizzes into a **single** LLM request
  - Caches generated quizzes & topic explanations in MySQL (`token_cache` and `topic_explanations`)

## Project Structure

```text
StudyBuddy/
├── database/
│   └── schema.sql              # Complete MySQL schema
├── backend/
│   ├── app.py                  # Flask server entry point
│   ├── config.py               # Environment config
│   ├── db.py                   # MySQL helper + auto schema bootstrap
│   ├── requirements.txt
│   ├── .env.example
│   ├── routes/                 # auth, chats, upload, quiz, improvements
│   └── services/               # pdf_extractor, ocr_service, text_optimizer, llm_service, question_generator
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    └── src/
        ├── App.jsx
        ├── api/client.js
        ├── context/AuthContext.jsx
        ├── utils/formatters.js
        └── components/         # AuthPage, Sidebar, ChatWorkspace, QuizCard, ResultView, ImprovementModal, ProfileModal, SettingsModal
```

## Setup & Run Guide

### 1. MySQL Database

1. Make sure MySQL Server is running.
2. Import the schema (optional — the backend also auto-creates tables on startup if credentials are valid):
   ```bash
   mysql -u root -p < database/schema.sql
   ```

### 2. Backend (Flask + PyMuPDF + Tesseract OCR)

1. Install **Tesseract OCR** (for image notes & scanned PDFs):
   - **Windows**: Install from [UB-Mannheim Tesseract](https://github.com/UB-Mannheim/tesseract/wiki) and note the path (usually `C:\Program Files\Tesseract-OCR\tesseract.exe`).
   - **Ubuntu / WSL**: `sudo apt install tesseract-ocr`
   - **macOS**: `brew install tesseract`

2. Create a Python virtual environment and install dependencies:
   ```bash
   cd backend
   python -m venv venv
   # Windows PowerShell:
   .\venv\Scripts\Activate.ps1
   # Linux/macOS/WSL:
   source venv/bin/activate

   pip install -r requirements.txt
   ```

3. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Edit `backend/.env` and set:
   - `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE=study_buddy`
   - `JWT_SECRET_KEY` (any strong random string)
   - *(Optional)* `GEMINI_API_KEY` or `OPENAI_API_KEY` for live LLM generation
   - *(Windows optional)* `TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe`

4. Run the Flask API:
   ```bash
   python app.py
   ```
   API starts at `http://127.0.0.1:5000` (check `http://127.0.0.1:5000/api/health` to verify MySQL, LLM, and OCR status).

### 3. Frontend (React + Tailwind CSS + Chart.js)

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser!
