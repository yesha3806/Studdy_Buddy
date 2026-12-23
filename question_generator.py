import json
import re
from collections import defaultdict
from config import Config
from db import query_one, execute
from services.llm_service import call_llm_json
from services.text_optimizer import (
    STOPWORDS,
    compress_for_llm,
    estimate_tokens,
    extract_key_topics,
    make_cache_key,
    split_sentences,
)

FORMAT_META = {
    "mcq": {"label": "MCQ", "max_marks": 1.0, "desc": "Multiple choice questions"},
    "2_marker": {"label": "2 Markers", "max_marks": 2.0, "desc": "Short answer questions"},
    "5_marker": {"label": "5 Markers", "max_marks": 5.0, "desc": "Detailed answer questions"},
    "revision": {"label": "Revision", "max_marks": 1.0, "desc": "Rapid-fire flashcards"},
}


def normalize_format(fmt: str) -> str:
    raw = (fmt or "").strip().lower().replace("-", "_").replace(" ", "_")
    aliases = {
        "mcq": "mcq",
        "mcqs": "mcq",
        "multiple_choice": "mcq",
        "2_marker": "2_marker",
        "2_markers": "2_marker",
        "2marker": "2_marker",
        "2": "2_marker",
        "short": "2_marker",
        "5_marker": "5_marker",
        "5_markers": "5_marker",
        "5marker": "5_marker",
        "5": "5_marker",
        "long": "5_marker",
        "revision": "revision",
        "flashcard": "revision",
        "flashcards": "revision",
    }
    return aliases.get(raw, "mcq")


def _get_cache(cache_key: str):
    try:
        row = query_one("SELECT response_json, tokens_saved FROM token_cache WHERE cache_key = %s", (cache_key,))
        if row:
            return json.loads(row["response_json"]), int(row["tokens_saved"] or 0)
    except Exception:
        pass
    return None, 0


def _save_cache(cache_key: str, cache_type: str, data, tokens_saved: int):
    try:
        execute(
            "INSERT INTO token_cache (cache_key, cache_type, response_json, tokens_saved) "
            "VALUES (%s, %s, %s, %s) "
            "ON DUPLICATE KEY UPDATE response_json = VALUES(response_json), tokens_saved = VALUES(tokens_saved)",
            (cache_key, cache_type, json.dumps(data, ensure_ascii=False), max(0, int(tokens_saved))),
        )
    except Exception:
        pass


def _extract_keywords(text: str, limit: int = 5) -> list[str]:
    words = []
    seen = set()
    for w in re.findall(r"\b[A-Za-z][A-Za-z\-]{3,}\b", text or ""):
        low = w.lower()
        if low not in STOPWORDS and low not in seen:
            seen.add(low)
            words.append(low)
        if len(words) >= limit:
            break
    return words


