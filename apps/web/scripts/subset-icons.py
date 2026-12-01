#!/usr/bin/env python3
"""Rebuild src/styles/material-symbols-subset.woff2 from the full Material Symbols Outlined font.

The full font is 4 MB (3,940 icons); the app uses a few hundred. This keeps only the ligatures for the icon names that
appear as string literals in src (plus names listed in scripts/icon-names-extra.txt, for names built at run time),
keeps the ligature features the font uses (rlig, rclt), keeps the variable axes (FILL, wght, GRAD, opsz), and writes src/styles/icon-names.json (the subset) and icon-universe.json (every name the full font
knows), which the unit test checks the source against. Run it after adding an icon:

    python3 -m venv .venv && .venv/bin/pip install fonttools brotli
    .venv/bin/python apps/web/scripts/subset-icons.py
"""
import glob
import json
import os
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SRC = os.path.join(ROOT, 'src')
PACKAGE = os.path.join(ROOT, 'node_modules', 'material-symbols')
OUT = os.path.join(SRC, 'styles', 'material-symbols-subset.woff2')
NAMES = os.path.join(SRC, 'styles', 'icon-names.json')
UNIVERSE = os.path.join(SRC, 'styles', 'icon-universe.json')
EXTRA = os.path.join(ROOT, 'scripts', 'icon-names-extra.txt')


def font_names(font):
    """Every ligature name of the full font: the canonical icon names and the legacy aliases (expand_more, ...), which the
    package's index.d.ts does not list but the font, and so the app, can use."""
    char_of = {glyph: chr(code) for code, glyph in font.getBestCmap().items()}
    names = set()
    for lookup in font['GSUB'].table.LookupList.Lookup:
        for table in lookup.SubTable:
            table = getattr(table, 'ExtSubTable', table)
            for first, ligatures in getattr(table, 'ligatures', {}).items():
                for ligature in ligatures:
                    names.add(''.join(char_of.get(glyph, '?') for glyph in [first, *ligature.Component]))
    return {name for name in names if re.fullmatch(r'[a-z0-9_]+', name)}


def used_names(valid):
    used = set()
    for path in glob.glob(os.path.join(SRC, '**', '*.ts*'), recursive=True):
        if re.search(r'\.test\.tsx?$', path):
            continue
        text = open(path, encoding='utf-8').read()
        used.update(name for name in re.findall(r"""['"`]([a-z][a-z0-9_]*)['"`]""", text) if name in valid)
    if os.path.exists(EXTRA):
        used.update(name.strip() for name in open(EXTRA, encoding='utf-8') if name.strip() in valid)
    return used


def keep_only(font, wanted):
    """Drop every ligature whose letter sequence is not a wanted icon name."""
    char_of = {glyph: chr(code) for code, glyph in font.getBestCmap().items()}
    gsub = font['GSUB'].table
    kept = 0
    for lookup in gsub.LookupList.Lookup:
        for table in lookup.SubTable:
            table = getattr(table, 'ExtSubTable', table)
            if not hasattr(table, 'ligatures'):
                continue
            for first, ligatures in list(table.ligatures.items()):
                keep = []
                for ligature in ligatures:
                    name = ''.join(char_of.get(glyph, '?') for glyph in [first, *ligature.Component])
                    if name in wanted:
                        keep.append(ligature)
                        kept += 1
                table.ligatures[first] = keep
    return kept


def main():
    font = TTFont(os.path.join(PACKAGE, 'material-symbols-outlined.woff2'))
    valid = font_names(font)
    wanted = used_names(valid)
    kept = keep_only(font, wanted)
    if kept < len(wanted):
        missing = len(wanted) - kept
        print(f'warning: {missing} wanted names have no ligature in the font', file=sys.stderr)
    options = subset.Options()
    options.layout_features = ['rlig', 'rclt', 'liga']
    options.flavor = 'woff2'
    options.glyph_names = False
    options.notdef_outline = True
    options.name_IDs = [1, 2, 3, 4, 6]
    options.hinting = False
    subsetter = subset.Subsetter(options)
    characters = sorted(set(''.join(wanted)))
    subsetter.populate(text=''.join(characters))
    subsetter.subset(font)
    font.flavor = 'woff2'
    font.save(OUT)
    with open(NAMES, 'w', encoding='utf-8') as handle:
        json.dump(sorted(wanted), handle, indent=1)
        handle.write('\n')
    with open(UNIVERSE, 'w', encoding='utf-8') as handle:
        json.dump(sorted(valid), handle, separators=(',', ':'))
        handle.write('\n')
    print(f'{len(wanted)} icons, {os.path.getsize(OUT) / 1024:.0f} KB -> {os.path.relpath(OUT, ROOT)}')


if __name__ == '__main__':
    main()
