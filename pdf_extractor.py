import fitz  # PyMuPDF
from services.ocr_service import extract_text_from_image_bytes


def extract_text(pdf_path: str) -> str:
    """Backward-compatible helper returning combined PDF text."""
    text, _ = extract_text_with_ocr_fallback(pdf_path)
    return text


def extract_text_with_ocr_fallback(pdf_path: str, max_ocr_pages: int = 8) -> tuple[str, str]:
    """
    Extract text from a PDF using PyMuPDF.
    If the PDF appears to be scanned (very little embedded text), automatically
    render pages as PNGs and run Tesseract OCR fallback.

    Returns (extracted_text, extraction_method).
    """
    document = fitz.open(pdf_path)
    parts: list[str] = []
    ocr_used = False
    ocr_pages = 0
    total_pages = len(document)

    try:
        for page in document:
            page_text = (page.get_text("text") or "").strip()
            if len(page_text) >= 40:
                parts.append(page_text)
            elif ocr_pages < max_ocr_pages:
                # Render page at 200 DPI for OCR fallback
                pix = page.get_pixmap(dpi=200)
                ocr_text = extract_text_from_image_bytes(pix.tobytes("png"))
                if ocr_text:
                    parts.append(ocr_text)
                    ocr_used = True
                elif page_text:
                    parts.append(page_text)
                ocr_pages += 1
            elif page_text:
                parts.append(page_text)
    finally:
        document.close()

    combined = "\n\n".join(parts).strip()
    if ocr_used and total_pages > 0 and ocr_pages < total_pages:
        method = "pymupdf+ocr"
    elif ocr_used:
        method = "tesseract"
    else:
        method = "pymupdf"
    return combined, method
