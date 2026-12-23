"""In-memory stand-in for the ``synthetic_chunks`` table, for offline tests of the importer.

It reproduces the semantics the importer relies on: one transaction per connection (commit on a clean
exit, rollback on any exception), read-only transactions, the conditional upsert that never rewrites an
unchanged row and drops the embedding when the text changed, and the scoped delete.
It is NOT PostgreSQL: the integration tests (test_import_integration.py) check the real SQL.
"""

from __future__ import annotations

import copy

from scripts.l3 import import_synthetic_chunks as importer


class FakeReadOnlyError(RuntimeError):
    pass


class FakeDatabase:
    def __init__(self, fail_on_write: int | None = None):
        self.rows: dict[tuple[str, int], dict] = {}
        self.writes = 0  # committed or not: counts every row write attempted
        self.lock_calls = 0
        self.connections = 0
        self.last_read_only: bool | None = None
        self.fail_on_write = fail_on_write

    def connect(self) -> "FakeConnection":
        self.connections += 1
        return FakeConnection(self)

    def set_embedding(self, document_id: str, chunk_index: int, vector: list[float]) -> None:
        self.rows[(document_id, chunk_index)]["embedding"] = vector

    def snapshot(self):
        return copy.deepcopy(self.rows)


class FakeConnection:
    read_only = False

    def __init__(self, database: FakeDatabase):
        self.database = database
        self.staged: dict = {}

    def __enter__(self):
        self.staged = copy.deepcopy(self.database.rows)
        return self

    def __exit__(self, exc_type, exc, traceback):
        self.database.last_read_only = self.read_only
        if exc_type is None:
            self.database.rows = self.staged  # commit
        return False  # on error the staged copy is simply dropped: rollback

    def cursor(self):
        return FakeCursor(self)


class FakeCursor:
    def __init__(self, connection: FakeConnection):
        self.connection = connection
        self.database = connection.database
        self.rowcount = -1
        self._result: list[tuple] = []

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def fetchall(self):
        return self._result

    def _write(self):
        if self.connection.read_only:
            raise FakeReadOnlyError("cannot execute a write in a read-only transaction")
        self.database.writes += 1
        if self.database.fail_on_write is not None and self.database.writes >= self.database.fail_on_write:
            raise RuntimeError("simulated failure in the middle of the import")

    def execute(self, sql, params=None):
        rows = self.connection.staged

        if sql.startswith("SET LOCAL"):
            return
        if sql == "SELECT pg_advisory_xact_lock(%s)":
            self.database.lock_calls += 1
            return

        if sql == importer.SELECT_EXISTING:
            wanted = set(params[0])
            self._result = [
                (d, i, r["language"], r["content"], r["content_hash"], r["embedding"] is not None, r["is_synthetic"])
                for (d, i), r in sorted(rows.items())
                if d in wanted
            ]
            return

        if sql == importer.SELECT_DOCUMENTS:
            self._result = [(d,) for d in sorted({d for d, _ in rows})]
            return

        if sql == importer.UPSERT:
            document_id, index, language, content, content_hash = params
            current = rows.get((document_id, index))
            if current is None:
                self._write()
                rows[(document_id, index)] = {
                    "language": language,
                    "content": content,
                    "content_hash": content_hash,
                    "embedding": None,
                    "is_synthetic": True,
                }
            elif (current["language"], current["content"], current["content_hash"]) != (language, content, content_hash):
                self._write()
                text_changed = current["content"] != content or current["content_hash"] != content_hash
                current.update(language=language, content=content, content_hash=content_hash)
                if text_changed:
                    current["embedding"] = None
            return

        if sql == importer.DELETE_STALE:
            document_id, indexes = params
            doomed = [k for k, r in rows.items() if k[0] == document_id and k[1] in indexes and r["is_synthetic"]]
            if doomed:
                self._write()
            for key in doomed:
                del rows[key]
            self.rowcount = len(doomed)
            return

        raise AssertionError(f"unexpected SQL in the fake database: {sql[:60]!r}")
