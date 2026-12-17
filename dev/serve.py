# Local server for Big Dirt that never lets the browser keep old files.
import functools, http.server, os, sys, urllib.parse
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/ipad':  # short address to type on a real device
            self.send_response(302); self.send_header('Location', '/?test=ipad'); self.end_headers(); return
        if self.path.startswith(('/dev/result?', '/dev/error?')):  # what the device reports back
            with open(os.path.join(root, 'dev', 'device-results.txt'), 'a') as f: f.write(self.client_address[0] + ' ' + urllib.parse.unquote(self.path) + '\n')
            self.send_response(204); self.end_headers(); return
        super().do_GET()
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
http.server.ThreadingHTTPServer(('', int(sys.argv[1])), functools.partial(H, directory=root)).serve_forever()
