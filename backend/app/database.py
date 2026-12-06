from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker

from app.config import get_settings

settings = get_settings()

raw_db_url = settings.database_url.strip()
if raw_db_url.startswith("postgres://"):
    raw_db_url = "postgresql+psycopg://" + raw_db_url[len("postgres://") :]
elif raw_db_url.startswith("postgresql://"):
    raw_db_url = "postgresql+psycopg://" + raw_db_url[len("postgresql://") :]

is_sqlite = raw_db_url.startswith("sqlite")

connect_args = {"check_same_thread": False} if is_sqlite else {}
engine = create_engine(
    raw_db_url,
    connect_args=connect_args,
    pool_pre_ping=True,
)

if is_sqlite:
    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
