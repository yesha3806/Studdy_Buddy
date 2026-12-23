import re
import hashlib
from collections import Counter

STOPWORDS = {
    "the", "and", "for", "that", "this", "with", "from", "your", "have", "are",
    "was", "were", "will", "would", "could", "should", "about", "into", "their",
    "there", "these", "those", "which", "while", "where", "when", "what", "who",
    "whom", "whose", "been", "being", "also", "more", "most", "some", "such",
    "than", "then", "them", "they", "each", "other", "over", "under", "only",
    "very", "just", "like", "make", "made", "many", "much", "can", "may", "might",
    "must", "not", "but", "all", "any", "both", "few", "own", "same", "too",
    "how", "why", "its", "our", "out", "per", "via", "use", "used", "using",
    "one", "two", "three", "four", "five", "page", "figure", "table", "chapter",
    "section", "example", "following", "between", "through", "because", "however",
    "therefore", "called", "known", "given", "show", "shown", "note", "notes",
}


def estimate_tokens(text: str) -> int:
    """Rough token estimate (~4 characters per token for English prose)."""
    if not text:
        return 0
    return max(1, (len(text) + 3) // 4)


def clean_text(raw_text: str) -> str:
    """Strip noisy PDF artifacts, repeated headers/footers, page numbers, extra whitespace."""
    if not raw_text:
        return ""
    text = raw_text.replace("\r\n", "\n").replace("\r", "\n")
    # Fix hyphenated line breaks
    text = re.sub(r"-\n([a-zA-Z])", r"\1", text)
    # Remove common standalone page numbers like "Page 3 of 12" or "- 4 -"
    lines = []
    seen_short_lines = Counter()
    raw_lines = [line.strip() for line in text.split("\n")]
    for line in raw_lines:
        if not line:
            continue
        if re.match(r"^(page\s+\d+(\s+of\s+\d+)?|\d+\s*/\s*\d+|[-–—]?\s*\d+\s*[-–—]?)$", line, re.I):
            continue
        # Detect repeating short header/footer lines
        if len(line) <= 60:
            seen_short_lines[line] += 1
            if seen_short_lines[line] > 3:
                continue
        lines.append(line)
    cleaned = "\n".join(lines)
    cleaned = re.sub(r"[ \t]+", " ", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def split_sentences(text: str) -> list[str]:
    if not text:
        return []
    # Split on sentence boundaries and bullet newlines
    chunks = re.split(r"(?<=[.!?])\s+|\n+", text)
    result = []
    for c in chunks:
        s = c.strip(" \t•-*–—")
        if len(s) >= 25:
            result.append(s)
    return result


def extract_key_topics(text: str, max_topics: int = 6) -> list[str]:
    """Lightweight extractive topic detector (zero LLM tokens used!)."""
    if not text:
        return []
    # Prioritize capitalized multi-word terms / headings
    heading_candidates = []
    for line in text.splitlines():
        s = line.strip(" :•-*#\t")
        if 3 <= len(s) <= 55 and len(s.split()) <= 6:
            if s[0].isupper() and not s.endswith(".") and re.search(r"[A-Za-z]{3,}", s):
                if not re.match(r"^(introduction|conclusion|summary|references|contents)$", s, re.I):
                    heading_candidates.append(s)

    word_freq = Counter()
    for word in re.findall(r"\b[A-Za-z][A-Za-z\-]{3,}\b", text):
        low = word.lower()
        if low not in STOPWORDS:
            word_freq[low] += 1

    topics = []
    seen = set()
    for h in heading_candidates:
        key = h.lower()
        if key not in seen:
            topics.append(h)
            seen.add(key)
        if len(topics) >= max_topics:
            return topics

    for word, _ in word_freq.most_common(max_topics * 3):
        title = word.replace("-", " ").title()
        if word not in seen and len(title) >= 4:
            topics.append(title)
            seen.add(word)
        if len(topics) >= max_topics:
            break

    return topics or ["Core Concepts"]


def compress_for_llm(raw_text: str, max_chars: int = 3200, focus_topic: str = "") -> dict:
    """
    Token-saving extractive compressor:
    - Cleans noise & removes repeated headers/footers
    - Ranks sentences by keyword density (+ focus topic boost)
    - Deduplicates near-identical sentences
    - Preserves original order within the max_chars budget
    """
    cleaned = clean_text(raw_text)
    raw_chars = len(raw_text or "")
    raw_tokens = estimate_tokens(raw_text or "")

    if not cleaned:
        return {
            "compressed_text": "",
            "raw_char_count": raw_chars,
            "compressed_char_count": 0,
            "raw_tokens_est": raw_tokens,
            "compressed_tokens_est": 0,
            "tokens_saved_est": raw_tokens,
            "topics": [],
        }

    topics = extract_key_topics(cleaned, max_topics=6)

    if len(cleaned) <= max_chars:
        comp_tokens = estimate_tokens(cleaned)
        return {
            "compressed_text": cleaned,
            "raw_char_count": raw_chars,
            "compressed_char_count": len(cleaned),
            "raw_tokens_est": raw_tokens,
            "compressed_tokens_est": comp_tokens,
            "tokens_saved_est": max(0, raw_tokens - comp_tokens),
            "topics": topics,
        }

    sentences = split_sentences(cleaned)
    if not sentences:
        truncated = cleaned[:max_chars].rsplit(" ", 1)[0]
        comp_tokens = estimate_tokens(truncated)
        return {
            "compressed_text": truncated,
            "raw_char_count": raw_chars,
            "compressed_char_count": len(truncated),
            "raw_tokens_est": raw_tokens,
            "compressed_tokens_est": comp_tokens,
            "tokens_saved_est": max(0, raw_tokens - comp_tokens),
            "topics": topics,
        }

    words = [
        w.lower() for w in re.findall(r"\b[A-Za-z][A-Za-z\-]{3,}\b", cleaned)
        if w.lower() not in STOPWORDS
    ]
    freq = Counter(words)
    max_freq = max(freq.values()) if freq else 1
    focus_words = {
        w.lower() for w in re.findall(r"\b[A-Za-z]{3,}\b", focus_topic or "")
        if w.lower() not in STOPWORDS
    }

    scored = []
    seen_fp = set()
    for idx, sent in enumerate(sentences):
        s_words = [w.lower() for w in re.findall(r"\b[A-Za-z][A-Za-z\-]{3,}\b", sent) if w.lower() not in STOPWORDS]
        if not s_words:
            continue
        fp = " ".join(s_words[:6])
        if fp in seen_fp:
            continue
        seen_fp.add(fp)
        score = sum(freq[w] / max_freq for w in set(s_words)) / (len(s_words) ** 0.35)
        if focus_words and any(fw in s_words for fw in focus_words):
            score *= 1.8
        # Slight boost for definitions / explanatory sentences
        if re.search(r"\b(is defined as|refers to|consists of|because|means|causes|results in|formula|theorem)\b", sent, re.I):
            score *= 1.25
        scored.append((score, idx, sent))

    scored.sort(key=lambda item: item[0], reverse=True)
    selected = []
    total_len = 0
    for _, idx, sent in scored:
        if total_len + len(sent) + 1 > max_chars:
            continue
        selected.append((idx, sent))
        total_len += len(sent) + 1
        if total_len >= max_chars * 0.96:
            break

    selected.sort(key=lambda item: item[0])
    compressed = "\n".join(s for _, s in selected).strip()
    if not compressed:
        compressed = cleaned[:max_chars].rsplit(" ", 1)[0]

    comp_tokens = estimate_tokens(compressed)
    return {
        "compressed_text": compressed,
        "raw_char_count": raw_chars,
        "compressed_char_count": len(compressed),
        "raw_tokens_est": raw_tokens,
        "compressed_tokens_est": comp_tokens,
        "tokens_saved_est": max(0, raw_tokens - comp_tokens),
        "topics": topics,
    }


def make_cache_key(*parts: str) -> str:
    joined = "|".join(str(p or "").strip().lower() for p in parts)
    return hashlib.sha256(joined.encode("utf-8")).hexdigest()


def hash_text(text: str) -> str:
    if not text or not text.strip():
        return "none"
    return hashlib.sha256(text.strip().encode("utf-8")).hexdigest()[:32]
