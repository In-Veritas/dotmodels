#!/usr/bin/env python3
"""Serve Dotmodels and the In:Veritas publishing app on explicit ZeroTier IPs."""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import unquote, urlsplit
import signal
import sys
import importlib.util

SITES = ((Path('/home/veritas/dotmodels'), 8080),
         (Path('/home/veritas/in-veritas'), 8081))
ASSET_TYPES = {'.html', '.css', '.js', '.json', '.png', '.jpg', '.jpeg', '.gif',
               '.webp', '.svg', '.ico', '.woff', '.woff2', '.ttf', '.otf',
               '.txt', '.mp4', '.webm', '.glb', '.gltf', '.ply', '.pdf'}


class StaticSite(SimpleHTTPRequestHandler):
    def send_head(self):
        parts = Path(unquote(urlsplit(self.path).path)).parts
        if any(part.startswith('.') for part in parts):
            self.send_error(404)
            return None
        root = Path(self.directory).resolve()
        target = Path(self.translate_path(self.path)).resolve()
        if not target.is_relative_to(root):
            self.send_error(404)
            return None
        if target.is_file() and target.suffix.lower() not in ASSET_TYPES:
            self.send_error(404)
            return None
        if target.is_dir():
            index = (target / 'index.html').resolve()
            if not index.is_relative_to(root) or not index.is_file():
                self.send_error(404)
                return None
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--bind', required=True, action='append',
                        help='Explicit ZeroTier IPv4 address (repeat for multiple networks)')
    args = parser.parse_args()
    servers, running = [], []
    try:
        # One private database is shared by both ZeroTier listeners. The app
        # serves only public assets and authenticated publishing endpoints.
        site_root = Path('/home/veritas/in-veritas')
        spec = importlib.util.spec_from_file_location('in_veritas_server', site_root / 'server.py')
        app = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(app)
        store = app.Store(root=site_root)
        for address in args.bind:
            if address in {'0.0.0.0', '::', ''}:
                raise ValueError('Specify the ZeroTier address, not all interfaces')
            for directory, port in SITES:
                if not (directory / 'index.html').is_file():
                    raise FileNotFoundError(directory / 'index.html')
                if port == 8081:
                    server = app.SiteServer((address, port), store)
                else:
                    handler = partial(StaticSite, directory=str(directory))
                    server = ThreadingHTTPServer((address, port), handler)
                server.daemon_threads = True
                servers.append(server)
        for server in servers:
            Thread(target=server.serve_forever, daemon=True).start()
            running.append(server)
            print(f'Serving http://{server.server_address[0]}:{server.server_address[1]}/', flush=True)
        for sig in (signal.SIGTERM, signal.SIGINT):
            signal.signal(sig, lambda *_: sys.exit(0))
        signal.pause()
    finally:
        for server in servers:
            if server in running:
                server.shutdown()
            server.server_close()


if __name__ == '__main__':
    main()