def _local_generate_questions(topic: str, context: str, q_format: str, count: int) -> list[dict]:
    """
    Zero-token intelligent fallback question generator derived directly from
    uploaded text (PDF/image OCR) or the provided topic string.
    """
    clean_topic = (topic or "Core Concepts").strip()
    sentences = split_sentences(context)
    detected_topics = extract_key_topics(context or clean_topic, max_topics=count)
    if not detected_topics:
        detected_topics = [clean_topic]

    questions = []
    max_marks = FORMAT_META[q_format]["max_marks"]

    # Build a pool of key terms for MCQ distractors
    all_terms = []
    seen_terms = set()
    for s in sentences:
        for w in _extract_keywords(s, limit=4):
            title = w.title()
            if title.lower() not in seen_terms:
                seen_terms.add(title.lower())
                all_terms.append(title)
    fallback_terms = ["Abstraction", "Iteration", "Modularity", "Encapsulation", "Equilibrium", "Optimization", "Synthesis", "Analysis"]
    for ft in fallback_terms:
        if ft.lower() not in seen_terms:
            all_terms.append(ft)

    for i in range(count):
        sub_topic = detected_topics[i % len(detected_topics)]
        if i < len(sentences):
            fact = sentences[i]
        else:
            templates = [
                f"{clean_topic} relies on understanding {sub_topic} and how it connects to practical problem solving.",
                f"Mastering {sub_topic} helps explain the core principles and trade-offs inside {clean_topic}.",
                f"In {clean_topic}, applying {sub_topic} step by step improves accuracy and clarity in exams.",
            ]
            fact = templates[i % len(templates)]

        kws = _extract_keywords(fact, limit=5) or [sub_topic.lower()]
        primary_kw = kws[0].title()

        if q_format == "mcq":
            # Mask keyword in sentence when available for meaningful MCQs
            if i < len(sentences) and re.search(rf"\b{re.escape(kws[0])}\b", fact, re.I):
                blanked = re.sub(rf"\b{re.escape(kws[0])}\b", "______", fact, count=1, flags=re.I)
                q_text = f"Which term best completes the statement about {sub_topic}? \"{blanked}\""
                correct = primary_kw
            else:
                q_text = f"Which concept is most directly emphasized in this study point on {sub_topic}?"
                correct = primary_kw

            distractors = [t for t in all_terms if t.lower() != correct.lower()][:3]
            while len(distractors) < 3:
                distractors.append(f"Concept {len(distractors) + 1}")
            # Rotate correct position deterministically across A-D
            options = distractors.copy()
            pos = (i * 3 + 1) % 4
            options.insert(pos, correct)
            letters = ["A", "B", "C", "D"]
            labeled = [f"{letters[j]}. {opt}" for j, opt in enumerate(options)]
            answer_letter = letters[pos]

            questions.append({
                "topic": sub_topic,
                "question_text": q_text,
                "options": labeled,
                "correct_answer": answer_letter,
                "key_points": kws[:4],
                "explanation": f"Correct answer: {answer_letter} ({correct}). Source note: {fact}",
                "max_marks": max_marks,
            })

        elif q_format == "2_marker":
            questions.append({
                "topic": sub_topic,
                "question_text": f"Briefly define or explain '{sub_topic}' in the context of {clean_topic}. (2 marks)",
                "options": [],
                "correct_answer": fact,
                "key_points": kws[:3],
                "explanation": f"For full 2 marks, mention: {', '.join(kws[:3])}. Reference: {fact}",
                "max_marks": max_marks,
            })

        elif q_format == "5_marker":
            questions.append({
                "topic": sub_topic,
                "question_text": (
                    f"Explain '{sub_topic}' in detail with its significance and an example from "
                    f"{clean_topic}. (5 marks)"
                ),
                "options": [],
                "correct_answer": (
                    f"Core idea: {fact}\n"
                    f"Include: (1) Definition of {sub_topic}, (2) Key mechanism/steps involving "
                    f"{', '.join(kws[:3])}, (3) One clear example or application, and (4) Brief conclusion."
                ),
                "key_points": (kws + [sub_topic.lower(), "example"])[:5],
                "explanation": f"Structure a 5-mark answer with definition, 2-3 key points ({', '.join(kws[:3])}), and a concrete example.",
                "max_marks": max_marks,
            })

        else:  # revision flashcards
            questions.append({
                "topic": sub_topic,
                "question_text": f"Quick Revision: What is the key takeaway about {sub_topic}?",
                "options": [],
                "correct_answer": fact,
                "key_points": kws[:3],
                "explanation": f"Remember keywords: {', '.join(k.title() for k in kws[:3])}.",
                "max_marks": max_marks,
            })

    return questions


