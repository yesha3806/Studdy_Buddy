import io
import shutil
from pathlib import Path
from config import Config

try:
    from PIL import Image, ImageOps, ImageFilter
    PIL_AVAILABLE = True
except ImportError:
    PIL_AVAILABLE = False

try:
    import pytesseract
    PYTESSERACT_AVAILABLE = True
except ImportError:
    PYTESSERACT_AVAILABLE = False


def configure_tesseract() -> tuple[bool, str]:
    """Configure pytesseract binary path if provided or found on PATH."""
    if not PYTESSERACT_AVAILABLE:
        return False, "pytesseract package is not installed"

    if Config.TESSERACT_CMD:
        if Path(Config.TESSERACT_CMD).exists():
            pytesseract.pytesseract.tesseract_cmd = Config.TESSERACT_CMD
            return True, Config.TESSERACT_CMD
        return False, f"TESSERACT_CMD not found: {Config.TESSERACT_CMD}"

    detected = shutil.which("tesseract")
    if detected:
        pytesseract.pytesseract.tesseract_cmd = detected
        return True, detected

    # Common Windows install paths fallback
    for candidate in (
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
    ):
        if Path(candidate).exists():
            pytesseract.pytesseract.tesseract_cmd = candidate
            return True, candidate

    return False, "Tesseract OCR executable not found on PATH"


def _preprocess_image(img):
    """Lightweight preprocessing for cleaner OCR on phone/scanned notes."""
    gray = ImageOps.grayscale(img)
    gray = ImageOps.autocontrast(gray)
    # Upscale very small images for better OCR accuracy
    w, h = gray.size
    if max(w, h) < 1200 and max(w, h) > 0:
        scale = 1200 / max(w, h)
        gray = gray.resize((int(w * scale), int(h * scale)))
    gray = gray.filter(ImageFilter.SHARPEN)
    return gray


def extract_text_from_image_path(image_path: str) -> tuple[str, str]:
    """
    Extract text from an image file using Tesseract OCR.
    Returns (text, method_note). Raises RuntimeError with clear instructions if unavailable.
    """
    if not PIL_AVAILABLE:
        raise RuntimeError("Pillow is not installed. Run: pip install Pillow")
    ok, info = configure_tesseract()
    if not ok:
        raise RuntimeError(
            f"Tesseract OCR is not ready ({info}). "
            "Install Tesseract OCR and set TESSERACT_CMD in backend/.env if needed."
        )

    with Image.open(image_path) as img:
        processed = _preprocess_image(img)
        text = pytesseract.image_to_string(processed, config="--oem 3 --psm 6")
    return text.strip(), "tesseract"


def extract_text_from_image_bytes(image_bytes: bytes) -> str:
    """Extract text from raw image bytes (used for scanned PDF OCR fallback)."""
    if not PIL_AVAILABLE:
        return ""
    ok, _ = configure_tesseract()
    if not ok:
        return ""
    with Image.open(io.BytesIO(image_bytes)) as img:
        processed = _preprocess_image(img)
        return pytesseract.image_to_string(processed, config="--oem 3 --psm 6").strip()
