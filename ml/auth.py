"""Authentication, password hashing (bcrypt), JWT sessions, and server-side RBAC."""

from __future__ import annotations

import hashlib
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, Optional

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request, status

from db.connections import PostgresBackend

VALID_ROLES = ("front_desk", "approver", "admin")
JWT_ALGORITHM = "HS256"
JWT_EXPIRY_HOURS = 12

DEFAULT_SEEDED_USERS = [
    ("u-seed-frontdesk", "frontdesk", "Front Desk Officer", "FrontDesk@2026", "front_desk"),
    ("u-seed-approver", "approver", "Credit Approver", "Approver@2026", "approver"),
    ("u-seed-admin", "admin", "Platform Administrator", "Admin@2026", "admin"),
]


def _get_jwt_secret() -> str:
    env_secret = os.getenv("JWT_SECRET", "").strip()
    if env_secret:
        return env_secret
    # Derive deterministic local key from configured DATABASE_URL / PGPASSWORD so tokens survive restarts on a given node.
    seed = os.getenv("DATABASE_URL") or f"{os.getenv('PGHOST', 'localhost')}:{os.getenv('PGPASSWORD', 'unitel')}"
    return hashlib.sha256(f"unitel-angola-jwt::{seed}".encode("utf-8")).hexdigest()


def hash_password(plain_password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user: Dict[str, Any]) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user["user_id"],
        "username": user["username"],
        "full_name": user["full_name"],
        "role": user["role"],
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=JWT_EXPIRY_HOURS)).timestamp()),
    }
    return jwt.encode(payload, _get_jwt_secret(), algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> Dict[str, Any]:
    try:
        return jwt.decode(token, _get_jwt_secret(), algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired. Please sign in again.") from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication token.") from exc


def ensure_users_table_and_seed(pg: Optional[PostgresBackend] = None) -> None:
    own = pg is None
    if pg is None:
        pg = PostgresBackend()
    try:
        pg.execute_ddl("""
            CREATE TABLE IF NOT EXISTS users (
              user_id text PRIMARY KEY,
              username text UNIQUE NOT NULL,
              full_name text NOT NULL,
              password_hash text NOT NULL,
              role text NOT NULL CHECK (role IN ('front_desk', 'approver', 'admin')),
              is_active boolean NOT NULL DEFAULT true,
              created_at timestamptz NOT NULL DEFAULT now(),
              updated_at timestamptz NOT NULL DEFAULT now(),
              last_login_at timestamptz
            );
        """)
        # Migrate legacy role names safely if needed and enforce the 3 canonical roles
        pg.execute_ddl("""
            ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
            DELETE FROM users WHERE role = 'customer' OR user_id IN ('u-seed-customer', 'u-seed-management');
            UPDATE users SET role = 'front_desk' WHERE role = 'frontdesk';
            UPDATE users SET role = 'approver' WHERE role = 'management';
            ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('front_desk', 'approver', 'admin'));
        """)
        existing = pg.query_df("SELECT username FROM users")
        existing_names = set(existing["username"].tolist()) if not existing.empty else set()
        now = datetime.now(timezone.utc).isoformat()
        for uid, uname, fname, pwd, role in DEFAULT_SEEDED_USERS:
            if uname not in existing_names:
                pg.upsert_rows(
                    "users",
                    ["user_id", "username", "full_name", "password_hash", "role", "is_active", "created_at", "updated_at"],
                    [(uid, uname, fname, hash_password(pwd), role, True, now, now)],
                    ["user_id"],
                )
    finally:
        if own:
            pg.close()


def sanitize_user_row(row: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "user_id": str(row["user_id"]),
        "username": str(row["username"]),
        "full_name": str(row["full_name"]),
        "role": str(row["role"]),
        "is_active": bool(row.get("is_active", True)),
        "created_at": row["created_at"].isoformat() if hasattr(row.get("created_at"), "isoformat") else row.get("created_at"),
        "updated_at": row["updated_at"].isoformat() if hasattr(row.get("updated_at"), "isoformat") else row.get("updated_at"),
        "last_login_at": row["last_login_at"].isoformat() if hasattr(row.get("last_login_at"), "isoformat") else row.get("last_login_at"),
    }


def fetch_user_by_username(pg: PostgresBackend, username: str) -> Optional[Dict[str, Any]]:
    with pg._pg_conn.cursor() as cur:
        cur.execute(
            "SELECT user_id, username, full_name, password_hash, role, is_active, created_at, updated_at, last_login_at FROM users WHERE LOWER(username) = LOWER(%s)",
            (username.strip(),),
        )
        row = cur.fetchone()
        if not row:
            return None
        cols = [d[0] for d in cur.description]
        return dict(zip(cols, row))


def fetch_user_by_id(pg: PostgresBackend, user_id: str) -> Optional[Dict[str, Any]]:
    with pg._pg_conn.cursor() as cur:
        cur.execute(
            "SELECT user_id, username, full_name, role, is_active, created_at, updated_at, last_login_at FROM users WHERE user_id = %s",
            (user_id,),
        )
        row = cur.fetchone()
        if not row:
            return None
        cols = [d[0] for d in cur.description]
        return dict(zip(cols, row))


def get_current_user(request: Request) -> Dict[str, Any]:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    token = auth_header[7:].strip()
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")

    claims = decode_access_token(token)
    user_id = str(claims.get("sub", ""))
    pg = PostgresBackend()
    try:
        user = fetch_user_by_id(pg, user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account no longer exists.")
        if not user.get("is_active", False):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is deactivated.")
        return sanitize_user_row(user)
    finally:
        pg.close()


def require_roles(*allowed_roles: str) -> Callable[[Dict[str, Any]], Dict[str, Any]]:
    def _dep(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
        if user["role"] not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user['role']}' does not have permission for this resource (requires: {', '.join(allowed_roles)}).",
            )
        return user

    return _dep


def new_user_id() -> str:
    return f"u-{uuid.uuid4().hex[:12]}"
