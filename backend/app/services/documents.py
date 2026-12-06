import io
import json
import os
import re
from fastapi import HTTPException, UploadFile, status
from pypdf import PdfReader

from app.config import get_settings

ALLOWED_EXTENSIONS = {".pdf", ".txt", ".md", ".markdown", ".json", ".csv"}


def sanitize_filename(name: str) -> str:
    base = os.path.basename(name or "document.txt")
    return re.sub(r"[^a-zA-Z0-9._ -]", "_", base)[:180]


async def extract_uploaded_document(file: UploadFile) -> dict:
    settings = get_settings()
    filename = sanitize_filename(file.filename or "upload.txt")
    ext = os.path.splitext(filename)[1].lower()

    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{ext}'. Allowed formats: {', '.join(sorted(ALLOWED_EXTENSIONS))}.",
        )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(raw_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.max_upload_size_mb} MB.",
        )

    extracted_text = ""
    suggested_title = os.path.splitext(filename)[0].replace("_", " ").replace("-", " ").strip()

    if ext == ".pdf":
        # Validate PDF magic header
        if not raw_bytes.startswith(b"%PDF"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File extension is .pdf but the file does not appear to be a valid PDF document.",
            )
        try:
            reader = PdfReader(io.BytesIO(raw_bytes))
            pages = []
            for page in reader.pages:
                text = page.extract_text() or ""
                if text.strip():
                    pages.append(text.strip())
            extracted_text = "\n\n".join(pages).strip()
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Could not extract text from PDF: {exc}",
            )
    elif ext == ".json":
        try:
            decoded = raw_bytes.decode("utf-8", errors="replace")
            data = json.loads(decoded)
            if isinstance(data, dict):
                suggested_title = str(data.get("title") or suggested_title)
                if "content" in data or "response" in data or "original_response" in data:
                    extracted_text = str(data.get("original_response") or data.get("response") or data.get("content"))
                else:
                    extracted_text = json.dumps(data, indent=2)
            elif isinstance(data, list):
                parts = []
                for idx, item in enumerate(data[:20], start=1):
                    if isinstance(item, dict):
                        role = item.get("role") or item.get("author") or f"Message {idx}"
                        msg = item.get("content") or item.get("text") or json.dumps(item)
                        parts.append(f"[{role}]\n{msg}")
                    else:
                        parts.append(str(item))
                extracted_text = "\n\n".join(parts)
            else:
                extracted_text = str(data)
        except json.JSONDecodeError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid JSON file: {exc}",
            )
    else:
        extracted_text = raw_bytes.decode("utf-8", errors="replace").strip()

    if len(extracted_text.strip()) < 5:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No readable text could be extracted from this file (scanned image PDFs without OCR are not supported).",
        )

    # Trim extreme whitespace while preserving formatting
    extracted_text = re.sub(r"\n{4,}", "\n\n\n", extracted_text).strip()
    return {
        "filename": filename,
        "suggested_title": suggested_title[:200] or "Imported Document",
        "extracted_text": extracted_text,
        "word_count": len(extracted_text.split()),
        "file_size_bytes": len(raw_bytes),
    }
