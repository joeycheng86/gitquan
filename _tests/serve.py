"""Run with Python 3.9+. Open the printed loopback URL. This runner never publishes data."""
import argparse,pathlib,webbrowser
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit
here=pathlib.Path(__file__).resolve().parent
p=argparse.ArgumentParser()
p.add_argument("source",nargs="?",type=pathlib.Path,default=here.parent)
p.add_argument('--open',action='store_true')
p.add_argument('--live',action='store_true',help='Also expose unchanged index.html locally for manual public GitHub smoke test')
args=p.parse_args()
files={('/'+f):(args.source/f).read_bytes() for f in ['index.html','src/app.js','src/style.css']}
files.update({('/'+f):(here/f).read_bytes() for f in ['audit.html','runner.js','fixture.js']})
files['/frame.html']=files['/index.html'].replace(b'<head>',b'<head><script src="/fixture.js"></script>',1)
files['/']=files['/audit.html']
if not args.live:del files['/index.html']
class Handler(BaseHTTPRequestHandler):
 def do_GET(self):
  path=urlsplit(self.path).path
  if path not in files:return self.send_error(404)
  self.send_response(200)
  self.send_header('Content-Type', ('text/css' if path.endswith('.css') else 'text/javascript' if path.endswith('.js') else 'text/html')+'; charset=utf-8')
  self.send_header('Cache-Control','no-store')
  if path!='/index.html':self.send_header('Content-Security-Policy',"default-src 'self'; img-src data: 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'")
  self.send_header('Content-Length',str(len(files[path])));self.end_headers();self.wfile.write(files[path])
 def log_message(self,*args):pass
s=ThreadingHTTPServer(('127.0.0.1',0),Handler)
url='http://127.0.0.1:'+str(s.server_port)+'/'
print(url,flush=True)
if args.open:webbrowser.open(url)
try:s.serve_forever()
except KeyboardInterrupt:pass
finally:s.server_close()
