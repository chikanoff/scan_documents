from __future__ import annotations

import hashlib
import hmac
import secrets

_N = 2**14
_R = 8
_P = 1


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.scrypt(
        password.encode(),
        salt=bytes.fromhex(salt),
        n=_N,
        r=_R,
        p=_P,
        dklen=32,
    )
    return f"scrypt${salt}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, salt, digest = stored.split("$")
        if scheme != "scrypt":
            return False
        check = hashlib.scrypt(
            password.encode(),
            salt=bytes.fromhex(salt),
            n=_N,
            r=_R,
            p=_P,
            dklen=32,
        )
        return hmac.compare_digest(check.hex(), digest)
    except Exception:  # noqa: BLE001
        return False
