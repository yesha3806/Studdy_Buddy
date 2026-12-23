import re
from flask import Blueprint, request, jsonify, g
from werkzeug.security import generate_password_hash, check_password_hash
from db import query_one, query_all, execute
from services.auth_middleware import create_token, auth_required

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _serialize_user(user: dict) -> dict:
    return {
        "id": user["id"],
        "email": user["email"],
        "full_name": user.get("full_name") or user["email"].split("@")[0].title(),
        "study_goal": user.get("study_goal") or "Ace my exams with smart practice",
        "theme": user.get("theme") or "light",
        "default_quiz_count": int(user.get("default_quiz_count") or 5),
        "token_saver": bool(user.get("token_saver", 1)),
        "created_at": str(user.get("created_at") or ""),
    }


@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    full_name = (data.get("full_name") or "").strip()[:120]

    if not EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters long."}), 400

    existing = query_one("SELECT id FROM users WHERE email = %s", (email,))
    if existing:
        return jsonify({"error": "An account with this email already exists. Please log in."}), 409

    if not full_name:
        full_name = email.split("@")[0].replace(".", " ").replace("_", " ").title()

    pw_hash = generate_password_hash(password)
    user_id = execute(
        "INSERT INTO users (email, password_hash, full_name) VALUES (%s, %s, %s)",
        (email, pw_hash, full_name),
    )
    user = query_one(
        "SELECT id, email, full_name, study_goal, theme, default_quiz_count, token_saver, created_at "
        "FROM users WHERE id = %s",
        (user_id,),
    )
    token = create_token(user_id, email)
    return jsonify({"token": token, "user": _serialize_user(user)}), 201


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    user = query_one(
        "SELECT id, email, password_hash, full_name, study_goal, theme, default_quiz_count, token_saver, created_at "
        "FROM users WHERE email = %s",
        (email,),
    )
    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Invalid email or password."}), 401

    token = create_token(user["id"], user["email"])
    return jsonify({"token": token, "user": _serialize_user(user)}), 200


@auth_bp.route("/me", methods=["GET"])
@auth_required
def me():
    user = g.current_user
    stats = query_one(
        """
        SELECT
            COUNT(DISTINCT q.id) AS total_quizzes,
            COALESCE(SUM(q.correct_count), 0) AS total_correct,
            COALESCE(SUM(q.wrong_count), 0) AS total_wrong,
            COALESCE(SUM(q.tokens_used), 0) AS total_tokens_used,
            COALESCE(SUM(q.tokens_saved), 0) AS total_tokens_saved
        FROM quizzes q
        WHERE q.user_id = %s AND q.status = 'completed'
        """,
        (user["id"],),
    ) or {}
    chat_row = query_one("SELECT COUNT(*) AS total_chats FROM chats WHERE user_id = %s", (user["id"],)) or {}

    # Aggregate strong/weak topics across recent completed quizzes
    topic_rows = query_all(
        """
        SELECT qq.topic,
               SUM(CASE WHEN qa.is_correct = 1 THEN 1 ELSE 0 END) AS right_cnt,
               COUNT(*) AS total_cnt
        FROM quiz_attempts qa
        JOIN quiz_questions qq ON qq.id = qa.question_id
        WHERE qa.user_id = %s
        GROUP BY qq.topic
        ORDER BY total_cnt DESC
        LIMIT 12
        """,
        (user["id"],),
    )
    strong = []
    weak = []
    for r in topic_rows:
        acc = round((int(r["right_cnt"] or 0) / max(1, int(r["total_cnt"] or 1))) * 100, 1)
        item = {"topic": r["topic"], "accuracy": acc, "attempts": int(r["total_cnt"])}
        if acc >= 70:
            strong.append(item)
        else:
            weak.append(item)

    total_answered = int(stats.get("total_correct") or 0) + int(stats.get("total_wrong") or 0)
    overall_accuracy = round((int(stats.get("total_correct") or 0) / max(1, total_answered)) * 100, 1) if total_answered else 0.0

    return jsonify({
        "user": _serialize_user(user),
        "stats": {
            "total_chats": int(chat_row.get("total_chats") or 0),
            "total_quizzes": int(stats.get("total_quizzes") or 0),
            "total_correct": int(stats.get("total_correct") or 0),
            "total_wrong": int(stats.get("total_wrong") or 0),
            "overall_accuracy": overall_accuracy,
            "total_tokens_used": int(stats.get("total_tokens_used") or 0),
            "total_tokens_saved": int(stats.get("total_tokens_saved") or 0),
            "strong_topics": strong[:5],
            "weak_topics": weak[:5],
        },
    })


@auth_bp.route("/profile", methods=["PUT"])
@auth_required
def update_profile():
    user = g.current_user
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") if "full_name" in data else user.get("full_name") or "").strip()[:120]
    study_goal = (data.get("study_goal") if "study_goal" in data else user.get("study_goal") or "").strip()[:255]

    execute(
        "UPDATE users SET full_name = %s, study_goal = %s WHERE id = %s",
        (full_name, study_goal, user["id"]),
    )
    updated = query_one(
        "SELECT id, email, full_name, study_goal, theme, default_quiz_count, token_saver, created_at "
        "FROM users WHERE id = %s",
        (user["id"],),
    )
    return jsonify({"user": _serialize_user(updated), "message": "Profile updated successfully."})


@auth_bp.route("/settings", methods=["PUT"])
@auth_required
def update_settings():
    user = g.current_user
    data = request.get_json(silent=True) or {}

    theme = data.get("theme", user.get("theme") or "light")
    if theme not in ("light", "dark"):
        theme = "light"

    raw_count = data.get("default_quiz_count", user.get("default_quiz_count") or 5)
    default_quiz_count = 6 if int(raw_count) >= 6 else 5
    token_saver = 1 if data.get("token_saver", bool(user.get("token_saver", 1))) else 0

    execute(
        "UPDATE users SET theme = %s, default_quiz_count = %s, token_saver = %s WHERE id = %s",
        (theme, default_quiz_count, token_saver, user["id"]),
    )
    updated = query_one(
        "SELECT id, email, full_name, study_goal, theme, default_quiz_count, token_saver, created_at "
        "FROM users WHERE id = %s",
        (user["id"],),
    )
    return jsonify({"user": _serialize_user(updated), "message": "Settings saved."})
