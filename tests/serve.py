"""Static file server for the E2E suite: `python3 tests/serve.py <port> <host>`.

Same as `python3 -m http.server`, but with a larger listen backlog. The stock
server's backlog of 5 overflows when parallel Playwright workers load a page
plus its subresources at once, so connections get reset (ERR_CONNECTION_RESET)
and tests fail at random. Serves the current directory; stdlib only.
"""

import http.server
import sys


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128


def main():
    port = int(sys.argv[1])
    host = sys.argv[2]
    with Server((host, port), http.server.SimpleHTTPRequestHandler) as httpd:
        httpd.serve_forever()


if __name__ == "__main__":
    main()
