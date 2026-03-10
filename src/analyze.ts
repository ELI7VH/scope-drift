import { basename, dirname, extname } from 'node:path'
import type { ScopeDriftConfig } from './config.js'
import { PLATFORMS, INFRA_FILENAMES } from './config.js'
import type { ManifestEntry } from './manifest.js'

// ---------------------------------------------------------------------------
// Scope analysis — detect drift from session manifest entries
// ---------------------------------------------------------------------------

export type Severity = 'low' | 'medium' | 'high'

export interface ScopeReport {
  drifted: boolean
  severity: Severity
  platforms: string[]
  uniqueDirs: number
  uniqueFiles: number
  staleFiles: number
  message: string
}

/** Detect which platform a file belongs to (may return null) */
function detectPlatform(filePath: string): string | null {
  const lower = filePath.toLowerCase()
  const ext = extname(lower)
  const base = basename(lower)

  // Check infra filenames first (docker-compose.yml, Dockerfile, etc.)
  for (const name of INFRA_FILENAMES) {
    if (base.startsWith(name.toLowerCase())) return 'infra'
  }

  for (const platform of PLATFORMS) {
    // Path segment match
    for (const seg of platform.pathSegments) {
      if (lower.includes(seg.toLowerCase())) return platform.name
    }
    // Extension match
    if (platform.extensions.includes(ext)) return platform.name
  }

  return null
}

/** Extract a meaningful directory grouping from a file path */
function dirGroup(filePath: string): string {
  // Use the first two meaningful directory segments after any common prefix
  const parts = filePath.split('/').filter(Boolean)

  // Find the repo-level directory (after common prefixes like Users/x/repos/)
  const repoIdx = parts.findIndex(p => p === 'repos' || p === 'projects' || p === 'src')
  if (repoIdx >= 0 && repoIdx + 2 < parts.length) {
    return parts.slice(repoIdx, repoIdx + 3).join('/')
  }

  // Fallback: use parent directory
  return dirname(filePath)
}

export function analyze(
  entries: ManifestEntry[],
  config: ScopeDriftConfig,
): ScopeReport {
  const now = Date.now()

  // Unique files
  const uniqueFiles = new Set(entries.map(e => e.file))

  // Unique directory groups
  const uniqueDirs = new Set([...uniqueFiles].map(dirGroup))

  // Platforms detected
  const platforms = new Set<string>()
  for (const file of uniqueFiles) {
    const p = detectPlatform(file)
    if (p) platforms.add(p)
  }

  // Stale files — touched but not revisited in staleMinutes
  const lastTouch = new Map<string, number>()
  for (const entry of entries) {
    const ts = new Date(entry.ts).getTime()
    const prev = lastTouch.get(entry.file)
    if (!prev || ts > prev) lastTouch.set(entry.file, ts)
  }
  const staleThreshold = config.staleMinutes * 60 * 1000
  let staleFiles = 0
  for (const ts of lastTouch.values()) {
    if (now - ts > staleThreshold) staleFiles++
  }

  // Score drift
  let score = 0
  if (platforms.size >= config.platformThreshold) score += 2
  if (uniqueDirs.size >= config.dirThreshold) score += 1
  if (uniqueFiles.size >= config.fileThreshold) score += 1
  if (staleFiles > uniqueFiles.size * 0.4) score += 1 // >40% of files are stale

  const drifted = score >= 2
  const severity: Severity = score >= 4 ? 'high' : score >= 3 ? 'medium' : 'low'

  // Build message
  const parts: string[] = []
  if (platforms.size >= config.platformThreshold) {
    parts.push(`${platforms.size} platforms (${[...platforms].join(', ')})`)
  }
  if (uniqueFiles.size >= config.fileThreshold) {
    parts.push(`${uniqueFiles.size} unique files`)
  }
  if (uniqueDirs.size >= config.dirThreshold) {
    parts.push(`${uniqueDirs.size} directories`)
  }
  if (staleFiles > 0) {
    parts.push(`${staleFiles} files untouched for >${config.staleMinutes}min`)
  }

  const message = drifted
    ? `Scope drift detected (${severity}): ${parts.join(', ')}. Consider running /handoff to split this session.`
    : ''

  return {
    drifted,
    severity,
    platforms: [...platforms],
    uniqueDirs: uniqueDirs.size,
    uniqueFiles: uniqueFiles.size,
    staleFiles,
    message,
  }
}
