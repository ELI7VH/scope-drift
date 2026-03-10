import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

// ---------------------------------------------------------------------------
// Defaults — overridable via ~/.claude/scope-drift/config.json
// ---------------------------------------------------------------------------

export interface ScopeDriftConfig {
  /** Warn when file edits span this many distinct platforms */
  platformThreshold: number
  /** Warn when unique top-level directories exceed this count */
  dirThreshold: number
  /** Warn when unique files touched exceed this count */
  fileThreshold: number
  /** Files untouched for this many minutes are "stale" dead weight */
  staleMinutes: number
  /** Suppress repeat warnings within this window (minutes) */
  cooldownMinutes: number
}

const DEFAULTS: ScopeDriftConfig = {
  platformThreshold: 2,
  dirThreshold: 8,
  fileThreshold: 15,
  staleMinutes: 30,
  cooldownMinutes: 10,
}

// ---------------------------------------------------------------------------
// Platform detection patterns
// ---------------------------------------------------------------------------

export interface PlatformPattern {
  name: string
  /** Path segments that indicate this platform (matched anywhere in path) */
  pathSegments: string[]
  /** File extensions that indicate this platform */
  extensions: string[]
}

export const PLATFORMS: PlatformPattern[] = [
  {
    name: 'ios',
    pathSegments: ['/ios/', '.xcodeproj', '.xcworkspace'],
    extensions: ['.swift', '.xib', '.storyboard', '.entitlements', '.plist'],
  },
  {
    name: 'android',
    pathSegments: ['/android/', '/app/src/'],
    extensions: ['.kt', '.java', '.gradle'],
  },
  {
    name: 'web',
    pathSegments: ['/dashboard/', '/web/', '/frontend/', '/client/', '/pages/', '/components/'],
    extensions: ['.html', '.css', '.scss', '.vue', '.svelte', '.jsx', '.tsx'],
  },
  {
    name: 'server',
    pathSegments: ['/routes/', '/server/', '/api/', '/middleware/', '/controllers/', '/services/'],
    extensions: [],
  },
  {
    name: 'infra',
    pathSegments: ['/deploy/', '/terraform/', '/k8s/', '/.github/'],
    extensions: ['.dockerfile', '.tf', '.yaml', '.yml'],
  },
]

/** Files matching these names are infra regardless of path */
export const INFRA_FILENAMES = [
  'docker-compose', 'Dockerfile', 'nginx', 'Makefile',
  'Procfile', 'Caddyfile', '.env',
]

// ---------------------------------------------------------------------------
// Config loader
// ---------------------------------------------------------------------------

export function loadConfig(): ScopeDriftConfig {
  const configPath = join(homedir(), '.claude', 'scope-drift', 'config.json')
  try {
    const raw = readFileSync(configPath, 'utf-8')
    const overrides = JSON.parse(raw) as Partial<ScopeDriftConfig>
    return { ...DEFAULTS, ...overrides }
  } catch {
    return { ...DEFAULTS }
  }
}
