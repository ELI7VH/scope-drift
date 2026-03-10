import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'

// ---------------------------------------------------------------------------
// Session manifest — append-only log of file touches per session
// ---------------------------------------------------------------------------

export interface ManifestEntry {
  file: string
  tool: string
  ts: string // ISO 8601
}

export interface SessionManifest {
  sessionId: string
  entries: ManifestEntry[]
  lastWarning: string | null
}

const SESSIONS_DIR = join(homedir(), '.claude', 'scope-drift', 'sessions')

function manifestPath(sessionId: string): string {
  // Sanitize sessionId for filesystem safety
  const safe = sessionId.replace(/[^a-zA-Z0-9_-]/g, '_')
  return join(SESSIONS_DIR, `${safe}.json`)
}

export function readManifest(sessionId: string): SessionManifest {
  const path = manifestPath(sessionId)
  try {
    const raw = readFileSync(path, 'utf-8')
    return JSON.parse(raw) as SessionManifest
  } catch {
    return { sessionId, entries: [], lastWarning: null }
  }
}

export function writeManifest(manifest: SessionManifest): void {
  const path = manifestPath(manifest.sessionId)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(manifest, null, 2))
}

export function appendEntry(
  sessionId: string,
  file: string,
  tool: string,
): SessionManifest {
  const manifest = readManifest(sessionId)
  manifest.entries.push({
    file,
    tool,
    ts: new Date().toISOString(),
  })
  writeManifest(manifest)
  return manifest
}

export function setLastWarning(sessionId: string): void {
  const manifest = readManifest(sessionId)
  manifest.lastWarning = new Date().toISOString()
  writeManifest(manifest)
}
