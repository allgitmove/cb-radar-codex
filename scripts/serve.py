"""Small read-only HTTP server for local use or behind an HTTPS reverse proxy."""
import argparse
import http.server
import json
from pathlib import Path
import re
import subprocess
import threading
import time
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
ASSETS = {"index.html": "text/html", "app.mjs": "text/javascript", "engine.mjs": "text/javascript",
          "style.css": "text/css", "mark.svg": "image/svg+xml"}
DATA = re.compile(r"(?:data|feed)/(latest|index|history/\d{4}-\d{2}-\d{2})\.json")
CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
LOCK = threading.Lock()
cached, until = None, 0


def refresh():
    global cached, until
    with LOCK:
        if cached is None or time.monotonic() >= until:
            output = subprocess.check_output(["node", str(ROOT/"scripts"/"collect.mjs")], timeout=11, cwd=ROOT)
            if not json.loads(output)["bonds"]:
                raise ValueError("Empty response")
            cached, until = output, time.monotonic() + 15
        return cached


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "Radar"
    sys_version = ""

    def reply(self, status, body, mimetype="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", mimetype + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        path = urlsplit(self.path).path.removeprefix("/") or "index.html"
        if path == ".netlify/functions/refresh":
            if self.headers.get("Sec-Fetch-Site") == "cross-site":
                return self.reply(403, b'{}')
            try:
                return self.reply(200, refresh())
            except (OSError, subprocess.SubprocessError, ValueError, KeyError):
                return self.reply(503, b'{"error":"Quotes unavailable"}')
        data = DATA.fullmatch(path)
        if data:
            path = "data/" + data.group(1) + ".json"
        if path in ASSETS or data:
            file = (PUBLIC / path).resolve()
            if file.is_relative_to(PUBLIC) and file.is_file():
                return self.reply(200, file.read_bytes(), ASSETS.get(path, "application/json"))
        self.reply(404, b'{}')

    do_HEAD = do_GET


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=18763)
    args = parser.parse_args()
    with http.server.ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as httpd:
        print(f"http://127.0.0.1:{args.port}/", flush=True)
        httpd.serve_forever()


