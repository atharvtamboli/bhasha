import csv
import hmac
import io
import os
import re
from datetime import UTC, datetime
from pathlib import Path
from subprocess import SubprocessError, run
from typing import Annotated, Literal
from uuid import uuid4

from catalog import COURSES, ROOT, UNITS, familiar
from db import dialect_insert, engine, items, progress, retired
from fastapi import APIRouter, File, Form, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import delete, select, update

router = APIRouter()


def reviewer(request):
    secret = os.getenv("EDITOR_KEY")
    offered = request.headers.get("x-editor-key", "")
    if not secret or not hmac.compare_digest(secret.encode(), offered.encode()):
        raise HTTPException(403, "reviewer_required")


class Edit(BaseModel):
    id: str = Field(pattern=r"^[a-z][a-z0-9-]{2,79}$")
    course: str
    unit: int = Field(ge=1, le=len(UNITS))
    order: int = Field(ge=1, le=1000)
    meaning: tuple[str, str]
    native: str = Field(min_length=1, max_length=300)
    roman: str = Field(min_length=1, max_length=300)
    familiar: str | None = Field(default=None, max_length=300)
    usage: tuple[str, str]
    status: Literal["draft", "ai_generated", "linguist_reviewed", "native_verified"] = "draft"
    speech_register: Literal["spoken", "formal"] = Field("spoken", alias="register")


def store(connection, value):
    if value.course not in COURSES or not all(field.strip() for field in (*value.meaning, *value.usage)):
        raise HTTPException(422, "invalid_item")
    prior = connection.scalar(select(items.c.entry).where(items.c.id == value.id).with_for_update()) or {}
    entry = value.model_dump(mode="json", by_alias=True)
    entry["region"] = COURSES[value.course]["locale"]
    entry["familiar"] = None if value.course == "ta" else value.familiar or familiar(value.native, value.course)
    entry["example"] = list(value.usage)
    if list(value.meaning) == prior.get("meaning"):
        entry["hindiVariants"] = prior.get("hindiVariants")
    entry["reviewNotes"] = prior.get("reviewNotes")
    entry["familiarSource"] = "editor" if value.familiar and value.course != "ta" else None
    changed = any(prior.get(key) != entry[key] for key in ("course", "native", "roman", "meaning", "familiar", "usage"))
    if prior and changed:
        connection.execute(delete(progress).where(progress.c.item == value.id))
    same_recording = all(prior.get(key) == entry[key] for key in ("native", "course"))
    entry["audio"] = prior.get("audio") if same_recording else None
    entry["audioKind"] = prior.get("audioKind") if same_recording else None
    if same_recording and prior.get("recordingConsentAt"):
        entry["recordingConsentAt"] = prior["recordingConsentAt"]
    if not same_recording:
        delete_media(prior.get("audio"))
    statement = dialect_insert(connection, items).values(id=value.id, entry=entry)
    connection.execute(statement.on_conflict_do_update(index_elements=["id"], set_={"entry": entry}))
    connection.execute(delete(retired).where(retired.c.id == value.id))
    return entry


@router.get("/admin/items")
def review_queue(request: Request):
    reviewer(request)
    with engine.connect() as connection:
        return list(connection.scalars(select(items.c.entry)))


@router.put("/admin/items")
def edit(value: Edit, request: Request):
    reviewer(request)
    with engine.begin() as connection:
        return store(connection, value)


@router.delete("/admin/items/{item_id}")
def delete_item(item_id: str, request: Request):
    reviewer(request)
    with engine.begin() as connection:
        entry = connection.scalar(select(items.c.entry).where(items.c.id == item_id).with_for_update())
        if entry:
            delete_media(entry.get("audio"))
        connection.execute(delete(progress).where(progress.c.item == item_id))
        connection.execute(delete(items).where(items.c.id == item_id))
        connection.execute(dialect_insert(connection, retired).values(id=item_id).on_conflict_do_nothing())
    return {"ok": True}


@router.post("/admin/import")
def bulk_import(request: Request, data: Annotated[UploadFile, File()]):
    reviewer(request)
    try:
        payload = data.file.read(500_001)
        if len(payload) > 500_000:
            raise ValueError("csv too large")
        rows = csv.DictReader(io.StringIO(payload.decode("utf-8-sig")))
        values = [Edit(id=row["id"], course=row["course"], unit=row["unit"], order=row["order"],
                       native=row["native"], roman=row["roman"], familiar=row.get("familiar", ""),
                       meaning=(row["en"], row["hi"]), usage=(row["usage_en"], row["usage_hi"]),
                       status=row.get("status") or "draft") for row in rows]
    except (ValueError, KeyError) as error:
        raise HTTPException(422, "invalid_csv") from error
    if not 1 <= len(values) <= 500:
        raise HTTPException(422, "invalid_csv")
    with engine.begin() as connection:
        for value in values:
            store(connection, value)
    return {"count": len(values)}


class SpeechAdapter:
    def synthesize(self, phrase, locale):
        return run(["espeak-ng", "--stdout", "-v", locale.split("-")[0], "--stdin"],
                   input=phrase.encode(), capture_output=True, timeout=15, check=True).stdout


