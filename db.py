from pathlib import Path
import pymysql
from pymysql.cursors import DictCursor
from config import Config

SCHEMA_PATH = Path(__file__).resolve().parent.parent / "database" / "schema.sql"


def get_connection(include_db: bool = True):
    params = {
        "host": Config.MYSQL_HOST,
        "port": Config.MYSQL_PORT,
        "user": Config.MYSQL_USER,
        "password": Config.MYSQL_PASSWORD,
        "charset": "utf8mb4",
        "cursorclass": DictCursor,
        "autocommit": False,
        "connect_timeout": 5,
    }
    if include_db:
        params["database"] = Config.MYSQL_DATABASE
    return pymysql.connect(**params)


def init_db() -> tuple[bool, str]:
    """Ensure the database and tables from database/schema.sql exist."""
    try:
        conn = get_connection(include_db=False)
        with conn.cursor() as cursor:
            cursor.execute(
                f"CREATE DATABASE IF NOT EXISTS `{Config.MYSQL_DATABASE}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
            cursor.execute(f"USE `{Config.MYSQL_DATABASE}`")
            if SCHEMA_PATH.exists():
                raw_sql = SCHEMA_PATH.read_text(encoding="utf-8")
                # Strip single-line comments and execute each statement
                lines = [
                    line for line in raw_sql.splitlines()
                    if not line.strip().startswith("--")
                ]
                cleaned = "\n".join(lines)
                for stmt in cleaned.split(";"):
                    s = stmt.strip()
                    if not s:
                        continue
                    upper = s.upper()
                    if upper.startswith("CREATE DATABASE") or upper.startswith("USE "):
                        continue
                    cursor.execute(s)
        conn.commit()
        conn.close()
        return True, f"Connected to MySQL database '{Config.MYSQL_DATABASE}'"
    except Exception as exc:
        return False, f"MySQL init warning: {exc}"


def query_one(sql: str, params=()):
    conn = get_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute(sql, params)
            return cursor.fetchone()
    finally:
        conn.close()


def query_all(sql: str, params=()):
    conn = get_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute(sql, params)
            return cursor.fetchall()
    finally:
        conn.close()


def execute(sql: str, params=()) -> int:
    conn = get_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute(sql, params)
            last_id = cursor.lastrowid
        conn.commit()
        return last_id
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def execute_many(statements: list[tuple[str, tuple]]):
    """Run multiple SQL statements in one transaction."""
    conn = get_connection()
    try:
        with conn.cursor() as cursor:
            for sql, params in statements:
                cursor.execute(sql, params)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
