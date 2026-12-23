import os
from flask import Flask, jsonify
from flask_cors import CORS
from config import Config
from db import init_db
from routes.auth import auth_bp
from routes.chats import chats_bp
from routes.upload import upload_bp
from routes.quiz import quiz_bp
from routes.improvements import improvements_bp
from services.ocr_service import configure_tesseract


def create_app() -> Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = Config.MAX_CONTENT_LENGTH
    app.config["UPLOAD_FOLDER"] = Config.UPLOAD_FOLDER
    os.makedirs(Config.UPLOAD_FOLDER, exist_ok=True)

    CORS(
        app,
        resources={r"/api/*": {"origins": Config.CORS_ORIGINS}},
        supports_credentials=True,
    )

    app.register_blueprint(auth_bp)
    app.register_blueprint(chats_bp)
    app.register_blueprint(upload_bp)
    app.register_blueprint(quiz_bp)
    app.register_blueprint(improvements_bp)

    db_ok, db_msg = init_db()
    if not db_ok:
        print(f"[StudyBuddy] {db_msg}")
    else:
        print(f"[StudyBuddy] {db_msg}")

    @app.route("/", methods=["GET"])
    def home():
        return jsonify({
            "app": "Study Buddy API",
            "status": "running",
            "db_ready": db_ok,
            "llm_provider": Config.active_llm_provider(),
        })

    @app.route("/api/health", methods=["GET"])
    def health():
        ocr_ok, ocr_info = configure_tesseract()
        return jsonify({
            "status": "ok",
            "database": {"connected": db_ok, "message": db_msg},
            "llm": {
                "provider": Config.active_llm_provider(),
                "model": (
                    Config.GEMINI_MODEL
                    if Config.active_llm_provider() == "gemini"
                    else Config.OPENAI_MODEL
                    if Config.active_llm_provider() == "openai"
                    else "Built-in Token-Free Smart Engine"
                ),
            },
            "ocr": {"available": ocr_ok, "info": ocr_info},
            "token_optimizer": {
                "max_context_chars": Config.MAX_CONTEXT_CHARS,
                "max_quiz_tokens": Config.MAX_QUIZ_TOKENS,
                "max_explain_tokens": Config.MAX_EXPLAIN_TOKENS,
            },
        })

    @app.errorhandler(413)
    def file_too_large(_e):
        return jsonify({"error": f"File exceeds {Config.MAX_UPLOAD_MB} MB upload limit."}), 413

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=Config.FLASK_PORT, debug=(Config.FLASK_ENV == "development"))
