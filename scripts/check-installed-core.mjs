/** Node 24 开发检查。只读指定的本机安装包，不访问网络、Profile 或生产插件。 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const asar = process.argv[2]
assert.ok(asar && isAbsolute(asar), 'Pass the absolute path of the installed DSH app.asar')
const fd = openSync(asar, 'r')
function read(offset, size) {
  assert.ok(Number.isSafeInteger(size) && size >= 0 && size <= 64 * 1024 * 1024)
  const buffer = Buffer.alloc(size)
  assert.equal(readSync(fd, buffer, 0, size, offset), size, 'incomplete ASAR record')
  return buffer
}
const dir = mkdtempSync(join(tmpdir(), 'code-pill-rc1-'))
try {
  // Electron ASAR 的两个 Pickle 头，文件偏移以头部之后为原点。
  const prefix = read(0, 16)
  const base = 8 + prefix.readUInt32LE(4)
  const tree = JSON.parse(read(16, prefix.readUInt32LE(12)))
  function file(key) {
    const entry = key.split('/').reduce((record, name) => record?.files?.[name], tree)
    assert.ok(entry, 'missing from installation: ' + key)
    if (entry.unpacked) return readFileSync(join(asar + '.unpacked', key))
    return read(base + Number(entry.offset), entry.size)
  }
  const { release } = JSON.parse(file('desktop-runtime.json'))
  const modules = 'node_modules/@deepseek-ai/'
  const version = name => JSON.parse(file(modules + name + '/package.json')).version
  console.log(asar, release, 'Cordis', version('cordis'), 'React', JSON.parse(file('node_modules/react/package.json')).version)
  assert.equal(release.dshVersion, '0.4.0-rc.1')
  for (const name of ['chat', 'renderer', 'slots', 'primitives', 'settings-general', 'conversation', 'tool']) {
    assert.equal(version('dsh-client-ui-' + name), release.dshVersion, name)
  }
  // 静态探针确认本版已审阅的语义锚点。DOM 行为由浏览器测试另行验证。
  function expectSource(path, ...markers) {
    const src = file(modules + 'dsh-client-ui-' + path.replace('/', '/src/client/')).toString()
    for (const marker of markers) assert.ok(src.includes(marker), path + ' missing ' + marker)
  }
  expectSource('chat/chat/AssistantNodeView.tsx', "streaming={data.status === 'running'}")
  expectSource('chat/chat/AssistantMarkdown.tsx', 'data-streaming={streaming || undefined}', '<MarkdownText', '<ReasoningRow')
  expectSource('chat/chat/ReasoningRow.tsx', 'data-variant="think"', 'data-streaming={running || undefined}')
  expectSource('chat/chat/ReasoningContent.tsx', 'variant="compact"')
  expectSource('chat/chat/ChatView.tsx', 'data-chat-following-tail=', 'data-chat-flow=')
  expectSource('conversation/skeleton/ConversationContent.tsx', 'data-conversation-scroll')
  expectSource('chat/chat/register-node-renderers.ts', "key: 'assistant-step'")
  expectSource('renderer/registry.ts', "ctx.emit('slots/changed', key)", 'inject(key:', 'entries(key:')
  expectSource('settings-general/index.ts', "'settings.section': { kind: 'list'")
  expectSource('primitives/DisclosureRow.tsx', 'data-disclosure-header', 'data-disclosure-row')
  expectSource('primitives/index.ts', 'export { Button }', 'export { Input }', 'export { Switch }')
  expectSource('tool/tool/components/ToolRow.tsx', 'data-tool=', 'data-variant=', 'data-state=', 'css.fileLink', 'css.fileTargetLink')
  expectSource('tool/tool/models/tool-call-model.ts', "apply_patch: 'edit'")
  // 只复制固定文件，保留 Cordis 的实际依赖。Node 在 node_modules 外直接加载纯 TS SlotCore。
  for (const name of ['cordis', 'cosmokit']) {
    const pkg = modules + name
    mkdirSync(join(dir, pkg, 'lib'), { recursive: true })
    for (const part of ['package.json', 'lib/index.js']) writeFileSync(join(dir, pkg, part), file(pkg + '/' + part))
  }
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  for (const part of ['index.ts', 'store.ts', 'renderer.ts']) {
    writeFileSync(join(dir, part), file(modules + 'dsh-client-ui-slots/src/client/' + part))
  }
  execFileSync(process.execPath, [fileURLToPath(new URL('../tests/client-smoke.test.mjs', import.meta.url)),
    join(dir, modules, 'cordis/lib/index.js'), join(dir, 'index.ts')], { stdio: 'inherit' })
} finally {
  closeSync(fd)
  assert.equal(dirname(resolve(dir)), resolve(tmpdir()))
  rmSync(dir, { recursive: true, force: true })
}
