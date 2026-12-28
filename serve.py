"""Serves this folder at http://localhost:8012, to this computer only."""
import functools
import http.server
import pathlib


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # the default, 5, drops connections when the page asks for all its files at once


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Without this, Safari can run a new page with old copies of its files.
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


handler = functools.partial(Handler, directory=pathlib.Path(__file__).parent)
Server(("127.0.0.1", 8012), handler).serve_forever()
