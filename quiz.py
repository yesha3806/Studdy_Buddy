import json
import uuid
from flask import Blueprint, request, jsonify, g
from db import query_one, query_all, execute
from services.auth_middleware import auth_required
from services.question_generator import (
    FORMAT_META,
    generate_quiz_questions,
    grade_quiz_submission,
    normalize_format,
)

quiz_bp = Blueprint("quiz", __name__, url_prefix="/api/quiz")


def _parse_json(raw, default=None):
    if not raw:
        return default if default is not None else []
    try:
        return json.loads(raw)
    except Exception:
        return default if default is not None else []


@quiz_bp.route("/generate", methods=["POST"])
@auth_required
def generate():
    data = request.get_json(silent=True) or {}
    chat_id = data.get("chat_id")
    if not chat_id:
        return jsonify({"error": "chat_id is required."}), 400

    chat = query_one(
        "SELECT id, title, active_topic FROM chats WHERE id = %s AND user_id = %s",
        (chat_id, g.current_user["id"]),
    )
    if not chat:
        return jsonify({"error": "Study chat not found."}), 404

    q_format = normalize_format(data.get("format", "mcq"))
    default_cnt = int(g.current_user.get("default_quiz_count") or 5)
    raw_count = data.get("count", default_cnt)
    count = 6 if int(raw_count) >= 6 else 5
    document_id = data.get("document_id")
    topic = (data.get("topic") or chat.get("active_topic") or "").strip()
    regenerate = bool(data.get("regenerate", False))

    raw_text = ""
    if document_id:
        doc = query_one(
            "SELECT id, filename, compressed_text, extracted_text FROM documents "
            "WHERE id = %s AND chat_id = %s AND user_id = %s",
            (document_id, chat_id, g.current_user["id"]),
        )
        if doc:
            raw_text = doc.get("compressed_text") or doc.get("extracted_text") or ""
            if not topic:
                topic = doc["filename"]
    else:
        # Use most recent document in the chat if none explicitly passed
        doc = query_one(
            "SELECT id, filename, compressed_text, extracted_text FROM documents "
            "WHERE chat_id = %s AND user_id = %s ORDER BY created_at DESC LIMIT 1",
            (chat_id, g.current_user["id"]),
        )
        if doc and not data.get("ignore_document"):
            document_id = doc["id"]
            raw_text = doc.get("compressed_text") or doc.get("extracted_text") or ""

    if not topic and not raw_text:
        return jsonify({"error": "Please enter a topic or upload a PDF/image first."}), 400

    token_saver = bool(g.current_user.get("token_saver", 1))
    salt = uuid.uuid4().hex[:8] if regenerate else ""

    generated = generate_quiz_questions(
        topic=topic or "Study Notes",
        raw_text=raw_text,
        q_format=q_format,
        count=count,
        token_saver=token_saver,
        salt=salt,
    )
    questions = generated["questions"]
    actual_count = len(questions)
    fmt_label = FORMAT_META[q_format]["label"]
    quiz_title = f"{topic or 'Study Notes'} — {fmt_label} Quiz"[:250]

    quiz_id = execute(
        """
        INSERT INTO quizzes (
            chat_id, user_id, document_id, title, source_topic,
            question_format, question_count, status,
            tokens_used, tokens_saved, generation_mode
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, 'in_progress', %s, %s, %s)
        """,
        (
            chat_id,
            g.current_user["id"],
            document_id,
            quiz_title,
            (topic or "Study Notes")[:250],
            q_format,
            actual_count,
            int(generated["tokens_used"]),
            int(generated["tokens_saved"]),
            generated["generation_mode"],
        ),
    )

    saved_questions = []
    for idx, q in enumerate(questions):
        qid = execute(
            """
            INSERT INTO quiz_questions (
                quiz_id, question_index, topic, question_text,
                options_json, correct_answer, key_points_json, explanation, max_marks
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                quiz_id,
                idx,
                q["topic"][:155],
                q["question_text"],
                json.dumps(q["options"], ensure_ascii=False),
                q["correct_answer"],
                json.dumps(q["key_points"], ensure_ascii=False),
                q["explanation"],
                float(q["max_marks"]),
            ),
        )
        q_out = {
            "id": qid,
            "question_index": idx,
            "topic": q["topic"],
            "question_text": q["question_text"],
            "options": q["options"],
            "max_marks": float(q["max_marks"]),
        }
        # Revision flashcards reveal the answer when the user flips the card
        if q_format == "revision":
            q_out["correct_answer"] = q["correct_answer"]
            q_out["key_points"] = q["key_points"]
            q_out["explanation"] = q["explanation"]
        saved_questions.append(q_out)

    new_title = chat["title"]
    if chat["title"] == "New Study Chat" and topic:
        new_title = topic[:60]
    execute(
        "UPDATE chats SET title = %s, active_topic = %s, updated_at = CURRENT_TIMESTAMP WHERE id = %s",
        (new_title, topic or chat.get("active_topic"), chat_id),
    )

    msg_text = f"Created a **{actual_count}-question {fmt_label}** quiz on **{topic or 'your notes'}**. Good luck!"
    msg_id = execute(
        "INSERT INTO messages (chat_id, role, content, message_type, metadata_json) "
        "VALUES (%s, 'assistant', %s, 'quiz', %s)",
        (chat_id, msg_text, json.dumps({"quiz_id": quiz_id, "format": q_format, "count": actual_count})),
    )

    return jsonify({
        "quiz": {
            "id": quiz_id,
            "chat_id": chat_id,
            "document_id": document_id,
            "title": quiz_title,
            "source_topic": topic or "Study Notes",
            "question_format": q_format,
            "question_count": actual_count,
            "status": "in_progress",
            "summary": None,
            "review": None,
            "tokens_used": int(generated["tokens_used"]),
            "tokens_saved": int(generated["tokens_saved"]),
            "generation_mode": generated["generation_mode"],
            "questions": saved_questions,
        },
        "message": {
            "id": msg_id,
            "role": "assistant",
            "content": msg_text,
            "message_type": "quiz",
            "metadata": {"quiz_id": quiz_id, "format": q_format, "count": actual_count},
        },
        "chat_title": new_title,
    }), 201


@quiz_bp.route("/<int:quiz_id>/submit", methods=["POST"])
@auth_required
def submit(quiz_id: int):
    quiz = query_one(
        "SELECT * FROM quizzes WHERE id = %s AND user_id = %s",
        (quiz_id, g.current_user["id"]),
    )
    if not quiz:
        return jsonify({"error": "Quiz not found."}), 404

    data = request.get_json(silent=True) or {}
    answers = data.get("answers") or {}
    if not isinstance(answers, dict):
        return jsonify({"error": "answers must be an object mapping question_id to answer."}), 400

    questions = query_all(
        "SELECT id, question_index, topic, question_text, options_json, correct_answer, "
        "key_points_json, explanation, max_marks FROM quiz_questions "
        "WHERE quiz_id = %s ORDER BY question_index ASC",
        (quiz_id,),
    )
    for q in questions:
        q["options"] = _parse_json(q["options_json"], [])
        q["key_points"] = _parse_json(q["key_points_json"], [])

    token_saver = bool(g.current_user.get("token_saver", 1))
    result = grade_quiz_submission(quiz["question_format"], questions, answers, token_saver=token_saver)
    graded_map = {item["question_id"]: item for item in result["graded"]}

    for item in result["graded"]:
        execute(
            """
            INSERT INTO quiz_attempts (quiz_id, user_id, question_id, user_answer, is_correct, marks_awarded, feedback)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            ON DUPLICATE KEY UPDATE
                user_answer = VALUES(user_answer),
                is_correct = VALUES(is_correct),
                marks_awarded = VALUES(marks_awarded),
                feedback = VALUES(feedback)
            """,
            (
                quiz_id,
                g.current_user["id"],
                item["question_id"],
                item["user_answer"],
                1 if item["is_correct"] else 0,
                float(item["marks_awarded"]),
                item["feedback"],
            ),
        )

    summary = result["summary"]
    total_tokens_used = int(quiz["tokens_used"] or 0) + int(result["tokens_used"])
    total_tokens_saved = int(quiz["tokens_saved"] or 0) + int(result["tokens_saved"])

    execute(
        """
        UPDATE quizzes
        SET status = 'completed',
            correct_count = %s,
            wrong_count = %s,
            total_marks = %s,
            awarded_marks = %s,
            accuracy = %s,
            review_json = %s,
            tokens_used = %s,
            tokens_saved = %s,
            completed_at = CURRENT_TIMESTAMP
        WHERE id = %s
        """,
        (
            summary["correct"],
            summary["wrong"],
            summary["total_marks"],
            summary["awarded_marks"],
            summary["accuracy"],
            json.dumps(result["review"], ensure_ascii=False),
            total_tokens_used,
            total_tokens_saved,
            quiz_id,
        ),
    )

    msg_text = (
        f"Quiz complete! You scored **{summary['correct']}/{summary['total']} right** "
        f"({summary['accuracy']}%). Scroll down to review strong/weak topics and improvements."
    )
    msg_id = execute(
        "INSERT INTO messages (chat_id, role, content, message_type, metadata_json) "
        "VALUES (%s, 'assistant', %s, 'result', %s)",
        (quiz["chat_id"], msg_text, json.dumps({"quiz_id": quiz_id, **summary})),
    )
    execute("UPDATE chats SET updated_at = CURRENT_TIMESTAMP WHERE id = %s", (quiz["chat_id"],))

    full_questions = []
    for q in questions:
        att = graded_map.get(q["id"])
        full_questions.append({
            "id": q["id"],
            "question_index": int(q["question_index"]),
            "topic": q["topic"],
            "question_text": q["question_text"],
            "options": q["options"],
            "correct_answer": q["correct_answer"],
            "key_points": q["key_points"],
            "explanation": q["explanation"],
            "max_marks": float(q["max_marks"]),
            "attempt": {
                "user_answer": att["user_answer"],
                "is_correct": att["is_correct"],
                "marks_awarded": att["marks_awarded"],
                "feedback": att["feedback"],
            } if att else None,
        })

    return jsonify({
        "quiz": {
            "id": quiz_id,
            "chat_id": quiz["chat_id"],
            "document_id": quiz["document_id"],
            "title": quiz["title"],
            "source_topic": quiz["source_topic"],
            "question_format": quiz["question_format"],
            "question_count": int(quiz["question_count"]),
            "status": "completed",
            "summary": summary,
            "review": result["review"],
            "tokens_used": total_tokens_used,
            "tokens_saved": total_tokens_saved,
            "generation_mode": quiz["generation_mode"],
            "questions": full_questions,
        },
        "message": {
            "id": msg_id,
            "role": "assistant",
            "content": msg_text,
            "message_type": "result",
            "metadata": {"quiz_id": quiz_id, **summary},
        },
    })
