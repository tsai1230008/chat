from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

import os
print("DB FILE:", os.path.abspath("chat.db"))


DATABASE_URL = "sqlite:///./chat.db"

engine = create_engine(
    DATABASE_URL, connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(bind=engine)
Base = declarative_base()
