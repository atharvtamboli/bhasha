import os

from sqlalchemy import (
    JSON,
    Column,
    Integer,
    MetaData,
    String,
    Table,
    create_engine,
    select,
    text,
)

metadata = MetaData()
versions = Table("schema_versions", metadata, Column("version", Integer, primary_key=True))
learners = Table("learners", metadata, Column("id", String(100), primary_key=True),
                 Column("profile", JSON, nullable=False), Column("days", JSON, nullable=False),
                 Column("active_at", Integer, nullable=True))
progress = Table("item_progress", metadata,
                 Column("learner", String(100), primary_key=True),
                 Column("item", String(100), primary_key=True), Column("step", Integer, nullable=False),
                 Column("misses", Integer, nullable=False), Column("mastered", Integer, nullable=False))
journey_progress = Table(
    "journey_progress", metadata,
    Column("learner", String(100), primary_key=True),
    Column("course", String(12), primary_key=True),
    Column("state", JSON, nullable=False),
)
items = Table("lexical_items", metadata, Column("id", String(100), primary_key=True),
              Column("entry", JSON, nullable=False))
retired = Table("retired_items", metadata, Column("id", String(100), primary_key=True))
engine = create_engine(os.getenv("DATABASE_URL", "sqlite:///./bhasha.db"))


def dialect_insert(connection, table):
    if connection.dialect.name == "postgresql":
        from sqlalchemy.dialects.postgresql import insert
    else:
        from sqlalchemy.dialects.sqlite import insert
    return insert(table)


def migrate():
    from catalog import CATALOG

    with engine.begin() as connection:
        if connection.dialect.name == "postgresql":
            connection.execute(text("SELECT pg_advisory_xact_lock(448213)"))
        metadata.create_all(connection)
        if not connection.scalar(select(versions.c.version).where(versions.c.version == 1)):
            connection.execute(versions.insert().values(version=1))
        upgrade = not connection.scalar(select(versions.c.version).where(versions.c.version == 2))
        if upgrade:
            for row in connection.execute(select(items)).mappings().all():
                prior = row["entry"]
                entry = CATALOG.get(row["id"])
                if not entry:
                    continue
                merged = {**prior, "example": entry["example"]}
                if prior.get("familiarSource") == "unicode_fallback":
                    merged.update(familiar=entry["familiar"], familiarSource=entry["familiarSource"])
                    if prior.get("status") == "ai_generated" and not prior.get("audio"):
                        merged = entry
                connection.execute(items.update().where(items.c.id == row["id"]).values(entry=merged))
            connection.execute(versions.insert().values(version=2))
        enrich = not connection.scalar(select(versions.c.version).where(versions.c.version == 3))
        for row in connection.execute(select(items)).mappings().all():
            entry = row["entry"]
            seed = CATALOG.get(row["id"])
            if not seed:
                continue
            changed = False
            if enrich and not entry.get("targetExample"):
                entry["targetExample"] = seed["targetExample"]
                changed = True
            if entry.get("audio") == seed["audio"] and entry.get("audioProvider") != seed.get("audioProvider"):
                entry["audioProvider"] = seed.get("audioProvider")
                changed = True
            if changed:
                connection.execute(items.update().where(items.c.id == row["id"]).values(entry=entry))
        if enrich:
            connection.execute(versions.insert().values(version=3))
        hidden = set(connection.scalars(select(retired.c.id)))
        for item_id, entry in CATALOG.items():
            if item_id in hidden:
                continue
            statement = dialect_insert(connection, items).values(id=item_id, entry=entry)
            connection.execute(statement.on_conflict_do_nothing())
