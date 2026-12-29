"""Local desktop launcher. Bind before opening the default browser."""
import socket
import webbrowser

import uvicorn
from .app import app

if __name__ == '__main__':
    with socket.socket() as sock:
        try:
            sock.bind(('127.0.0.1', 8027))
        except OSError:
            sock.bind(('127.0.0.1', 0))
        sock.listen()
        url = 'http://127.0.0.1:' + str(sock.getsockname()[1])
        print('RASTA is running at', url, flush=True)
        webbrowser.open(url)
        uvicorn.Server(uvicorn.Config(app)).run(sockets=[sock])
