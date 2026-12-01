/** 浏览器页面注入真实 React/ReactDOM（React 19 移除了 UMD 构建，改为按 CJS 依赖链包装）：
 * react 与 scheduler 自包含；react-dom 共享层依赖 react；
 * react-dom/client（createRoot/hydrateRoot 所在）依赖 react、react-dom 与 scheduler。
 * CJS 文件读取自 node_modules 的 development 构建，与宿主模块表提供的 React 19 同族。
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)

/** 入口 exports 不暴露 cjs 子路径：从解析出的入口目录拼 cjs 文件名。 */
function cjsText(entry, filename) {
  return readFileSync(join(dirname(require.resolve(entry)), 'cjs', filename), 'utf8')
}

function wrapCjs(globalName, code, deps) {
  const branches = Object.entries(deps)
    .map(([name, value]) => `    if (name === ${JSON.stringify(name)}) return ${value}`)
    .join('\n')
  return `(function () {
  var module = { exports: {} }
  ;(function (module, exports, require) {
${code}
  })(module, module.exports, function (name) {
${branches}
    throw new Error('unexpected require: ' + name)
  })
  window[${JSON.stringify(globalName)}] = module.exports
})();
`
}

/** 注入后页面拥有 window.React 与 window.ReactDOM（含 createRoot/flushSync），与旧 UMD 注入等价。 */
export async function injectReact(page) {
  await page.addScriptTag({ content: [
    'window.process = window.process || { env: { NODE_ENV: "development" } };',
    wrapCjs('React', cjsText('react', 'react.development.js'), {}),
    wrapCjs('__scheduler', cjsText('scheduler', 'scheduler.development.js'), {}),
    wrapCjs('__reactDom', cjsText('react-dom', 'react-dom.development.js'), { react: 'window.React' }),
    wrapCjs('ReactDOM', cjsText('react-dom/client', 'react-dom-client.development.js'),
      { react: 'window.React', 'react-dom': 'window.__reactDom', scheduler: 'window.__scheduler' }),
    // React 19 把 flushSync 移到 react-dom 共享层，client 只留 createRoot/hydrateRoot；
    // 补齐后 window.ReactDOM 与旧 UMD 注入（createRoot + flushSync）等价。
    'window.ReactDOM.flushSync = window.__reactDom.flushSync;',
  ].join('\n') })
}