def _normalize_llm_questions(raw_data, q_format: str, count: int, fallback_topic: str) -> list[dict]:
    items = raw_data.get("questions", []) if isinstance(raw_data, dict) else raw_data
    if not isinstance(items, list) or not items:
        raise ValueError("LLM returned empty questions list")

    max_marks = FORMAT_META[q_format]["max_marks"]
    normalized = []
    letters = ["A", "B", "C", "D"]

    for idx, item in enumerate(items[:count]):
        if not isinstance(item, dict):
            continue
        q_text = str(item.get("q") or item.get("question_text") or item.get("question") or "").strip()
        if not q_text:
            continue
        topic = str(item.get("topic") or fallback_topic or "General").strip()[:150]
        raw_opts = item.get("opts") or item.get("options") or []
        opts = []
        if q_format == "mcq" and isinstance(raw_opts, list):
            for j, opt in enumerate(raw_opts[:4]):
                s = str(opt).strip()
                if not re.match(r"^[A-Da-d][\.\)]\s*", s) and j < 4:
                    s = f"{letters[j]}. {s}"
                opts.append(s)

        ans = str(item.get("ans") or item.get("correct_answer") or item.get("answer") or "").strip()
        if q_format == "mcq":
            m = re.match(r"^([A-Da-d])", ans)
            ans = m.group(1).upper() if m else "A"

        kps = item.get("kp") or item.get("key_points") or []
        if isinstance(kps, str):
            kps = [k.strip() for k in kps.split(",") if k.strip()]
        kps = [str(k).strip() for k in kps][:5]

        exp = str(item.get("exp") or item.get("explanation") or "").strip()
        if not exp:
            exp = f"Answer: {ans}"

        normalized.append({
            "topic": topic,
            "question_text": q_text,
            "options": opts,
            "correct_answer": ans,
            "key_points": kps,
            "explanation": exp,
            "max_marks": max_marks,
        })

    if not normalized:
        raise ValueError("No valid questions parsed from LLM output")
    return normalized


def generate_quiz_questions(
    topic: str,
    raw_text: str,
    q_format: str,
    count: int = 5,
    token_saver: bool = True,
    salt: str = "",
) -> dict:
    """
    Generate 5 or 6 quiz questions in the requested format with minimal token usage.
    Uses MySQL cache + extractive text compression before calling the LLM API.
    Falls back to a smart local generator if no API key is configured or API fails.
    """
    q_format = normalize_format(q_format)
    count = 6 if int(count) >= 6 else 5
    max_chars = Config.MAX_CONTEXT_CHARS if token_saver else int(Config.MAX_CONTEXT_CHARS * 1.8)

    compressed_info = compress_for_llm(raw_text, max_chars=max_chars, focus_topic=topic)
    context = compressed_info["compressed_text"]
    compression_saved = compressed_info["tokens_saved_est"]

    cache_key = make_cache_key("quiz", q_format, str(count), topic, context[:600], salt)
    if token_saver and not salt:
        cached, cached_saved = _get_cache(cache_key)
        if cached:
            return {
                "questions": cached,
                "tokens_used": 0,
                "tokens_saved": compression_saved + cached_saved + 450,
                "generation_mode": "cached",
                "topics": compressed_info["topics"],
            }

    if Config.active_llm_provider() != "local_fallback":
        # Ultra-compact schema keys save ~35% output tokens!
        fmt_rules = {
            "mcq": "4 opts prefixed A./B./C./D., ans is single letter A/B/C/D.",
            "2_marker": "Short answer (2-3 sentences). opts=[], ans=concise model answer, kp=3 key terms.",
            "5_marker": "Long answer. opts=[], ans=structured model answer, kp=4-5 key points.",
            "revision": "Flashcard Q&A. opts=[], ans=crisp key takeaway, kp=2-3 recall cues.",
        }[q_format]

        system_prompt = (
            "You are Study Buddy, an exam quiz generator. Return ONLY compact JSON: "
            '{"questions":[{"topic":"","q":"","opts":[],"ans":"","kp":[],"exp":""}]}. '
            "Keep text crisp and exam-focused. Spread questions across distinct sub-topics."
        )
        source_block = f"Notes:\n{context}\n" if context else ""
        user_prompt = (
            f"Topic: {topic or 'Uploaded Notes'}\n"
            f"Format: {q_format} ({fmt_rules})\n"
            f"Count: {count}\n"
            f"{source_block}"
            "Return exact JSON only."
        )
        try:
            res = call_llm_json(
                system_prompt,
                user_prompt,
                max_output_tokens=Config.MAX_QUIZ_TOKENS,
            )
            questions = _normalize_llm_questions(res["data"], q_format, count, topic)
            _save_cache(cache_key, "quiz", questions, res["tokens_used"])
            return {
                "questions": questions,
                "tokens_used": res["tokens_used"],
                "tokens_saved": compression_saved,
                "generation_mode": f"llm:{res['provider']}",
                "topics": compressed_info["topics"],
            }
        except Exception as exc:
            # Graceful fallback if API key is invalid/rate-limited
            print(f"[StudyBuddy] LLM fallback triggered for quiz generation: {exc}")

    questions = _local_generate_questions(topic, context or raw_text, q_format, count)
    return {
        "questions": questions,
        "tokens_used": 0,
        "tokens_saved": compression_saved + estimate_tokens(context or topic) + 400,
        "generation_mode": "local_fallback",
        "topics": compressed_info["topics"],
    }


