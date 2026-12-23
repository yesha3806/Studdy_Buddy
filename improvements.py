import json
from flask import Blueprint, request, jsonify, g
from db import query_one, execute
from services.auth_middleware import auth_required
from services.question_generator import generate_topic_explanation
from services.text_optimizer import hash_text
from routes.upload import _extract_uploaded_file

improvements_bp = Blueprint("improvements", __name__, url_prefix="/api/topics")


@improvements_bp.route("/explain", methods=["POST"])
@auth_required
def explain_topic():
    """
    Explain a weak/selected topic in detail.
    Accepts either JSON or multipart/form-data (when the student uploads notes/PDF/image!).
    Caches explanations in MySQL per (user, topic, notes_hash) to save tokens.
    """
    notes_text = ""
    notes_filename = None
    uploaded_method = None

    if request.content_type and "multipart/form-data" in request.content_type.lower():
        topic = (request.form.get("topic") or "").strip()
        chat_id = request.form.get("chat_id", type=int)
        quiz_id = request.form.get("quiz_id", type=int)
        weak_context = (request.form.get("weak_context") or "").strip()
        pasted_notes = (request.form.get("notes_text") or "").strip()
        notes_text = pasted_notes

        if "file" in request.files and request.files["file"].filename:
            try:
                extracted = _extract_uploaded_file(request.files["file"])
                notes_filename = extracted["filename"]
                uploaded_method = extracted["extraction_method"]
                notes_text = (
                    f"{pasted_notes}\n\n{extracted['raw_text']}".strip()
                    if pasted_notes
                    else extracted["raw_text"]
                )
            except ValueError as exc:
                return jsonify({"error": str(exc)}), 400
            except RuntimeError as exc:
                return jsonify({"error": str(exc)}), 503
            except Exception as exc:
                return jsonify({"error": f"Could not process notes file: {exc}"}), 500
    else:
        data = request.get_json(silent=True) or {}
        topic = (data.get("topic") or "").strip()
        chat_id = data.get("chat_id")
        quiz_id = data.get("quiz_id")
        weak_context = (data.get("weak_context") or "").strip()
        notes_text = (data.get("notes_text") or "").strip()
        notes_filename = (data.get("notes_filename") or "").strip() or None

    if not topic:
        return jsonify({"error": "Topic name is required."}), 400

    # If no notes uploaded directly, check if the chat has a saved document for subtle context
    notes_hash = hash_text(notes_text)
    if not notes_text and quiz_id:
        quiz = query_one(
            "SELECT document_id FROM quizzes WHERE id = %s AND user_id = %s",
            (quiz_id, g.current_user["id"]),
        )
        if quiz and quiz.get("document_id"):
            doc = query_one(
                "SELECT filename, compressed_text FROM documents WHERE id = %s",
                (quiz["document_id"],),
            )
            if doc and doc.get("compressed_text"):
                notes_text = doc["compressed_text"]
                notes_filename = doc["filename"]
                notes_hash = f"doc:{quiz['document_id']}"

    # Check user's saved explanation cache first
    saved = query_one(
        """
        SELECT id, explanation_json, notes_filename, tokens_used, tokens_saved, generation_mode, created_at
        FROM topic_explanations
        WHERE user_id = %s AND LOWER(topic) = LOWER(%s) AND notes_hash = %s
        ORDER BY created_at DESC LIMIT 1
        """,
        (g.current_user["id"], topic[:250], notes_hash),
    )
    if saved:
        try:
            exp_obj = json.loads(saved["explanation_json"])
            return jsonify({
                "id": saved["id"],
                "explanation": exp_obj,
                "tokens_used": 0,
                "tokens_saved": int(saved["tokens_saved"] or 0) + 350,
                "generation_mode": "cached",
                "extraction_method": uploaded_method,
            })
        except Exception:
            pass

    token_saver = bool(g.current_user.get("token_saver", 1))
    result = generate_topic_explanation(
        topic=topic,
        notes_text=notes_text,
        notes_filename=notes_filename,
        weak_context=weak_context,
        token_saver=token_saver,
    )

    exp_id = execute(
        """
        INSERT INTO topic_explanations (
            user_id, chat_id, quiz_id, topic, notes_hash, notes_filename,
            explanation_json, tokens_used, tokens_saved, generation_mode
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """,
        (
            g.current_user["id"],
            chat_id,
            quiz_id,
            topic[:250],
            notes_hash,
            notes_filename,
            json.dumps(result["explanation"], ensure_ascii=False),
            int(result["tokens_used"]),
            int(result["tokens_saved"]),
            result["generation_mode"],
        ),
    )

    return jsonify({
        "id": exp_id,
        "explanation": result["explanation"],
        "tokens_used": int(result["tokens_used"]),
        "tokens_saved": int(result["tokens_saved"]),
        "generation_mode": result["generation_mode"],
        "extraction_method": uploaded_method,
    })
