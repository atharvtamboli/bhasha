"""HTTP persistence for the guided journey."""
from secrets import randbits
from time import time

from catalog import CATALOG, JOURNEYS, seed_audio_directory
from db import dialect_insert, journey_progress
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from journey import act, curriculum, fresh, path, snapshot, start, validate_journeys
from pydantic import BaseModel, Field
from sqlalchemy import select

router = APIRouter()
validate_journeys(CATALOG, JOURNEYS)


class ResponseData(BaseModel):
    key: str
    answer: str = Field("", max_length=500)


def save(connection, learner, course, state):
    statement = dialect_insert(connection, journey_progress).values(learner=learner, course=course, state=state)
    connection.execute(statement.on_conflict_do_update(index_elements=["learner", "course"], set_={"state": state}))


def states(connection, learner):
    return dict(connection.execute(select(journey_progress.c.course, journey_progress.c.state)
                                   .where(journey_progress.c.learner == learner)).all())


def merge_course(previous, incoming):
    if not previous:
        return incoming
    done = {**incoming["done"], **previous["done"]}
    for key, stars in incoming["done"].items():
        done[key] = max(done[key], stars)
    known = {**incoming["known"], **previous["known"]}
    for key, item in incoming["known"].items():
        if known[key]["due"] < item["due"]:
            known[key] = item
    return {"done": done, "known": known, "attempt": previous["attempt"] or incoming["attempt"]}


def app_context(connection, request):
    from main import contents, identity, lock_learner

    owner = identity(request)
    learner = lock_learner(connection, owner)
    profile = learner["profile"]
    if not profile:
        raise HTTPException(409, "onboard_first")
    course = profile["course"]
    stored = states(connection, owner)
    state = stored.get(course, fresh())
    return owner, learner, curriculum(contents(connection), course), state, stored


def journey_status(connection, request):
    from main import state_rows, stats

    owner, learner, course, state, stored = app_context(connection, request)
    overall = stats(state_rows(connection, owner), learner["days"])
    overall["xp"] += 10 * sum(sum(progress["done"].values()) for progress in stored.values())
    result = path(course, state)
    attempt = state["attempt"]
    result["resume"] = ({"node": attempt["node"], "mode": attempt["mode"]}
                        if attempt and not attempt.get("summary") and result["current"]
                        and result["current"]["id"] == attempt["node"] else None)
    return {**result, "stats": overall}


@router.get("/journey")
def journey(request: Request):
    from main import engine

    with engine.connect() as connection:
        return journey_status(connection, request)


@router.api_route("/session/{node}/{mode}", methods=["GET", "POST"])
def session(node: str, mode: str, request: Request, data: ResponseData | None = None):
    from main import engine, learners, today
    from sqlalchemy import update

    if mode not in ("normal", "placement"):
        raise HTTPException(404, "course_missing")
    with engine.begin() as connection:
        if connection.dialect.name == "sqlite":
            connection.exec_driver_sql("BEGIN IMMEDIATE")
        owner, learner, course, state, _ = app_context(connection, request)
        profile = learner["profile"]
        now = int(time())
        try:
            if request.method == "GET":
                existing = state["attempt"]
                if (request.query_params.get("view") == "1" and existing and existing["node"] == node
                        and existing["mode"] == mode and existing.get("summary")):
                    return snapshot(existing, profile)
                # Seed changes by attempt; saving the complete plan gives exact resume across devices.
                seed = randbits(32)
                attempt = start(course, state, profile, node, mode, seed, now)
                attempt["activeAt"] = now
                save(connection, owner, profile["course"], state)
                return snapshot(attempt, profile)
            attempt = state["attempt"]
            if not data or not attempt or attempt["node"] != node or attempt["mode"] != mode:
                raise ValueError("activity_changed")
            feedback = act(state, attempt, profile, data.model_dump(), now)
        except ValueError as error:
            detail = str(error)
            raise HTTPException(409, detail if detail in ("lesson_locked", "activity_changed", "course_missing")
                                else "course_missing") from error
        days = dict(learner["days"])
        date = today().isoformat()
        day = days.get(date, {})
        day["seconds"] = day.get("seconds", 0) + max(0, min(90, now - attempt["activeAt"]))
        days[date] = day
        attempt["activeAt"] = now
        save(connection, owner, profile["course"], state)
        connection.execute(update(learners).where(learners.c.id == owner).values(days=days))
        return {"next": snapshot(attempt, profile), "feedback": feedback}


@router.get("/seed-audio/{name}")
def seed_audio(name: str):
    if not name.endswith(".mp3") or name[:-4] not in CATALOG:
        raise HTTPException(404, "missingAudio")
    file = seed_audio_directory() / name
    if not file.is_file():
        raise HTTPException(404, "missingAudio")
    return FileResponse(file, media_type="audio/mpeg")


@router.get("/audio-samples")
def audio_samples():
    file = seed_audio_directory() / "manifest.json"
    if not file.is_file():
        raise HTTPException(404, "missingAudio")
    return FileResponse(file, media_type="application/json")


@router.get("/seed-audio/compare/{name}")
def comparison_audio(name: str):
    if not name.endswith(".mp3") or name[:-4] not in CATALOG:
        raise HTTPException(404, "missingAudio")
    file = seed_audio_directory() / "compare" / name
    if not file.is_file():
        raise HTTPException(404, "missingAudio")
    return FileResponse(file, media_type="audio/mpeg")
