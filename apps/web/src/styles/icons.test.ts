import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The icon font holds only the icons listed in icon-names.json (scripts/subset-icons.py builds both). An icon name
// that is missing renders as raw text such as "military_tech": this test fails first.
const SRC = join(__dirname, '..')
// Every name the full font knows, aliases such as expand_more included (the package's index.d.ts omits them).
const VALID = new Set<string>(JSON.parse(readFileSync(join(__dirname, 'icon-universe.json'), 'utf8')) as string[])
const IN_FONT = new Set<string>(JSON.parse(readFileSync(join(__dirname, 'icon-names.json'), 'utf8')) as string[])

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [path] : []
  })
}

describe('icon font subset', () => {
  it('contains every icon name used as a string literal in the source', () => {
    const missing = new Set<string>()
    for (const file of sourceFiles(SRC)) {
      for (const match of readFileSync(file, 'utf8').matchAll(/['"`]([a-z][a-z0-9_]*)['"`]/g)) {
        const name = match[1]!
        if (VALID.has(name) && !IN_FONT.has(name)) missing.add(name)
      }
    }
    expect([...missing].sort(), 'run apps/web/scripts/subset-icons.py').toEqual([])
  })

  it('stays far below the full font (4 MB)', () => {
    expect(statSync(join(__dirname, 'material-symbols-subset.woff2')).size).toBeLessThan(400 * 1024)
  })
})

describe('icon class cascade', () => {
  it('loads the icon font css before the Tailwind utilities, so text-[13px] on an icon beats the 24 px default', () => {
    const layout = readFileSync(join(SRC, 'app', 'layout.tsx'), 'utf8')
    expect(layout.indexOf("styles/material-symbols.css")).toBeGreaterThan(-1)
    expect(layout.indexOf("styles/material-symbols.css")).toBeLessThan(layout.indexOf("styles/globals.css"))
  })
})
