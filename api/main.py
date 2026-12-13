import hashlib
import os
import re
import secrets
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

import httpx
from catalog import COURSES, UNITS
from db import (
    dialect_insert,
    engine,
    items,
    journey_progress,
    learners,
    migrate,
    progress,
)
from editor import router
from engine import Progress, Step, score, teach
from fastapi import Cookie, FastAPI, HTTPException, Request, Response
from phase15 import merge_course
from phase15 import router as phase_router
from phase15 import save as save_journey
from phase15 import states as journey_states
from pydantic import BaseModel, Field
from sqlalchemy import delete, select, update

COOKIE = "bhasha_guest"


@asynccontextmanager
async def lifespan(_app):
    migrate()
    yield


app = FastAPI(lifespan=lifespan)
app.include_router(router)
app.include_router(phase_router)


def fail(status, detail):
    raise HTTPException(status, detail)


def account(authorization):
    url, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_ANON_KEY")
    if not url or not key:
        fail(503, "auth_unavailable")
    if not authorization.startswith("Bearer "):
        fail(401, "sign_in")
    try:
        response = httpx.get(f"{url.rstrip('/')}/auth/v1/user", headers={
            "Authorization": authorization, "apikey": key,
        }, timeout=5)
    except httpx.RequestError:
        fail(503, "auth_unavailable")
    if not response.is_success:
        fail(401 if response.status_code in (401, 403) else 503, "sign_in")
    user = response.json()
    return "account:" + user["id"], user.get("app_metadata", {})


def guest_id(cookie):
    if not cookie or not re.fullmatch(r"[A-Za-z0-9_-]{43}", cookie):
        fail(401, "sign_in")
    return "guest:" + hashlib.sha256(cookie.encode()).hexdigest()


def identity(request):
    authorization = request.headers.get("authorization")
    if authorization:
        return account(authorization)[0]
    return guest_id(request.cookies.get(COOKIE))


def create_learner(connection, learner_id):
    statement = dialect_insert(connection, learners).values(id=learner_id, profile={}, days={})
    connection.execute(statement.on_conflict_do_nothing())


def lock_learner(connection, learner_id):
    row = connection.execute(select(learners).where(learners.c.id == learner_id)
                             .with_for_update()).mappings().first()
    if row is None:
        fail(401, "sign_in")
    return row


def today():
    return datetime.now(ZoneInfo("Asia/Kolkata")).date()


