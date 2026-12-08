import base64
import ipaddress
import socket
from dataclasses import dataclass
from io import BytesIO
from urllib.parse import urlparse

import httpx
from PIL import Image, UnidentifiedImageError

ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}
FORMAT_TO_MIME = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}


@dataclass
class LoadedImage:
    bytes_data: bytes
    mime_type: str
    width: int
    height: int
    source: str


def _is_safe_public_url(url: str) -> bool:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        return False
    host = parsed.hostname
    if not host:
        return False
    lowered = host.lower()
    if lowered in {"localhost", "127.0.0.1", "::1"} or lowered.endswith(".local"):
        return False

    try:
        ip_obj = ipaddress.ip_address(lowered)
        return not (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_reserved
            or ip_obj.is_multicast
        )
    except ValueError:
        # Hostname — resolve and reject private/internal IPs (SSRF guard)
        try:
            resolved = socket.getaddrinfo(host, None)
            for item in resolved:
                ip_str = item[4][0]
                ip_obj = ipaddress.ip_address(ip_str)
                if (
                    ip_obj.is_private
                    or ip_obj.is_loopback
                    or ip_obj.is_link_local
                    or ip_obj.is_reserved
                ):
                    return False
        except OSError:
            return False
        return True


def validate_image_bytes(raw_bytes: bytes, source: str, max_bytes: int) -> LoadedImage:
    if not raw_bytes:
        raise ValueError(f"Empty image data from {source}.")
    if len(raw_bytes) > max_bytes:
        raise ValueError(f"Image from {source} exceeds maximum allowed size ({max_bytes} bytes).")

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(BytesIO(raw_bytes)) as img2:
            fmt = (img2.format or "").upper()
            mime = FORMAT_TO_MIME.get(fmt)
            if not mime or mime not in ALLOWED_MIME_TYPES:
                raise ValueError(f"Unsupported image format '{fmt}'. Only JPEG, PNG, and WebP are supported.")
            return LoadedImage(
                bytes_data=raw_bytes,
                mime_type=mime,
                width=img2.width,
                height=img2.height,
                source=source,
            )
    except UnidentifiedImageError as exc:
        raise ValueError(f"Invalid or corrupted image content from {source}.") from exc


def decode_base64_image(data_str: str, max_bytes: int) -> LoadedImage:
    payload = data_str.strip()
    if payload.startswith("data:") and "," in payload:
        payload = payload.split(",", 1)[1]
    try:
        raw = base64.b64decode(payload, validate=True)
    except Exception as exc:
        raise ValueError("Invalid base64 image payload.") from exc
    return validate_image_bytes(raw, "base64-input", max_bytes)


async def fetch_image_url(url: str, timeout_seconds: float, max_bytes: int) -> LoadedImage:
    if not _is_safe_public_url(url):
        raise ValueError(f"Image URL '{url}' is blocked or not a safe public HTTP(S) URL.")

    async with httpx.AsyncClient(timeout=timeout_seconds, follow_redirects=False) as client:
        resp = await client.get(url)
        if resp.status_code >= 400:
            raise ValueError(f"Failed to fetch image URL (HTTP {resp.status_code}).")
        return validate_image_bytes(resp.content, url, max_bytes)


async def load_supported_images(
    image_urls: list[str],
    image_base64: str | None,
    timeout_seconds: float,
    max_bytes: int,
) -> list[LoadedImage]:
    loaded: list[LoadedImage] = []
    if image_base64:
        loaded.append(decode_base64_image(image_base64, max_bytes))

    for url in image_urls:
        if len(loaded) >= 5:
            break
        loaded.append(await fetch_image_url(url, timeout_seconds, max_bytes))

    return loaded
