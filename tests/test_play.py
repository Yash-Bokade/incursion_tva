"""The local launcher must serve the current UI and the requested replay bytes."""
from pathlib import Path
import socket
import tempfile
from threading import Thread
import unittest
from unittest.mock import patch
from urllib.request import Request, urlopen

from scripts import play


class LocalServerTests(unittest.TestCase):
    def test_busy_port_and_windows_replay_ranges(self):
        with tempfile.TemporaryDirectory() as folder, socket.socket() as busy:
            root = Path(folder)
            (root / 'index.html').write_bytes(b'RASTA')
            (root / 'TVA Demo.html').write_bytes(b'info\r\n[123]\r\n')
            busy.bind(('127.0.0.1', 0))
            busy.listen()
            port = busy.getsockname()[1]
            with patch.object(play, 'ROOT', root), play.serve(port) as server:
                self.assertNotEqual(port, server.server_port)
                url = f'http://127.0.0.1:{server.server_port}/'
                worker = Thread(target=server.serve_forever, daemon=True)
                worker.start()
                try:
                    with urlopen(url + '?seed=42', timeout=5) as response:
                        self.assertEqual(response.read(), b'RASTA')
                    request = Request(url + 'TVA%20Demo.html', headers={'Range': 'bytes=5-9'})
                    with urlopen(request, timeout=5) as response:
                        self.assertEqual(response.status, 206)
                        self.assertEqual(response.read(), b'[123]')
                        self.assertEqual(response.headers['Content-Range'], 'bytes 5-9/11')
                finally:
                    server.shutdown()
                    worker.join()
