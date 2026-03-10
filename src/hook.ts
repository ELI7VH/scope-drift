#!/usr/bin/env node

import { loadConfig } from './config.js'
import { appendEntry, readManifest, setLastWarning } from './manifest.js'
import { analyze } from './analyze.js'

// ---------------------------------------------------------------------------
// PostToolUse hook entry point
// Reads JSON from stdin, updates manifest, runs analysis, outputs JSON
// ---------------------------------------------------------------------------

interface HookInput {
  session_id: string
  tool_name: string
  tool_input: {
    file_path?: string
    command?: string
  }
}

interface HookOutput {
  additionalContext?: string
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) {
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks).toString('utf-8')
}

async function main(): Promise<void> {
  try {
    const raw = await readStdin()
    const input: HookInput = JSON.parse(raw)

    const { session_id, tool_name, tool_input } = input

    // Extract file path from tool input
    const filePath = tool_input?.file_path
    if (!filePath || !session_id) {
      // No file path (e.g. Bash command without file) — skip silently
      process.stdout.write('{}')
      return
    }

    // Append to manifest
    const manifest = appendEntry(session_id, filePath, tool_name)

    // Check cooldown — don't re-analyze if we warned recently
    const config = loadConfig()
    if (manifest.lastWarning) {
      const elapsed = Date.now() - new Date(manifest.lastWarning).getTime()
      if (elapsed < config.cooldownMinutes * 60 * 1000) {
        process.stdout.write('{}')
        return
      }
    }

    // Run analysis
    const report = analyze(manifest.entries, config)

    if (report.drifted) {
      setLastWarning(session_id)
      const output: HookOutput = {
        additionalContext: `\u26a0\ufe0f ${report.message}`,
      }
      process.stdout.write(JSON.stringify(output))
    } else {
      process.stdout.write('{}')
    }
  } catch {
    // Hooks must never crash the tool pipeline — fail silently
    process.stdout.write('{}')
  }
}

main()