def encode(payload):
    return run(["ffmpeg", "-nostdin", "-v", "error", "-i", "pipe:0", "-vn", "-t", "30",
                "-ac", "1", "-ar", "24000", "-b:a", "48k", "-f", "mp3", "pipe:1"],
               input=payload, capture_output=True, timeout=20, check=True).stdout


def storage(key, value=None):
    bucket = os.getenv("S3_BUCKET")
    if bucket:
        import boto3
        client = boto3.client("s3", endpoint_url=os.getenv("S3_ENDPOINT") or None)
        if value is None:
            with client.get_object(Bucket=bucket, Key=key)["Body"] as stream:
                return stream.read()
        client.put_object(Bucket=bucket, Key=key, Body=value, ContentType="audio/mpeg")
    else:
        root = Path(os.getenv("AUDIO_DIRECTORY", "./audio-data"))
        if value is None:
            return (root / key).read_bytes()
        root.mkdir(parents=True, exist_ok=True)
        (root / key).write_bytes(value)


def delete_media(url):
    if not url or url.startswith("/seed-audio/"):
        return
    key = url.removeprefix("/audio/")
    if not re.fullmatch(r"[a-f0-9]{32}\.mp3", key):
        raise HTTPException(422, "invalid_audio")
    bucket = os.getenv("S3_BUCKET")
    if bucket:
        import boto3
        client = boto3.client("s3", endpoint_url=os.getenv("S3_ENDPOINT") or None)
        client.delete_object(Bucket=bucket, Key=key)
    else:
        (Path(os.getenv("AUDIO_DIRECTORY", "./audio-data")) / key).unlink(missing_ok=True)


@router.delete("/admin/audio/{item_id}")
def revoke_audio(item_id: str, request: Request):
    reviewer(request)
    with engine.begin() as connection:
        entry = connection.scalar(select(items.c.entry).where(items.c.id == item_id).with_for_update())
        if not entry:
            raise HTTPException(404, "item_missing")
        delete_media(entry.get("audio"))
        entry = {**entry, "audio": None, "audioKind": None}
        entry.pop("recordingConsentAt", None)
        connection.execute(update(items).where(items.c.id == item_id).values(entry=entry))
    return entry


@router.post("/admin/audio/{item_id}")
def upload(item_id: str, request: Request, recording: Annotated[UploadFile | None, File()] = None, consent: Annotated[bool, Form()] = False):
    reviewer(request)
    with engine.begin() as connection:
        entry = connection.scalar(select(items.c.entry).where(items.c.id == item_id).with_for_update())
        if not entry:
            raise HTTPException(404, "item_missing")
        if recording and not consent:
            raise HTTPException(422, "consent_required")
        try:
            payload = recording.file.read(5_000_001) if recording else SpeechAdapter().synthesize(entry["native"], entry["region"])
            if not 0 < len(payload) <= 5_000_000:
                raise HTTPException(422, "audio_size")
            key = uuid4().hex + ".mp3"
            storage(key, encode(payload))
        except (OSError, SubprocessError) as error:
            raise HTTPException(503, "audio_unavailable") from error
        delete_media(entry.get("audio"))
        entry = {**entry, "audio": "/audio/" + key, "audioKind": "native_recording" if recording else "tts",
                 "status": "ai_generated" if entry["status"] == "native_verified" else entry["status"]}
        entry.pop("recordingConsentAt", None)
        if recording:
            entry["recordingConsentAt"] = datetime.now(UTC).isoformat()
        connection.execute(update(items).where(items.c.id == item_id).values(entry=entry))
    return entry


@router.get("/audio/{key}")
def audio(key: str):
    if not re.fullmatch(r"[a-f0-9]{32}\.mp3", key):
        raise HTTPException(404)
    with engine.connect() as connection:
        if not any(item.get("audio") == "/audio/" + key for item in connection.scalars(select(items.c.entry))):
            raise HTTPException(404)
    try:
        return Response(storage(key), media_type="audio/mpeg", headers={"Cache-Control": "no-store"})
    except FileNotFoundError as error:
        raise HTTPException(404) from error


@router.get("/cognates/{course}")
def cognates(course: str):
    if course not in COURSES:
        raise HTTPException(404, "course_missing")
    column = {"ta": 2, "te": 3, "kn": 4}.get(course)
    if column is None:
        return []
    words = (ROOT / "cognates.tsv").read_text(encoding="utf-8").splitlines()
    return [{"roman": parts[0], "familiar": parts[1], "native": parts[column]}
            for parts in (row.split("|") for row in words)]


@router.get("/loanwords/{course}")
def loanwords(course: str):
    config = COURSES.get(course)
    if not config:
        raise HTTPException(404, "course_missing")
    index = config.get("loanwords")
    if not index:
        return []
    words = (ROOT / "loanwords.tsv").read_text(encoding="utf-8").splitlines()
    return [{"roman": parts[0], "native": parts[index]}
            for parts in (row.split("|") for row in words)]
