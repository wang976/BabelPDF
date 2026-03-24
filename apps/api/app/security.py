from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from datetime import datetime
from datetime import timedelta
from datetime import timezone

import jwt
from cryptography.fernet import Fernet

from app.config import settings


fernet = Fernet(settings.resolved_encryption_key.encode("utf-8"))


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
    return "scrypt$16384$8$1${}${}".format(
        base64.urlsafe_b64encode(salt).decode("utf-8"),
        base64.urlsafe_b64encode(derived).decode("utf-8"),
    )


def verify_password(password: str, password_hash: str) -> bool:
    try:
        algorithm, n_value, r_value, p_value, salt_b64, hash_b64 = password_hash.split("$")
        if algorithm != "scrypt":
            return False
        salt = base64.urlsafe_b64decode(salt_b64.encode("utf-8"))
        expected = base64.urlsafe_b64decode(hash_b64.encode("utf-8"))
        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=int(n_value),
            r=int(r_value),
            p=int(p_value),
        )
    except Exception:
        return False
    return hmac.compare_digest(actual, expected)


def create_access_token(user_id: str) -> str:
    expire_at = datetime.now(timezone.utc) + timedelta(seconds=settings.access_token_expire_seconds)
    payload = {"sub": user_id, "exp": expire_at}
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def decode_access_token(token: str) -> str:
    payload = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
    return str(payload["sub"])


def encrypt_api_key(raw: str) -> str:
    return fernet.encrypt(raw.encode("utf-8")).decode("utf-8")


def decrypt_api_key(encrypted: str) -> str:
    return fernet.decrypt(encrypted.encode("utf-8")).decode("utf-8")


def mask_secret(value: str) -> str:
    if len(value) <= 8:
        return "*" * len(value)
    return f"{value[:3]}{'*' * (len(value) - 7)}{value[-4:]}"