def _local_grade_subjective(question: dict, user_answer: str) -> tuple[bool, float, str]:
    ans = (user_answer or "").strip()
    max_marks = float(question["max_marks"])
    if not ans:
        return False, 0.0, "No answer submitted. Review the model answer and key points below."

    kps = question.get("key_points") or []
    if isinstance(kps, str):
        try:
            kps = json.loads(kps)
        except Exception:
            kps = []
    if not kps:
        kps = _extract_keywords(question["correct_answer"], limit=4)

    low_ans = ans.lower()
    matched = [kp for kp in kps if str(kp).lower() in low_ans]
    ratio = len(matched) / max(1, len(kps))

    # Give a small boost for thoughtful length on 2/5 markers
    word_count = len(ans.split())
    min_words = 12 if max_marks <= 2 else 30
    length_bonus = 0.2 if word_count >= min_words else (0.1 if word_count >= min_words // 2 else 0.0)
    score_ratio = min(1.0, ratio * 0.8 + length_bonus)

    marks = round((score_ratio * max_marks) * 2) / 2  # nearest 0.5
    is_correct = marks >= max_marks * 0.6
    missed = [kp for kp in kps if kp not in matched]

    if is_correct:
        fb = f"Good coverage ({len(matched)}/{len(kps)} key points)."
        if missed:
            fb += f" To make it stronger, also include: {', '.join(missed[:2])}."
    else:
        fb = f"Needs more detail ({len(matched)}/{len(kps)} key points matched)."
        if missed:
            fb += f" Missing key concepts: {', '.join(missed[:3])}."
    return is_correct, marks, fb


def grade_quiz_submission(q_format: str, questions: list[dict], answers_map: dict, token_saver: bool = True) -> dict:
    """
    Grade all answers for a quiz in ONE compact batch (minimizing LLM tokens).
    Returns graded attempts + strong/weak topic review + improvement suggestions.
    """
    tokens_used = 0
    tokens_saved = 0
    graded = []

    if q_format == "mcq":
        for q in questions:
            raw_ans = str(answers_map.get(str(q["id"]), "")).strip()
            m = re.match(r"^([A-Da-d])", raw_ans)
            picked = m.group(1).upper() if m else raw_ans.upper()
            correct_letter = str(q["correct_answer"]).strip().upper()[:1]
            is_right = picked == correct_letter
            marks = float(q["max_marks"]) if is_right else 0.0
            fb = (
                "Correct! Great recall."
                if is_right
                else f"You selected {picked or 'blank'}. Correct option is {correct_letter}."
            )
            graded.append({
                "question_id": q["id"],
                "topic": q["topic"],
                "user_answer": raw_ans,
                "is_correct": is_right,
                "marks_awarded": marks,
                "max_marks": float(q["max_marks"]),
                "feedback": fb,
            })

    elif q_format == "revision":
        for q in questions:
            raw_ans = str(answers_map.get(str(q["id"]), "")).strip().lower()
            is_right = raw_ans in {"got_it", "right", "known", "correct", "true", "1", "yes"}
            marks = float(q["max_marks"]) if is_right else 0.0
            fb = "Marked as mastered during revision." if is_right else "Flagged for another revision pass."
            graded.append({
                "question_id": q["id"],
                "topic": q["topic"],
                "user_answer": "Got it" if is_right else "Need to revise",
                "is_correct": is_right,
                "marks_awarded": marks,
                "max_marks": float(q["max_marks"]),
                "feedback": fb,
            })

    else:
        # 2_marker or 5_marker -> single compact batch grading call if LLM configured
        llm_results = {}
        if Config.active_llm_provider() != "local_fallback":
            compact_items = []
            for q in questions:
                ua = str(answers_map.get(str(q["id"]), "")).strip()[:600]
                compact_items.append({
                    "id": q["id"],
                    "max": q["max_marks"],
                    "q": q["question_text"][:200],
                    "ref": q["correct_answer"][:260],
                    "ua": ua,
                })
            system_prompt = (
                "Strict fair exam grader. Return ONLY JSON: "
                '{"g":[{"id":1,"m":1.5,"ok":true,"fb":"short tip"}]}. '
                "ok=true if m >= 0.6*max. Keep fb under 22 words."
            )
            user_prompt = json.dumps(compact_items, ensure_ascii=False)
            try:
                res = call_llm_json(system_prompt, user_prompt, max_output_tokens=500)
                tokens_used = res["tokens_used"]
                for item in (res["data"].get("g") or []):
                    llm_results[int(item["id"])] = item
            except Exception as exc:
                print(f"[StudyBuddy] LLM batch grading fallback: {exc}")

        for q in questions:
            ua = str(answers_map.get(str(q["id"]), "")).strip()
            if q["id"] in llm_results:
                r = llm_results[q["id"]]
                max_m = float(q["max_marks"])
                marks = max(0.0, min(max_m, float(r.get("m", 0))))
                is_right = bool(r.get("ok", marks >= max_m * 0.6))
                fb = str(r.get("fb") or ("Good answer." if is_right else "Review key points."))
            else:
                is_right, marks, fb = _local_grade_subjective(q, ua)
                tokens_saved += 80
            graded.append({
                "question_id": q["id"],
                "topic": q["topic"],
                "user_answer": ua,
                "is_correct": is_right,
                "marks_awarded": marks,
                "max_marks": float(q["max_marks"]),
                "feedback": fb,
            })

    # Compute summary & topic breakdown
    correct_count = sum(1 for g in graded if g["is_correct"])
    wrong_count = len(graded) - correct_count
    total_marks = sum(g["max_marks"] for g in graded)
    awarded_marks = round(sum(g["marks_awarded"] for g in graded), 2)
    accuracy = round((correct_count / max(1, len(graded))) * 100, 1)

    topic_stats = defaultdict(lambda: {"correct": 0, "wrong": 0, "total": 0, "marks": 0.0, "max_marks": 0.0, "missed": []})
    for g in graded:
        t = g["topic"] or "General"
        topic_stats[t]["total"] += 1
        topic_stats[t]["marks"] += g["marks_awarded"]
        topic_stats[t]["max_marks"] += g["max_marks"]
        if g["is_correct"]:
            topic_stats[t]["correct"] += 1
        else:
            topic_stats[t]["wrong"] += 1
            topic_stats[t]["missed"].append(g["feedback"])

    strong_topics = []
    weak_topics = []
    improvements = []

    for topic_name, st in topic_stats.items():
        pct = round((st["correct"] / max(1, st["total"])) * 100, 1)
        mark_pct = round((st["marks"] / max(1, st["max_marks"])) * 100, 1)
        entry = {
            "topic": topic_name,
            "correct": st["correct"],
            "wrong": st["wrong"],
            "total": st["total"],
            "accuracy": pct,
            "mark_accuracy": mark_pct,
        }
        if pct >= 70:
            entry["status"] = "strong"
            entry["note"] = "Solid grasp! Keep this warm with quick periodic revision."
            strong_topics.append(entry)
        else:
            entry["status"] = "weak"
            entry["note"] = (
                st["missed"][0]
                if st["missed"]
                else f"Review the core definitions and examples of {topic_name}."
            )
            weak_topics.append(entry)
            improvements.append({
                "topic": topic_name,
                "priority": "high" if pct == 0 else "medium",
                "accuracy": pct,
                "suggestion": (
                    f"Revisit '{topic_name}': focus on key terms, write a 2-sentence summary in your own words, "
                    "and practice one short example."
                ),
                "action_label": f"Explain {topic_name} in detail",
            })

    strong_topics.sort(key=lambda x: x["accuracy"], reverse=True)
    weak_topics.sort(key=lambda x: x["accuracy"])
    improvements.sort(key=lambda x: x["accuracy"])

    # If user got 100%, still give a gentle "deepen understanding" suggestion on a topic
    if not improvements and strong_topics:
        top_t = strong_topics[0]["topic"]
        improvements.append({
            "topic": top_t,
            "priority": "optional",
            "accuracy": strong_topics[0]["accuracy"],
            "suggestion": f"Great job! You mastered '{top_t}'. Click to explore deeper exam tips or upload notes for advanced review.",
            "action_label": f"Deep-dive into {top_t}",
        })

    return {
        "graded": graded,
        "summary": {
            "total": len(graded),
            "correct": correct_count,
            "wrong": wrong_count,
            "total_marks": total_marks,
            "awarded_marks": awarded_marks,
            "accuracy": accuracy,
        },
        "review": {
            "strong_topics": strong_topics,
            "weak_topics": weak_topics,
            "improvements": improvements,
        },
        "tokens_used": tokens_used,
        "tokens_saved": tokens_saved,
    }


def _local_topic_explanation(topic: str, notes_text: str, notes_filename: str | None) -> dict:
    clean_notes = (notes_text or "").strip()
    sentences = split_sentences(clean_notes)
    kws = _extract_keywords(clean_notes or topic, limit=6)

    if sentences:
        key_points = [s[:220] for s in sentences[:5]]
        summary = (
            f"Based on {notes_filename or 'your uploaded notes'}, '{topic}' centers on "
            f"{sentences[0][:240]}"
        )
        notes_grounded = True
    else:
        key_points = [
            f"Start by writing a crisp one-line definition of {topic}.",
            f"Break {topic} into its core parts, rules, or steps and link each part to a simple example.",
            f"Compare {topic} with closely related concepts to avoid exam confusion.",
            f"Practice explaining {topic} aloud in 30 seconds without looking at your notes.",
        ]
        summary = (
            f"'{topic}' is an important concept to master step by step. Focus first on its clear definition, "
            "then how it works in practice, and finally the common mistakes examiners test."
        )
        notes_grounded = False

    return {
        "topic": topic,
        "overview": summary,
        "key_points": key_points,
        "common_mistakes": [
            f"Writing vague descriptions of {topic} without naming key terms" + (f" like {', '.join(kws[:3])}" if kws else "") + ".",
            "Skipping a concrete example or diagram reference in 2-mark / 5-mark answers.",
        ],
        "memory_tip": (
            f"Anchor '{topic}' around 3 recall cues: "
            f"{', '.join(k.title() for k in (kws[:3] or ['Definition', 'Mechanism', 'Example']))}."
        ),
        "practice_example": (
            f"Try answering in 2 sentences: \"What is {topic}, and why does it matter?\" "
            "Then compare your wording against the key points above."
        ),
        "notes_used": notes_grounded,
        "notes_filename": notes_filename,
        "from_notes_summary": (
            f"Highlighted {len(key_points)} key points extracted directly from {notes_filename or 'your notes'}."
            if notes_grounded
            else "Tip: Upload your class PDF, handwritten image, or paste notes above for an explanation tailored directly to your syllabus."
        ),
    }


def generate_topic_explanation(
    topic: str,
    notes_text: str = "",
    notes_filename: str | None = None,
    weak_context: str = "",
    token_saver: bool = True,
) -> dict:
    """
    Generate a clear, detailed topic explanation for the Improvement panel.
    Supports grounding in user-uploaded notes/PDF/image OCR with token compression & caching.
    """
    max_chars = Config.MAX_CONTEXT_CHARS if token_saver else int(Config.MAX_CONTEXT_CHARS * 1.6)
    compressed = compress_for_llm(notes_text, max_chars=max_chars, focus_topic=topic)
    notes_ctx = compressed["compressed_text"]
    compression_saved = compressed["tokens_saved_est"]

    cache_key = make_cache_key("explain", topic, notes_ctx[:800], weak_context[:160])
    if token_saver:
        cached, cached_saved = _get_cache(cache_key)
        if cached:
            return {
                "explanation": cached,
                "tokens_used": 0,
                "tokens_saved": compression_saved + cached_saved + 350,
                "generation_mode": "cached",
            }

    if Config.active_llm_provider() != "local_fallback":
        system_prompt = (
            "You are Study Buddy, a clear exam tutor. Return ONLY compact JSON:\n"
            '{"topic":"","overview":"","key_points":[""],"common_mistakes":[""],'
            '"memory_tip":"","practice_example":"","from_notes_summary":""}\n'
            "Explain simply and accurately. If student notes are provided, prioritize and clarify those notes directly."
        )
        notes_part = f"\nStudent Notes ({notes_filename or 'pasted'}):\n{notes_ctx}\n" if notes_ctx else ""
        weak_part = f"\nStudent struggled with: {weak_context[:240]}\n" if weak_context else ""
        user_prompt = f"Explain topic in detail: {topic}{weak_part}{notes_part}"

        try:
            res = call_llm_json(system_prompt, user_prompt, max_output_tokens=Config.MAX_EXPLAIN_TOKENS)
            data = res["data"] if isinstance(res["data"], dict) else {}
            explanation = {
                "topic": str(data.get("topic") or topic),
                "overview": str(data.get("overview") or ""),
                "key_points": [str(x) for x in (data.get("key_points") or [])][:6],
                "common_mistakes": [str(x) for x in (data.get("common_mistakes") or [])][:4],
                "memory_tip": str(data.get("memory_tip") or ""),
                "practice_example": str(data.get("practice_example") or ""),
                "notes_used": bool(notes_ctx),
                "notes_filename": notes_filename,
                "from_notes_summary": str(data.get("from_notes_summary") or ""),
            }
            _save_cache(cache_key, "explanation", explanation, res["tokens_used"])
            return {
                "explanation": explanation,
                "tokens_used": res["tokens_used"],
                "tokens_saved": compression_saved,
                "generation_mode": f"llm:{res['provider']}",
            }
        except Exception as exc:
            print(f"[StudyBuddy] LLM fallback triggered for topic explanation: {exc}")

    explanation = _local_topic_explanation(topic, notes_ctx or notes_text, notes_filename)
    return {
        "explanation": explanation,
        "tokens_used": 0,
        "tokens_saved": compression_saved + 350,
        "generation_mode": "local_fallback",
    }
