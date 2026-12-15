from services.pdf_extractor import extract_text

pdf_path = "sample.pdf"
text = extract_text(pdf_path)

print(text)