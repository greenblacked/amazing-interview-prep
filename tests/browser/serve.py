"""Static file server for the browser tests.

Serves a directory over HTTP on 127.0.0.1 only and applies the rules of a
Cloudflare-style ``_headers`` file, so the tests see the same response headers
(notably the Content-Security-Policy) as the deployed site.
"""

from __future__ import annotations

import logging
import re
import threading
from collections.abc import Iterator
from contextlib import contextmanager
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

logger = logging.getLogger(__name__)

HeaderRule = tuple[re.Pattern[str], list[tuple[str, str]]]

CONTENT_TYPES: dict[str, str] = {
    ".html": "text/html; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
}
DEFAULT_CONTENT_TYPE = "application/octet-stream"


def _compile_pattern(pattern: str) -> re.Pattern[str]:
    """Turn a _headers URL pattern into an anchored regular expression."""
    return re.compile("^" + ".*".join(re.escape(part) for part in pattern.split("*")) + "$")


def parse_headers(path: Path) -> list[tuple[re.Pattern[str], list[tuple[str, str]]]]:
    """Parse a Cloudflare ``_headers`` file into (pattern, headers) rules."""
    rules: list[HeaderRule] = []
    current: list[tuple[str, str]] | None = None
    for raw in path.read_text(encoding="utf-8").splitlines():
        if not raw.strip() or raw.lstrip().startswith("#"):
            continue
        if not raw[0].isspace():
            current = []
            rules.append((_compile_pattern(raw.strip()), current))
            continue
        if current is None:
            raise ValueError(f"{path}: header line before any URL pattern: {raw!r}")
        name, separator, value = raw.strip().partition(":")
        if not separator or not name.strip():
            raise ValueError(f"{path}: malformed header line: {raw!r}")
        current.append((name.strip(), value.strip()))
    return rules


class StaticHandler(SimpleHTTPRequestHandler):
    """Serve GET and HEAD for files under one root directory, nothing else."""

    def __init__(self, *args: object, root: Path, rules: list[HeaderRule], **kwargs: object) -> None:
        self.root = root.resolve()
        self.rules = rules
        super().__init__(*args, directory=str(self.root), **kwargs)  # type: ignore[arg-type]

    def _resolve(self) -> Path | None:
        url_path = unquote(urlsplit(self.path).path)
        if url_path.endswith("/"):
            url_path += "index.html"
        try:
            candidate = (self.root / url_path.lstrip("/")).resolve()
            if not candidate.is_relative_to(self.root) or not candidate.is_file():
                return None
        except (OSError, ValueError):
            return None
        return candidate

    def _respond(self, send_body: bool) -> None:
        target = self._resolve()
        if target is None:
            self.send_error(HTTPStatus.NOT_FOUND, "Not found")
            return
        try:
            body = target.read_bytes()
        except OSError:
            self.send_error(HTTPStatus.NOT_FOUND, "Not found")
            return
        url_path = urlsplit(self.path).path
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", CONTENT_TYPES.get(target.suffix.lower(), DEFAULT_CONTENT_TYPE))
        self.send_header("Content-Length", str(len(body)))
        for pattern, headers in self.rules:
            if pattern.match(url_path):
                for name, value in headers:
                    self.send_header(name, value)
        self.end_headers()
        if send_body:
            self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        self._respond(send_body=True)

    def do_HEAD(self) -> None:  # noqa: N802
        self._respond(send_body=False)

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        logger.debug("%s - " + format, self.address_string(), *args)


@contextmanager
def serve(root: Path) -> Iterator[str]:
    """Serve ``root`` on a free 127.0.0.1 port and yield the base URL."""
    root = root.resolve()
    headers_file = root / "_headers"
    rules = parse_headers(headers_file) if headers_file.is_file() else []
    handler = partial(StaticHandler, root=root, rules=rules)
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, name="static-server", daemon=True)
    thread.start()
    host, port = server.server_address[:2]
    logger.debug("serving %s at http://%s:%s", root, host, port)
    try:
        yield f"http://{host}:{port}"
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    site_root = Path(__file__).resolve().parents[2] / "public"
    with serve(site_root) as base_url:
        logger.info("Serving %s at %s (Ctrl+C to stop)", site_root, base_url)
        try:
            threading.Event().wait()
        except KeyboardInterrupt:
            logger.info("Stopped")
