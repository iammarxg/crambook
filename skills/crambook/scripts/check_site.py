"""Everything a finished course has to pass, in one command: builds it, starts it, and runs the checks that depend on the course side by side.

    pip install playwright && playwright install chromium
    python check_site.py <site folder> <scratch>/look        # one to two minutes. Pictures of every page and topic are in the second folder

It leaves out what only tests the engine (movements, keyboards, other browsers, tabs): the engine is sealed, the build stops when it was changed, and it is tested before each release.
Changed the engine yourself? Then run check_use.py, check_desk.py, check_phone.py, check_scroll.py and check_motion.py too, each with the address of the site.
Exits with 1 when something has to be fixed.
"""
import os, socket, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf-8')
if len(sys.argv) != 3: sys.exit(__doc__)
site, look, here, began = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), Path(__file__).resolve().parent, time.monotonic()
if not (site / 'build.mjs').exists(): sys.exit(f'{site} is not a study site.')
env = {**os.environ, 'PYTHONUTF8': '1', 'PYTHONDONTWRITEBYTECODE': '1'}

built = subprocess.run(['node', 'build.mjs', '--strict'], cwd=site, capture_output=True, text=True, encoding='utf-8', env=env)
print(built.stdout.strip(), built.stderr.strip(), sep='\n' if built.stderr.strip() else '')
if built.returncode: sys.exit('\nThe build stops here. Fix what it says, then run this again.')

with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
address = f'http://127.0.0.1:{port}/'; server = subprocess.Popen(['node', 'server.mjs'], cwd=site, env={**env, 'PORT': str(port), 'HOST': '127.0.0.1'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(100):
        try: urllib.request.urlopen(address, timeout=2).close(); break
        except OSError: time.sleep(.1)
    else: sys.exit('The site could not be started on this computer: node server.mjs')
    CHECKS = [('Pictures, and what does not fit', ['look.py', address, str(look)]), ('Answers, marks and the direction of text', ['check_use.py', address, '--course']), ('Phones, every topic', ['check_phone.py', address, '--course'])]
    def run(check):
        name, args = check; at = time.monotonic(); r = subprocess.run([sys.executable, str(here / args[0]), *args[1:]], capture_output=True, text=True, encoding='utf-8', env=env)
        return name, r.returncode, (r.stdout + ('\n' + r.stderr if r.returncode and 'Traceback' in r.stderr else '')).rstrip(), time.monotonic() - at
    with ThreadPoolExecutor(3) as pool: results = list(pool.map(run, CHECKS))
finally: server.terminate()
for name, code, said, took in results: print(f'\n--- {name}: {"to fix" if code else "passed"} ({took:.0f} s)\n{said}')
bad = [name for name, code, *_ in results if code]
print(f'\n{"To fix: " + ", ".join(bad) if bad else "All checks of the course passed"}. {time.monotonic() - began:.0f} seconds.'); sys.exit(bool(bad))
