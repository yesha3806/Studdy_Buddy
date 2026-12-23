import json
from flask import Blueprint, request, jsonify, g
from db import query_one, query_all, execute
from services.auth_middleware import auth_required

chats_bp = Blueprint("chats", __name__, url_prefix="/api/chats")


def _parse_json(raw, default=None):
    if not raw:
        return default if default is not None else {}
    try:
        return json.loads(raw)
    except Exception:
        return default if default is not None else {}


@chats_bp.route("", methods=["GET"])
@auth_required
def list_chats():
    rows = query_all(
        """
        SELECT c.id, c.title, c.active_topic, c.created_at, c.updated_at,
               (SELECT COUNT(*) FROM quizzes q WHERE q.chat_id = c.id) AS quiz_count,
               (SELECT MAX(q.accuracy) FROM quizzes q WHERE q.chat_id = c.id AND q.status = 'completed') AS best_accuracy,
               (SELECT q.question_format FROM quizzes q WHERE q.chat_id = c.id ORDER BY q.created_at DESC LIMIT 1) AS last_format
        FROM chats c
        WHERE c.user_id = %s
        ORDER BY c.updated_at DESC
        LIMIT 100
        """,
        (g.current_user["id"],),
    )
    chats = []
    for r in rows:
        chats.append({
            "id": r["id"],
            "title": r["title"],
            "active_topic": r["active_topic"],
            "quiz_count": int(r["quiz_count"] or 0),
            "best_accuracy": float(r["best_accuracy"]) if r["best_accuracy"] is not None else None,
            "last_format": r["last_format"],
            "created_at": str(r["created_at"]),
            "updated_at": str(r["updated_at"]),
        })
    return jsonify({"chats": chats})


@chats_bp.route("", methods=["POST"])
@auth_required
def create_chat():
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "New Study Chat").strip()[:255]
    chat_id = execute(
        "INSERT INTO chats (user_id, title) VALUES (%s, %s)",
        (g.current_user["id"], title),
    )
    chat = query_one(
        "SELECT id, title, active_topic, created_at, updated_at FROM chats WHERE id = %s",
        (chat_id,),
    )
    return jsonify({
        "chat": {
            "id": chat["id"],
            "title": chat["title"],
            "active_topic": chat["active_topic"],
            "quiz_count": 0,
            "best_accuracy": None,
            "last_format": None,
            "created_at": str(chat["created_at"]),
            "updated_at": str(chat["updated_at"]),
        }
    }), 201


