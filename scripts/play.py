"""Serve the static RASTA UI and its two-file replay data on loopback only."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import re
from urllib.parse import urlsplit
import webbrowser

from .pages import ROOT


def handler():
    page = (ROOT / 'index.html').read_bytes()
    archive = (ROOT / 'TVA Demo.html').read_bytes().replace(b'\r\n', b'\n')

    class LocalPage(BaseHTTPRequestHandler):
        def do_GET(self):
            path = urlsplit(self.path).path
            if path in ('/', '/index.html'):
                body = page
                self.send_response(200)
            elif path == '/TVA%20Demo.html':
                match = re.fullmatch(r'bytes=(\d+)-(\d+)', self.headers.get('Range', ''))
                if not match:
                    self.send_response(302)
                    self.send_header('Location', '/')
                    self.end_headers()
                    return
                first, last = map(int, match.groups())
                if not 0 <= first <= last < len(archive):
                    self.send_error(416)
                    return
                body = archive[first:last + 1]
                self.send_response(206)
                self.send_header('Content-Range', f'bytes {first}-{last}/{len(archive)}')
            else:
                self.send_error(404)
                return
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    return LocalPage


def serve(port=8028):
    # A second launch can use another loopback port without disturbing the first.
    view = handler()
    try:
        return ThreadingHTTPServer(('127.0.0.1', port), view)
    except OSError:
        return ThreadingHTTPServer(('127.0.0.1', 0), view)


if __name__ == '__main__':
    with serve() as server:
        url = f'http://127.0.0.1:{server.server_port}/'
        print('RASTA - open', url, '- Ctrl+C to stop', flush=True)
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
