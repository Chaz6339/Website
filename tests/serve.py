"""Static file server for the E2E suite: `python3 tests/serve.py <port> <host>`.

Same as `python3 -m http.server`, but with a larger listen backlog. The stock
server's backlog of 5 overflows when parallel Playwright workers load a page
plus its subresources at once, so connections get reset (ERR_CONNECTION_RESET)
and tests fail at random. Serves the current directory; stdlib only.

It also sends the headers from vercel.json, so tests run under the same content
policy as the deployed site.
"""

import http.server
import json
import pathlib
import sys


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128


def site_headers():
    """Headers vercel.json applies to every path (its "/(.*)" rule)."""
    config = pathlib.Path("vercel.json")
    if not config.exists():
        return []
    return [
        (header["key"], header["value"])
        for rule in json.loads(config.read_text())["headers"]
        if rule["source"] == "/(.*)"
        for header in rule["headers"]
    ]


class Handler(http.server.SimpleHTTPRequestHandler):
    headers_to_send = site_headers()

    def end_headers(self):
        for key, value in self.headers_to_send:
            self.send_header(key, value)
        super().end_headers()


def main():
    port = int(sys.argv[1])
    host = sys.argv[2]
    with Server((host, port), Handler) as httpd:
        httpd.serve_forever()


if __name__ == "__main__":
    main()