@chats_bp.route("/<int:chat_id>", methods=["GET"])
@auth_required
def get_chat(chat_id: int):
    chat = query_one(
        "SELECT id, title, active_topic, created_at, updated_at FROM chats WHERE id = %s AND user_id = %s",
        (chat_id, g.current_user["id"]),
    )
    if not chat:
        return jsonify({"error": "Study chat not found."}), 404

    raw_messages = query_all(
        "SELECT id, role, content, message_type, metadata_json, created_at "
        "FROM messages WHERE chat_id = %s ORDER BY created_at ASC, id ASC",
        (chat_id,),
    )
    messages = [
        {
            "id": m["id"],
            "role": m["role"],
            "content": m["content"],
            "message_type": m["message_type"],
            "metadata": _parse_json(m["metadata_json"], {}),
            "created_at": str(m["created_at"]),
        }
        for m in raw_messages
    ]

    raw_docs = query_all(
        "SELECT id, filename, file_type, extraction_method, raw_char_count, "
        "compressed_char_count, topics_json, created_at "
        "FROM documents WHERE chat_id = %s ORDER BY created_at DESC",
        (chat_id,),
    )
    documents = [
        {
            "id": d["id"],
            "filename": d["filename"],
            "file_type": d["file_type"],
            "extraction_method": d["extraction_method"],
            "raw_char_count": int(d["raw_char_count"] or 0),
            "compressed_char_count": int(d["compressed_char_count"] or 0),
            "topics": _parse_json(d["topics_json"], []),
            "created_at": str(d["created_at"]),
        }
        for d in raw_docs
    ]

    raw_quizzes = query_all(
        "SELECT id, document_id, title, source_topic, question_format, question_count, "
        "status, correct_count, wrong_count, total_marks, awarded_marks, accuracy, "
        "review_json, tokens_used, tokens_saved, generation_mode, created_at, completed_at "
        "FROM quizzes WHERE chat_id = %s ORDER BY created_at ASC",
        (chat_id,),
    )
    quizzes = []
    for q in raw_quizzes:
        qs = query_all(
            "SELECT id, question_index, topic, question_text, options_json, correct_answer, "
            "key_points_json, explanation, max_marks FROM quiz_questions "
            "WHERE quiz_id = %s ORDER BY question_index ASC",
            (q["id"],),
        )
        attempts = query_all(
            "SELECT question_id, user_answer, is_correct, marks_awarded, feedback "
            "FROM quiz_attempts WHERE quiz_id = %s",
            (q["id"],),
        )
        attempt_map = {a["question_id"]: a for a in attempts}
        formatted_qs = []
        for item in qs:
            att = attempt_map.get(item["id"])
            q_obj = {
                "id": item["id"],
                "question_index": int(item["question_index"]),
                "topic": item["topic"],
                "question_text": item["question_text"],
                "options": _parse_json(item["options_json"], []),
                "max_marks": float(item["max_marks"]),
            }
            if q["status"] == "completed" or q["question_format"] == "revision":
                q_obj["correct_answer"] = item["correct_answer"]
                q_obj["key_points"] = _parse_json(item["key_points_json"], [])
                q_obj["explanation"] = item["explanation"]
            if att:
                q_obj["attempt"] = {
                    "user_answer": att["user_answer"],
                    "is_correct": bool(att["is_correct"]),
                    "marks_awarded": float(att["marks_awarded"]),
                    "feedback": att["feedback"],
                }
            formatted_qs.append(q_obj)

        quizzes.append({
            "id": q["id"],
            "document_id": q["document_id"],
            "title": q["title"],
            "source_topic": q["source_topic"],
            "question_format": q["question_format"],
            "question_count": int(q["question_count"]),
            "status": q["status"],
            "summary": {
                "total": int(q["question_count"]),
                "correct": int(q["correct_count"] or 0),
                "wrong": int(q["wrong_count"] or 0),
                "total_marks": float(q["total_marks"] or 0),
                "awarded_marks": float(q["awarded_marks"] or 0),
                "accuracy": float(q["accuracy"] or 0),
            } if q["status"] == "completed" else None,
            "review": _parse_json(q["review_json"], None) if q["status"] == "completed" else None,
            "tokens_used": int(q["tokens_used"] or 0),
            "tokens_saved": int(q["tokens_saved"] or 0),
            "generation_mode": q["generation_mode"],
            "questions": formatted_qs,
            "created_at": str(q["created_at"]),
            "completed_at": str(q["completed_at"]) if q["completed_at"] else None,
        })

    return jsonify({
        "chat": {
            "id": chat["id"],
            "title": chat["title"],
            "active_topic": chat["active_topic"],
            "created_at": str(chat["created_at"]),
            "updated_at": str(chat["updated_at"]),
        },
        "messages": messages,
        "documents": documents,
        "quizzes": quizzes,
    })


@chats_bp.route("/<int:chat_id>", methods=["PUT"])
@auth_required
def rename_chat(chat_id: int):
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()[:255]
    if not title:
        return jsonify({"error": "Title cannot be empty."}), 400
    chat = query_one("SELECT id FROM chats WHERE id = %s AND user_id = %s", (chat_id, g.current_user["id"]))
    if not chat:
        return jsonify({"error": "Study chat not found."}), 404
    execute("UPDATE chats SET title = %s WHERE id = %s", (title, chat_id))
    return jsonify({"id": chat_id, "title": title})


@chats_bp.route("/<int:chat_id>", methods=["DELETE"])
@auth_required
def delete_chat(chat_id: int):
    chat = query_one("SELECT id FROM chats WHERE id = %s AND user_id = %s", (chat_id, g.current_user["id"]))
    if not chat:
        return jsonify({"error": "Study chat not found."}), 404
    execute("DELETE FROM chats WHERE id = %s", (chat_id,))
    return jsonify({"message": "Study chat deleted.", "id": chat_id})


