#!/usr/bin/env python3
"""Tiny local static server for Emotion Protocol.

Python's `python3 -m http.server` has a small connection backlog (5), which
can drop the burst of parallel ES module requests on first load. This uses a
larger backlog with HTTP/1.1 keep-alive so the app loads reliably on localhost.

Usage: python3 serve.py [--port 4173] [--bind 127.0.0.1]
"""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def end_headers(self):
        # Always serve fresh files while developing locally.
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, format, *args):  # noqa: A002 - match base class signature
        pass  # keep the terminal quiet


class Server(ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True
    allow_reuse_address = True


def main():
    parser = argparse.ArgumentParser(description="Serve Emotion Protocol locally.")
    parser.add_argument("--port", type=int, default=4173)
    parser.add_argument("--bind", default="127.0.0.1")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent
    handler = partial(Handler, directory=str(root))
    with Server((args.bind, args.port), handler) as httpd:
        print(f"Emotion Protocol running at http://{args.bind}:{args.port}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    main()
