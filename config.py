import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


class Config:
    FLASK_ENV = os.getenv("FLASK_ENV", "development")
    FLASK_PORT = int(os.getenv("FLASK_PORT", "5000"))
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "study-buddy-dev-secret-change-in-production")
    JWT_EXP_HOURS = int(os.getenv("JWT_EXP_HOURS", "168"))  # 7 days
    CORS_ORIGINS = [
        o.strip()
        for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if o.strip()
    ]

    # MySQL
    MYSQL_HOST = os.getenv("MYSQL_HOST", "127.0.0.1")
    MYSQL_PORT = int(os.getenv("MYSQL_PORT", "3306"))
    MYSQL_USER = os.getenv("MYSQL_USER", "root")
    MYSQL_PASSWORD = os.getenv("MYSQL_PASSWORD", "")
    MYSQL_DATABASE = os.getenv("MYSQL_DATABASE", "study_buddy")

    # LLM API
    LLM_PROVIDER = os.getenv("LLM_PROVIDER", "auto").lower()
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip()
    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
    OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
    OPENAI_BASE_URL = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")

    # Token efficiency caps
    MAX_CONTEXT_CHARS = int(os.getenv("MAX_CONTEXT_CHARS", "3200"))
    MAX_QUIZ_TOKENS = int(os.getenv("MAX_QUIZ_TOKENS", "1100"))
    MAX_EXPLAIN_TOKENS = int(os.getenv("MAX_EXPLAIN_TOKENS", "900"))

    # OCR
    TESSERACT_CMD = os.getenv("TESSERACT_CMD", "").strip()

    # Uploads
    UPLOAD_FOLDER = str(BASE_DIR / "uploads")
    MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "12"))
    MAX_CONTENT_LENGTH = MAX_UPLOAD_MB * 1024 * 1024
    ALLOWED_PDF_EXT = {"pdf"}
    ALLOWED_IMAGE_EXT = {"png", "jpg", "jpeg", "webp", "bmp", "tiff"}
    ALLOWED_TEXT_EXT = {"txt", "md"}

    @classmethod
    def active_llm_provider(cls) -> str:
        if cls.LLM_PROVIDER == "gemini" and cls.GEMINI_API_KEY:
            return "gemini"
        if cls.LLM_PROVIDER == "openai" and cls.OPENAI_API_KEY:
            return "openai"
        if cls.LLM_PROVIDER == "auto":
            if cls.GEMINI_API_KEY:
                return "gemini"
            if cls.OPENAI_API_KEY:
                return "openai"
        return "local_fallback"
