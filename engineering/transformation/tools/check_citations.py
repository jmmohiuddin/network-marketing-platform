#!/usr/bin/env python3
"""CI-free citation check for engineering/transformation/**/*.md.

Finds `path:line`, `path:a-b` and `path:a,b-c` citations, resolves the path against `git ls-files`
(exact path, then unique suffix match, so the notes' shorthands A/, M/, W/, E/ and module-relative
paths resolve), and reports any citation whose line exceeds the file length.

Usage (from the repo root):  python3 engineering/transformation/tools/check_citations.py [--all]
A line that already contains the tag `[line UNVERIFIED` is treated as acknowledged. Exit code 1 when an unacknowledged out-of-range citation is found. Citations whose path cannot be resolved are
listed only with --all (they may be prose, URLs or deleted files).
"""
import re, subprocess, sys, pathlib

ROOT = pathlib.Path(subprocess.check_output(['git', 'rev-parse', '--show-toplevel'], text=True).strip())
DOCS = ROOT / 'engineering' / 'transformation'
files = subprocess.check_output(['git', 'ls-files'], cwd=ROOT, text=True).split('\n')
files = [f for f in files if f]
by_base = {}
for f in files:
    by_base.setdefault(f.rsplit('/', 1)[-1], []).append(f)
lens = {}

def length(rel):
    if rel not in lens:
        try:
            lens[rel] = len((ROOT / rel).read_bytes().split(b'\n')) - (0 if (ROOT / rel).read_bytes().endswith(b'\n') is False else 1)
        except OSError:
            lens[rel] = -1
    return lens[rel]

def resolve(path):
    """Return every repo file the citation could mean (shorthand A/, M/, W/, E/ is stripped)."""
    p = path[2:] if path.startswith('./') else path
    for pre in ('A/', 'M/', 'W/', 'E/', 'L/'):  # notes' shorthands; L/ = apps/api/src/lib/
        if p.startswith(pre):
            p = ('lib/' if pre == 'L/' else '') + p[len(pre):]
    if p in files:
        return [p]
    return [f for f in by_base.get(p.rsplit('/', 1)[-1], []) if f.endswith('/' + p) or f == p]

PAT = re.compile(r'([A-Za-z0-9_@./\[\]-]+\.(?:ts|tsx|sql|md|mjs|json|yml|yaml|sh|css|js)):((?:\d+(?:-\d+)?)(?:\s*,\s*:?\d+(?:-\d+)?)*)')
bad, unresolved = [], []
for md in sorted(DOCS.rglob('*.md')):
    for n, line in enumerate(md.read_text(encoding='utf8').split('\n'), 1):
        ack = '[line UNVERIFIED' in line  # acknowledged: the line already marks its out-of-range cites
        for m in PAT.finditer(line):
            path, spec = m.group(1), m.group(2)
            if path.startswith('http'):
                continue
            cands = resolve(path)
            if not cands:
                unresolved.append((md.relative_to(ROOT), n, path))
                continue
            for part in re.split(r'\s*,\s*:?', spec):
                hi = int(part.split('-')[-1])
                # in range if ANY candidate is long enough (bare basenames can be ambiguous)
                if all(hi > length(c) for c in cands) and not ack:
                    bad.append((md.relative_to(ROOT), n, f'{path}:{part}', f'{cands[0]} has {length(cands[0])} lines'))
for b in bad:
    print('OUT-OF-RANGE', *b)
if '--all' in sys.argv:
    for u in unresolved:
        print('UNRESOLVED', *u)
print(f'{len(bad)} out-of-range citation(s); {len(unresolved)} unresolved path(s)')
sys.exit(1 if bad else 0)