def stats(states, days):
    mastered = sum(state.mastered for state in states.values())
    date = today()
    streak = 0
    if date.isoformat() not in days:
        date -= timedelta(days=1)
    while date.isoformat() in days:
        streak += 1
        date -= timedelta(days=1)
    current = days.get(today().isoformat(), {})
    return {"xp": mastered * 10, "coins": mastered * 2, "hearts": max(0, 5 - current.get("misses", 0)),
            "streak": streak, "minutes": int(current.get("seconds", 0) // 60),
            "achievement": "first_words" if mastered >= 10 else None}


def state_rows(connection, learner_id):
    rows = connection.execute(select(progress).where(progress.c.learner == learner_id)).mappings()
    return {row["item"]: Progress(Step(row["step"]), row["misses"], bool(row["mastered"])) for row in rows}


def save_state(connection, learner_id, item_id, state):
    values = {"step": int(state.next_step), "misses": state.misses, "mastered": int(state.mastered)}
    statement = dialect_insert(connection, progress).values(learner=learner_id, item=item_id, **values)
    connection.execute(statement.on_conflict_do_update(index_elements=["learner", "item"], set_=values))


def contents(connection):
    return {row.id: row.entry for row in connection.execute(select(items))}


def course_items(catalog, course, unit):
    return sorted((entry for entry in catalog.values() if entry["course"] == course and entry["unit"] == unit),
                  key=lambda entry: (entry["order"], entry["id"]))


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/courses")
def courses():
    return list(COURSES.values())


@app.post("/guest")
def start_guest(response: Response, cookie: str | None = Cookie(None, alias=COOKIE)):
    if cookie:
        with engine.connect() as connection:
            try:
                lock_learner(connection, guest_id(cookie))
                return {"ok": True}
            except HTTPException:
                pass
    token = secrets.token_urlsafe(32)
    with engine.begin() as connection:
        create_learner(connection, guest_id(token))
    response.set_cookie(COOKIE, token, httponly=True, samesite="lax", secure=os.getenv("SECURE_COOKIES") == "1",
                        max_age=60 * 60 * 24 * 365)
    return {"ok": True}


@app.post("/merge")
def merge(request: Request, response: Response):
    owner, _ = account(request.headers.get("authorization", ""))
    token = request.cookies.get(COOKIE)
    with engine.begin() as connection:
        create_learner(connection, owner)
        target = lock_learner(connection, owner)
        if not token:
            return {"ok": True}
        source = guest_id(token)
        guest = connection.execute(select(learners).where(learners.c.id == source).with_for_update()).mappings().first()
        if guest:
            owned = state_rows(connection, owner)
            for item_id, state in state_rows(connection, source).items():
                prior = owned.get(item_id, Progress())
                save_state(connection, owner, item_id, Progress(max(prior.next_step, state.next_step),
                           max(prior.misses, state.misses), prior.mastered or state.mastered))
            existing = journey_states(connection, owner)
            for course, state in journey_states(connection, source).items():
                save_journey(connection, owner, course, merge_course(existing.get(course), state))
            connection.execute(delete(journey_progress).where(journey_progress.c.learner == source))
            days = dict(target["days"])
            for day, values in guest["days"].items():
                prior = days.get(day, {})
                days[day] = prior | {key: max(value, prior.get(key, 0)) for key, value in values.items()}
            connection.execute(update(learners).where(learners.c.id == owner)
                               .values(profile=target["profile"] or guest["profile"], days=days))
            connection.execute(delete(progress).where(progress.c.learner == source))
            connection.execute(delete(learners).where(learners.c.id == source))
    response.delete_cookie(COOKIE)
    return {"ok": True}


class Profile(BaseModel):
    source: Literal["hi", "en"]
    course: str
    reason: Literal["work", "college", "travel", "family", "other"]
    mode: Literal["speak", "read", "complete"]
    goal: Literal[5, 10, 15, 20]
    gender: Literal["f", "m", "neutral"] = "neutral"


@app.put("/profile")
def profile(data: Profile, request: Request):
    learner_id = identity(request)
    if data.course not in COURSES:
        fail(404, "course_missing")
    with engine.begin() as connection:
        lock_learner(connection, learner_id)
        connection.execute(update(learners).where(learners.c.id == learner_id).values(profile=data.model_dump()))
    return {"ok": True}


@app.get("/me")
def me(request: Request):
    learner_id = identity(request)
    with engine.connect() as connection:
        row = lock_learner(connection, learner_id)
        states = state_rows(connection, learner_id)
        catalog = contents(connection)
    course = row["profile"].get("course")
    units = []
    for index, title in enumerate(UNITS, 1):
        entries = course_items(catalog, course, index)
        if entries:
            units.append({"id": index, "title": title, "total": len(entries),
                          "done": sum(states.get(entry["id"], Progress()).mastered for entry in entries)})
    return {"profile": row["profile"], "units": units, "stats": stats(states, row["days"])}


@app.delete("/me")
def erase(request: Request, response: Response):
    learner_id = identity(request)
    with engine.begin() as connection:
        lock_learner(connection, learner_id)
        connection.execute(delete(progress).where(progress.c.learner == learner_id))
        connection.execute(delete(journey_progress).where(journey_progress.c.learner == learner_id))
        connection.execute(delete(learners).where(learners.c.id == learner_id))
    response.delete_cookie(COOKIE)
    return {"ok": True}


def quiz_for(entry, entries, language):
    order = entry["order"] - 1
    kind = ("multiple", "listen", "match", "build", "fill", "translate")[order % 6]
    words = entry["roman"].rstrip("?.!").split()
    if kind == "listen" and not entry["audio"]:
        kind = "multiple"
    alternate = [other for other in entries if other["id"] != entry["id"]]
    if kind == "match":
        partner = next((other for other in alternate if other["meaning"][language] != entry["meaning"][language]), None)
        if partner:
            matched = (entry, partner)
            ordered = [other["meaning"][language] for other in matched]
            return {
                "kind": kind, "prompt": "", "pairs": [other["roman"] for other in matched],
                "options": sorted(ordered),
            }, " | ".join(ordered)
        kind = "multiple"
    if kind == "build" and len(words) > 1:
        return {"kind": kind, "prompt": entry["meaning"][language], "options": sorted(words)}, " ".join(words)
    if kind == "fill" and len(words) > 1:
        return {"kind": kind, "prompt": " ".join(words[:-1]) + " ___ · " + entry["meaning"][language],
                "options": []}, words[-1]
    if kind == "translate":
        choices = [entry["roman"], *(other["roman"] for other in alternate[:3])]
        return {"kind": kind, "prompt": entry["meaning"][language], "options": sorted(set(choices))}, entry["roman"]
    if kind in ("build", "fill"):
        kind = "multiple"
    choices = [entry["meaning"][language], *(other["meaning"][language] for other in alternate[:3])]
    return {"kind": kind, "prompt": "" if kind == "listen" else entry["roman"],
            "audio": entry["audio"] if kind == "listen" else None,
            "options": sorted(set(choices))}, entry["meaning"][language]


def next_activity(profile_data, entries, states):
    language = int(profile_data["source"] == "hi")
    for entry in entries:
        state = states.get(entry["id"], Progress())
        if state.next_step < Step.QUIZ:
            public = {key: value for key, value in entry.items() if key != "native" or profile_data["mode"] != "speak"}
            return {"item": public, "step": state.next_step.name}
    pending = [entry for entry in entries if not states[entry["id"]].mastered]
    if not pending:
        return {"complete": True}
    entry = min(pending, key=lambda candidate: (states[candidate["id"]].misses, candidate["order"]))
    quiz, _ = quiz_for(entry, entries, language)
    return {"step": "QUIZ", "id": entry["id"], "status": entry["status"], "quiz": quiz}


def lesson_context(connection, learner_id, unit):
    learner = lock_learner(connection, learner_id)
    profile_data = learner["profile"]
    if not profile_data:
        fail(409, "onboard_first")
    entries = course_items(contents(connection), profile_data["course"], unit)
    if not entries:
        fail(404, "course_missing")
    return learner, entries, state_rows(connection, learner_id)


def lesson_snapshot(profile_data, entries, states):
    steps = (states.get(entry["id"], Progress()) for entry in entries)
    completed = sum(state.next_step.value + int(state.mastered) for state in steps)
    return {**next_activity(profile_data, entries, states), "progress": completed, "totalSteps": len(entries) * 6}


@app.get("/lesson/{unit}")
def lesson(unit: int, request: Request):
    learner_id = identity(request)
    with engine.begin() as connection:
        learner, entries, states = lesson_context(connection, learner_id, unit)
        connection.execute(update(learners).where(learners.c.id == learner_id).values(active_at=int(datetime.now().timestamp())))
        return lesson_snapshot(learner["profile"], entries, states)


class Action(BaseModel):
    item: str
    step: str
    answer: str = Field(default="", max_length=500)


@app.post("/lesson/{unit}")
def act(unit: int, data: Action, request: Request):
    learner_id = identity(request)
    with engine.begin() as connection:
        # Acquire the SQLite write lock before reading progress, matching PostgreSQL row serialization.
        if connection.dialect.name == "sqlite":
            connection.exec_driver_sql("BEGIN IMMEDIATE")
        learner, entries, states = lesson_context(connection, learner_id, unit)
        profile_data = learner["profile"]
        activity = next_activity(profile_data, entries, states)
        expected = activity.get("id") or activity.get("item", {}).get("id")
        if data.item != expected or data.step != activity.get("step"):
            fail(409, "activity_changed")
        state = states.get(data.item, Progress())
        feedback = None
        if data.step == "QUIZ":
            entry = next(entry for entry in entries if entry["id"] == data.item)
            language = int(profile_data["source"] == "hi")
            _, answer = quiz_for(entry, entries, language)
            state = score(state, data.answer, (answer,))
            feedback = {"correct": state.mastered, "answer": answer, "usage": entry["usage"]}
        else:
            state = teach(state, Step[data.step])
        day = today().isoformat()
        days = dict(learner["days"])
        current = dict(days.get(day, {}))
        now = int(datetime.now().timestamp())
        elapsed = now - learner["active_at"] if learner["active_at"] else 0
        current["seconds"] = current.get("seconds", 0) + max(0, min(elapsed, 90))
        if feedback and not feedback["correct"]:
            current["misses"] = current.get("misses", 0) + 1
        days[day] = current
        connection.execute(update(learners).where(learners.c.id == learner_id).values(days=days, active_at=now))
        save_state(connection, learner_id, data.item, state)
        states[data.item] = state
        return {"next": lesson_snapshot(profile_data, entries, states), "feedback": feedback, "stats": stats(states, days)}


@app.get("/game")
def game(request: Request):
    learner_id = identity(request)
    with engine.connect() as connection:
        learner = lock_learner(connection, learner_id)
        states = state_rows(connection, learner_id)
        catalog = contents(connection)
    course = learner["profile"].get("course")
    with engine.connect() as connection:
        known = journey_states(connection, learner_id).get(course, {}).get("known", {})
    learned = set(known) | {key for key, state in states.items() if state.mastered}
    entries = [catalog[key] for key in learned if key in catalog and catalog[key]["course"] == course]
    return secrets.SystemRandom().sample(entries, min(6, len(entries)))


@app.get("/game/intro")
def game_intro(request: Request):
    learner_id = identity(request)
    with engine.connect() as connection:
        learner = lock_learner(connection, learner_id)
        course = learner["profile"].get("course")
        return course_items(contents(connection), course, 1)[:6]
