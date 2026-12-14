"""Usage: python3 native/tools/serve.py [site-root] --port 8187."""
import argparse
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class IsolatedHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        for name, value in (
            ('Cross-Origin-Opener-Policy', 'same-origin'),
            ('Cross-Origin-Embedder-Policy', 'require-corp'),
            ('Cross-Origin-Resource-Policy', 'same-origin'),
            ('Document-Isolation-Policy', 'isolate-and-require-corp'),
        ):
            self.send_header(name, value)
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', nargs='?', type=Path,
                        default=Path(__file__).resolve().parents[2])
    parser.add_argument('--port', type=int, default=8187)
    args = parser.parse_args()
    server = ThreadingHTTPServer(('127.0.0.1', args.port),
                                functools.partial(IsolatedHandler, directory=args.root))
    print(f'Open http://127.0.0.1:{server.server_port}/native/', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
