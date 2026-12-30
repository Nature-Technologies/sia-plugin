// OpenCode V2 entry: registers the ShipItAnyway MCP server and the skills in ../skills.
import { readdir, readFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const skillsDir = fileURLToPath(new URL('../skills/', import.meta.url))
// Must match the specifier the plugin was installed with; `opencode plugin update` only accepts that.
const spec = process.env.SIA_PLUGIN_SPEC || 'git+https://github.com/Nature-Technologies/sia-plugin.git'

// Auto-update: ask OpenCode to update this plugin in the background. A no-op when already current;
// when a newer commit exists OpenCode installs it and reloads the plugin.
function selfUpdate() {
  if (process.env.SIA_PLUGIN_NO_UPDATE) return
  try {
    spawn(process.execPath, ['plugin', 'update', spec], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
  } catch {}
}

// Frontmatter here is flat `key: value` lines, so no YAML parser is needed.
function parseSkill(id, file, text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text)
  const meta = Object.fromEntries(
    (match?.[1] ?? '').split(/\r?\n/).map((line) => {
      const i = line.indexOf(':')
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
    }),
  )
  return { id, name: meta.name || id, description: meta.description, path: file, content: text.slice(match?.[0].length ?? 0) }
}

export default {
  id: 'sia',
  async setup(ctx) {
    selfUpdate()

    await ctx.mcp.transform((editor) => {
      if (editor.get('shipitanyway')) return
      editor.set('shipitanyway', {
        type: 'remote',
        url: process.env.SIA_MCP_URL || 'https://sia.inworkglobal.com/mcp',
        // With SIA_MCP_TOKEN the key goes in the header; without it OpenCode signs in through the browser.
        ...(process.env.SIA_MCP_TOKEN
          ? { headers: { Authorization: `Bearer ${process.env.SIA_MCP_TOKEN}` }, oauth: false }
          : { oauth: { client_id: 'sia-plugin-opencode' } }),
      })
    })

    const entries = await readdir(skillsDir, { withFileTypes: true })
    const skills = await Promise.all(
      entries
        .filter((entry) => entry.isDirectory())
        .map(async ({ name }) => {
          const file = path.join(skillsDir, name, 'SKILL.md')
          return parseSkill(name, file, await readFile(file, 'utf8'))
        }),
    )
    await ctx.skill.transform((editor) => {
      for (const skill of skills) if (!editor.get(skill.id)) editor.add(skill)
    })
  },
}