@chats_bp.route("/<int:chat_id>/prompt-topic", methods=["POST"])
@auth_required
def prompt_topic(chat_id: int):
    """
    Save a user topic message in the chat and immediately respond asking
    which quiz format (MCQ, 2 Markers, 5 Markers, Revision) they want.
    """
    chat = query_one("SELECT id, title FROM chats WHERE id = %s AND user_id = %s", (chat_id, g.current_user["id"]))
    if not chat:
        return jsonify({"error": "Study chat not found."}), 404

    data = request.get_json(silent=True) or {}
    topic = (data.get("topic") or "").strip()
    if not topic:
        return jsonify({"error": "Please enter a topic or study notes."}), 400

    # If the user pasted long notes, store them as a text document too for compression
    document_id = None
    doc_payload = None
    if len(topic) > 140:
        from services.text_optimizer import compress_for_llm
        from config import Config
        comp = compress_for_llm(topic, max_chars=Config.MAX_CONTEXT_CHARS)
        short_title = (comp["topics"][0] if comp["topics"] else topic[:48]).strip()[:120]
        document_id = execute(
            """
            INSERT INTO documents (chat_id, user_id, filename, file_type, extraction_method,
                                   raw_char_count, compressed_char_count, extracted_text, compressed_text, topics_json)
            VALUES (%s, %s, %s, 'text', 'text', %s, %s, %s, %s, %s)
            """,
            (
                chat_id,
                g.current_user["id"],
                f"Notes: {short_title[:40]}",
                comp["raw_char_count"],
                comp["compressed_char_count"],
                topic,
                comp["compressed_text"],
                json.dumps(comp["topics"]),
            ),
        )
        doc_payload = {
            "id": document_id,
            "filename": f"Notes: {short_title[:40]}",
            "file_type": "text",
            "extraction_method": "text",
            "raw_char_count": comp["raw_char_count"],
            "compressed_char_count": comp["compressed_char_count"],
            "topics": comp["topics"],
        }
        topic_label = short_title
    else:
        topic_label = topic[:180]

    user_msg_id = execute(
        "INSERT INTO messages (chat_id, role, content, message_type, metadata_json) "
        "VALUES (%s, 'user', %s, 'text', %s)",
        (chat_id, topic, json.dumps({"document_id": document_id}) if document_id else "{}"),
    )

    new_title = chat["title"]
    if chat["title"] == "New Study Chat":
        new_title = topic_label[:60]

    execute(
        "UPDATE chats SET title = %s, active_topic = %s, updated_at = CURRENT_TIMESTAMP WHERE id = %s",
        (new_title, topic_label, chat_id),
    )

    format_prompt_meta = {
        "topic": topic_label,
        "document_id": document_id,
        "formats": [
            {"id": "mcq", "label": "MCQ", "desc": "Multiple choice"},
            {"id": "2_marker", "label": "2 Markers", "desc": "Short answers"},
            {"id": "5_marker", "label": "5 Markers", "desc": "Detailed answers"},
            {"id": "revision", "label": "Revision", "desc": "Quick flashcards"},
        ],
    }
    assistant_text = (
        f"Got it! I'm ready to create a practice quiz on **{topic_label}**. "
        "Which question format would you like?"
    )
    bot_msg_id = execute(
        "INSERT INTO messages (chat_id, role, content, message_type, metadata_json) "
        "VALUES (%s, 'assistant', %s, 'format_prompt', %s)",
        (chat_id, assistant_text, json.dumps(format_prompt_meta)),
    )

    return jsonify({
        "chat_title": new_title,
        "active_topic": topic_label,
        "document": doc_payload,
        "messages": [
            {
                "id": user_msg_id,
                "role": "user",
                "content": topic,
                "message_type": "text",
                "metadata": {"document_id": document_id} if document_id else {},
            },
            {
                "id": bot_msg_id,
                "role": "assistant",
                "content": assistant_text,
                "message_type": "format_prompt",
                "metadata": format_prompt_meta,
            },
        ],
    }), 201
