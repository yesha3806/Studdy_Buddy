import json
import os
import uuid
from pathlib import Path
from flask import Blueprint, request, jsonify, g
from werkzeug.utils import secure_filename
from config import Config
from db import query_one, execute
from services.auth_middleware import auth_required
from services.pdf_extractor import extract_text_with_ocr_fallback
from services.ocr_service import extract_text_from_image_path
from services.text_optimizer import compress_for_llm

upload_bp = Blueprint("upload", __name__, url_prefix="/api/upload")


def _extract_uploaded_file(file_storage) -> dict:
    """Save temporarily, extract text via PyMuPDF / Tesseract OCR / UTF-8 text, and remove temp file."""
    original_name = secure_filename(file_storage.filename or "document")
    if not original_name:
        original_name = "document"
    ext = original_name.rsplit(".", 1)[-1].lower() if "." in original_name else ""

    os.makedirs(Config.UPLOAD_FOLDER, exist_ok=True)
    temp_name = f"{uuid.uuid4().hex}_{original_name}"
    temp_path = os.path.join(Config.UPLOAD_FOLDER, temp_name)
    file_storage.save(temp_path)

    try:
        if ext in Config.ALLOWED_PDF_EXT:
            raw_text, method = extract_text_with_ocr_fallback(temp_path)
            file_type = "pdf"
        elif ext in Config.ALLOWED_IMAGE_EXT:
            raw_text, method = extract_text_from_image_path(temp_path)
            file_type = "image"
        elif ext in Config.ALLOWED_TEXT_EXT:
            raw_text = Path(temp_path).read_text(encoding="utf-8", errors="ignore")
            method = "text"
            file_type = "text"
        else:
            raise ValueError(
                f"Unsupported file type '.{ext}'. Please upload a PDF, image (PNG/JPG/WEBP), or TXT/MD file."
            )
    finally:
        # Remove temporary uploaded binary after extracting text to keep storage clean
        try:
            os.remove(temp_path)
        except OSError:
            pass

    if not raw_text or len(raw_text.strip()) < 10:
        raise ValueError(
            "Could not extract readable text from this file. "
            "If it's a scanned PDF or image, make sure Tesseract OCR is installed and the image is clear."
        )

    return {
        "filename": original_name,
        "file_type": file_type,
        "extraction_method": method,
        "raw_text": raw_text.strip(),
    }


@upload_bp.route("", methods=["POST"])
@auth_required
def upload_document():
    chat_id = request.form.get("chat_id", type=int)
    if not chat_id:
        return jsonify({"error": "chat_id is required."}), 400

    chat = query_one(
        "SELECT id, title FROM chats WHERE id = %s AND user_id = %s",
        (chat_id, g.current_user["id"]),
    )
    if not chat:
        return jsonify({"error": "Study chat not found."}), 404

    if "file" not in request.files:
        return jsonify({"error": "Please select a PDF, image, or text file to upload."}), 400

    uploaded = request.files["file"]
    if not uploaded or not uploaded.filename:
        return jsonify({"error": "No file selected."}), 400

    try:
        extracted = _extract_uploaded_file(uploaded)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except RuntimeError as exc:
        return jsonify({"error": str(exc)}), 503
    except Exception as exc:
        return jsonify({"error": f"Document processing failed: {exc}"}), 500

    max_chars = Config.MAX_CONTEXT_CHARS if g.current_user.get("token_saver", 1) else int(Config.MAX_CONTEXT_CHARS * 1.8)
    comp = compress_for_llm(extracted["raw_text"], max_chars=max_chars)
    topics = comp["topics"]
    main_topic = topics[0] if topics else Path(extracted["filename"]).stem.replace("_", " ").title()

    doc_id = execute(
        """
        INSERT INTO documents (
            chat_id, user_id, filename, file_type, extraction_method,
            raw_char_count, compressed_char_count, extracted_text, compressed_text, topics_json
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """,
        (
            chat_id,
            g.current_user["id"],
            extracted["filename"],
            extracted["file_type"],
            extracted["extraction_method"],
            comp["raw_char_count"],
            comp["compressed_char_count"],
            extracted["raw_text"],
            comp["compressed_text"],
            json.dumps(topics),
        ),
    )

    new_title = chat["title"]
    if chat["title"] == "New Study Chat":
        new_title = Path(extracted["filename"]).stem.replace("_", " ").strip()[:60] or main_topic

    execute(
        "UPDATE chats SET title = %s, active_topic = %s, updated_at = CURRENT_TIMESTAMP WHERE id = %s",
        (new_title, main_topic, chat_id),
    )

    user_content = f"Uploaded {extracted['file_type'].upper()}: {extracted['filename']}"
    doc_meta = {
        "document_id": doc_id,
        "filename": extracted["filename"],
        "file_type": extracted["file_type"],
        "extraction_method": extracted["extraction_method"],
        "raw_char_count": comp["raw_char_count"],
        "compressed_char_count": comp["compressed_char_count"],
        "tokens_saved_est": comp["tokens_saved_est"],
        "topics": topics,
    }
    user_msg_id = execute(
        "INSERT INTO messages (chat_id, role, content, message_type, metadata_json) "
        "VALUES (%s, 'user', %s, 'document', %s)",
        (chat_id, user_content, json.dumps(doc_meta)),
    )

    format_prompt_meta = {
        "topic": main_topic,
        "document_id": doc_id,
        "topics": topics,
        "filename": extracted["filename"],
        "formats": [
            {"id": "mcq", "label": "MCQ", "desc": "Multiple choice"},
            {"id": "2_marker", "label": "2 Markers", "desc": "Short answers"},
            {"id": "5_marker", "label": "5 Markers", "desc": "Detailed answers"},
            {"id": "revision", "label": "Revision", "desc": "Quick flashcards"},
        ],
    }
    reduction_pct = 0
    if comp["raw_char_count"] > 0:
        reduction_pct = max(0, round((1 - comp["compressed_char_count"] / comp["raw_char_count"]) * 100))
    bot_content = (
        f"Processed **{extracted['filename']}** using **{extracted['extraction_method'].upper()}** "
        f"(compressed {reduction_pct}% to save ~{comp['tokens_saved_est']} tokens). "
        "What format of questions would you like for your practice quiz?"
    )
    bot_msg_id = execute(
        "INSERT INTO messages (chat_id, role, content, message_type, metadata_json) "
        "VALUES (%s, 'assistant', %s, 'format_prompt', %s)",
        (chat_id, bot_content, json.dumps(format_prompt_meta)),
    )

    return jsonify({
        "chat_title": new_title,
        "active_topic": main_topic,
        "document": {
            "id": doc_id,
            **doc_meta,
        },
        "messages": [
            {
                "id": user_msg_id,
                "role": "user",
                "content": user_content,
                "message_type": "document",
                "metadata": doc_meta,
            },
            {
                "id": bot_msg_id,
                "role": "assistant",
                "content": bot_content,
                "message_type": "format_prompt",
                "metadata": format_prompt_meta,
            },
        ],
    }), 201
