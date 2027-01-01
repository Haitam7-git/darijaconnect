"""Central configuration of the L3 prototype scripts.

Rules:
- no secret and no connection detail is hard-coded;
- precedence: process environment > repository-root ``.env`` > ``infra/.env`` (legacy, deprecated);
- values that depend on an open team decision (embedding model, LLM provider) keep the
  *prototype defaults* below, can be overridden by environment variables and are NOT project decisions
  (see docs/architecture/pending-decisions.md).
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# Prototype defaults only (L2 section 7.4: provider, model and dimension are still to be validated).
PROTOTYPE_EMBEDDING_MODEL = "embed-multilingual-v3.0"
PROTOTYPE_EMBEDDING_DIMENSION = 1024
PROTOTYPE_LLM_MODEL = "qwen/qwen3.8-27b"

_env_loaded = False


def load_env() -> None:
    """Load ``.env`` files once. Variables already present in the process environment always win."""
    global _env_loaded
    if _env_loaded:
        return
    from dotenv import dotenv_values

    # Read the legacy file first only as a fallback. A blank value in the root
    # .env (the documented template contains empty optional API keys) must not
    # prevent a non-empty legacy value from being used.
    root_values = dotenv_values(ROOT / ".env")
    legacy_values = dotenv_values(ROOT / "infra" / ".env")

    for name in sorted(set(root_values) | set(legacy_values)):
        # Non-empty process variables have the highest priority.
        if os.environ.get(name, "").strip():
            continue

        value = root_values.get(name)
        if value is None or not value.strip():
            value = legacy_values.get(name)

        if value is not None and value.strip():
            os.environ[name] = value

    _env_loaded = True


def get(name: str, default: str | None = None) -> str | None:
    load_env()
    value = os.environ.get(name, "").strip()
    return value if value else default


def require(name: str) -> str:
    value = get(name)
    if value is None:
        raise RuntimeError(f"Missing environment variable {name}. Copy .env.example to .env and set it.")
    return value


def _number(name: str, default: str, cast):
    raw = get(name, default)
    try:
        return cast(raw)
    except (TypeError, ValueError) as exc:
        raise RuntimeError(f"Invalid value for {name}: {raw!r}") from exc


@dataclass(frozen=True)
class DatabaseConfig:
    host: str
    port: int
    dbname: str
    user: str
    password: str
    connect_timeout: int


def database_config() -> DatabaseConfig:
    return DatabaseConfig(
        host=get("POSTGRES_HOST", "127.0.0.1"),
        port=_number("POSTGRES_PORT", "5432", int),
        dbname=require("POSTGRES_DB"),
        user=require("POSTGRES_USER"),
        password=require("POSTGRES_PASSWORD"),
        connect_timeout=_number("DB_CONNECT_TIMEOUT", "10", int),
    )


def connect():
    """Open a PostgreSQL connection using the shared configuration (the caller closes it)."""
    import psycopg

    cfg = database_config()
    return psycopg.connect(
        host=cfg.host,
        port=cfg.port,
        dbname=cfg.dbname,
        user=cfg.user,
        password=cfg.password,
        connect_timeout=cfg.connect_timeout,
    )


@dataclass(frozen=True)
class EmbeddingConfig:
    model: str
    dimension: int
    timeout: float


def embedding_config() -> EmbeddingConfig:
    return EmbeddingConfig(
        model=get("EMBEDDING_MODEL", PROTOTYPE_EMBEDDING_MODEL),
        dimension=_number("EMBEDDING_DIMENSION", str(PROTOTYPE_EMBEDDING_DIMENSION), int),
        timeout=_number("COHERE_TIMEOUT_SECONDS", "30", float),
    )


def cohere_client():
    """Create the Cohere client on demand, so that importing a script never requires a key."""
    import cohere

    return cohere.ClientV2(
        api_key=require("COHERE_API_KEY"),
        timeout=embedding_config().timeout,
        max_retries=_number("COHERE_MAX_RETRIES", "2", int),
    )


@dataclass(frozen=True)
class LlmConfig:
    api_key: str
    model: str
    max_tokens: int
    timeout: float


def llm_config() -> LlmConfig:
    return LlmConfig(
        api_key=require("GROQ_API_KEY"),
        model=get("GROQ_MODEL", PROTOTYPE_LLM_MODEL),
        max_tokens=_number("GROQ_MAX_TOKENS", "300", int),
        timeout=_number("GROQ_TIMEOUT_SECONDS", "90", float),
    )
