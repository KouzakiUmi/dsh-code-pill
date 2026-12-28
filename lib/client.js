/**
 * dsh-code-pill — client factory 模板。
 * build 内联 tokenizer、CSS 与 settings core/UI，产出自包含 lib/client.js。
 * React 安全：只修改 code 的 class/data 属性，子节点永不插入/替换。
 * token 用持久 CSS Highlight 集合与 per-code Range 差量更新。
 * 工具行路径按变更范围增量复核（元素/子树），不再全量重扫聊天流。
 */
window.__ModuleLoader__.load({
	id: "dsh-code-pill",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		Object.defineProperty(exports, "__esModule", { value: true });

		/**
 * dsh-code-pill — inline-code tokenizer（纯函数，无依赖）。
 *
 * 把一段 inline code 文本切成带类别的区间，client 侧用 CSS Custom
 * Highlight API 着色。这里只输出类别名（kwc|kwd|str|com|num|fn|typ|cst|prm），
 * 颜色全部在 styles.css 定义——类别与色值的映射关系见 DESIGN.md §3，
 * 本文件的注释不写具体色值，避免双源漂移。
 *
 * 设计约束：inline code 是单行短文本（DSH 渲染时换行已折叠成空格），
 * 所以不做完整语法解析——一个通用扫描器 + 常用语言 keyword 合集，加
 * 命令行/文件名两个特化场景。宁可少着色，不误判结构（DESIGN.md §5）。
 *
 * 加载形态：node 侧供测试导入（文件尾 module.exports）；浏览器侧由
 * scripts/build.mjs 把全文内联进 client factory，函数与表留在 factory
 * 作用域（window 存在时不触发 exports 赋值）。
 */

/**
 * 控制流 keyword（kwc）。
 * 常用语言（js/ts/py/go/rust/java/c系/sql/bash/ps/php/rb/lua/perl）取并集；
 * SQL 惯用大写，单独一张大小写敏感的声明表（KW_DECL_UPPER）。
 */
var KW_CONTROL = new Set((
  ' if else elif elsif for while do until switch case default break continue ' +
  ' return try catch finally throw yield await import export from as in of ' +
  ' new delete typeof instanceof with and or not is ' +
  ' raise ensure rescue begin end redo next when then match loop ' +
  ' select defer foreach elseif fi esac done '
).split(/\s+/));

/** 声明/类型 keyword（kwd）。 */
var KW_DECL = new Set((
  ' function func fn def class struct enum interface trait impl type const ' +
  ' let var static get set void async this super extends implements ' +
  ' namespace declare readonly abstract public private protected final ' +
  ' lambda global nonlocal assert del pass self None True False ' +
  ' package map chan fallthrough goto ' +
  ' mut pub use mod crate dyn ref move box extern unsafe where ' +
  ' record sealed volatile transient native synchronized strictfp ' +
  ' int char float double long short signed unsigned union typedef sizeof ' +
  ' register auto inline restrict include define pragma ifdef ifndef endif undef ' +
  ' boolean byte bool string usize isize u8 u16 u32 u64 i8 i16 i32 i64 f32 f64 ' +
  ' val fun init local my our sub ' +
  ' true false null nil undefined NaN Infinity '
).split(/\s+/));

/** SQL 惯用全大写 keyword（大小写敏感，避免误伤 JS 的 `Set`/`In` 等）。 */
var KW_DECL_UPPER = new Set((
  ' SELECT FROM WHERE INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ALTER DROP ' +
  ' JOIN LEFT RIGHT INNER OUTER FULL CROSS ON GROUP BY ORDER HAVING LIMIT OFFSET ' +
  ' UNION ALL DISTINCT AND OR NOT NULL IN EXISTS BETWEEN LIKE CASE WHEN THEN ELSE END ' +
  ' BEGIN COMMIT ROLLBACK TRANSACTION INDEX VIEW PRIMARY KEY FOREIGN REFERENCES ' +
  ' DEFAULT CHECK UNIQUE AS ASC DESC ' +
  ' INTEGER TEXT VARCHAR DATE TIME TIMESTAMP BOOLEAN BLOB REAL '
).split(/\s+/));

/**
 * 常见内建函数/全局对象：后跟 `(`（或 bash 模式下后跟空格）着函数色，
 * 裸出现不着色。print/echo/puts 这类放这里而不是 keyword 表。
 */
var BUILTIN = new Set((
  ' print println printf echo puts say warn error len range zip map filter ' +
  ' open input abs min max sum sorted enumerate isinstance ' +
  ' console log fetch setTimeout setInterval clearTimeout clearInterval ' +
  ' require module process exit die isset unset empty include require_once ' +
  ' attr_accessor library '
).split(/\s+/));

/** 命令行首词（命中则整段按 shell 规则着色：--flag 参数色、$VAR 常量色）。 */
var COMMANDS = new Set((
  ' git npm pnpm npx yarn node deno bun python python3 pip pip3 uv poetry ' +
  ' cargo rustc go javac java dotnet docker kubectl helm ' +
  ' ls cd cp mv rm mkdir rmdir touch cat grep sed awk curl wget chmod chown sudo ' +
  ' echo export source brew apt apt-get choco winget scoop ' +
  ' make cmake code pwsh powershell bash sh zsh fish ssh scp sftp tar zip unzip gzip ' +
  ' find diff patch open start tasklist taskkill where which whoami ' +
  ' Get-ChildItem Get-Content Set-Content Write-Host Test-Path Get-Process ' +
  ' Copy-Item Move-Item Remove-Item New-Item '
).split(/\s+/));

/** 扩展名 → 语言徽章缩写（Antigravity 风格的文件类型标注）。 */
var EXT_BADGE = new Map([
  ['js', 'JS'], ['mjs', 'JS'], ['cjs', 'JS'], ['jsx', 'JSX'],
  ['ts', 'TS'], ['tsx', 'TSX'], ['mts', 'TS'], ['cts', 'TS'],
  ['py', 'PY'], ['pyw', 'PY'], ['rb', 'RB'], ['go', 'GO'], ['rs', 'RS'],
  ['java', 'JAVA'], ['kt', 'KT'], ['kts', 'KT'], ['swift', 'SWIFT'],
  ['scala', 'SCALA'], ['groovy', 'GROOVY'], ['gradle', 'GROOVY'],
  ['c', 'C'], ['h', 'C'], ['cpp', 'C++'], ['cc', 'C++'], ['cxx', 'C++'],
  ['hpp', 'C++'], ['hh', 'C++'], ['hxx', 'C++'], ['cs', 'C#'],
  ['fs', 'F#'], ['fsx', 'F#'], ['vb', 'VB'], ['php', 'PHP'], ['sql', 'SQL'],
  ['pl', 'PL'], ['pm', 'PL'], ['r', 'R'], ['jl', 'JL'], ['lua', 'LUA'],
  ['ex', 'EX'], ['exs', 'EX'], ['erl', 'ERL'], ['hrl', 'ERL'], ['hs', 'HS'],
  ['clj', 'CLJ'], ['cljs', 'CLJ'], ['cljc', 'CLJ'], ['edn', 'EDN'],
  ['dart', 'DART'], ['vim', 'VIM'], ['zig', 'ZIG'], ['v', 'V'],
  ['sv', 'SV'], ['svh', 'SV'], ['vhd', 'VHDL'],
  ['sh', 'SH'], ['bash', 'SH'], ['zsh', 'SH'], ['fish', 'FISH'],
  ['ps1', 'PS'], ['psm1', 'PS'], ['psd1', 'PS'], ['bat', 'BAT'], ['cmd', 'BAT'],
  ['json', 'JSON'], ['jsonc', 'JSON'], ['json5', 'JSON'],
  ['yaml', 'YAML'], ['yml', 'YAML'], ['toml', 'TOML'], ['ini', 'INI'],
  ['cfg', 'INI'], ['conf', 'INI'], ['env', 'ENV'], ['properties', 'PROPS'],
  ['html', 'HTML'], ['htm', 'HTML'], ['xml', 'XML'], ['svg', 'SVG'],
  ['css', 'CSS'], ['scss', 'SCSS'], ['sass', 'SASS'], ['less', 'LESS'],
  ['vue', 'VUE'], ['svelte', 'SVELTE'], ['astro', 'ASTRO'],
  ['md', 'MD'], ['mdx', 'MDX'], ['markdown', 'MD'], ['rst', 'RST'],
  ['adoc', 'ADOC'], ['tex', 'TEX'], ['txt', 'TXT'], ['log', 'LOG'],
  ['csv', 'CSV'], ['tsv', 'CSV'],
  ['proto', 'PROTO'], ['graphql', 'GQL'], ['gql', 'GQL'],
  ['hcl', 'HCL'], ['tf', 'TF'], ['tfvars', 'TF'], ['nix', 'NIX'],
  ['lock', 'LOCK'], ['gitignore', 'GIT'], ['gitattributes', 'GIT'],
  ['wasm', 'WASM'], ['wat', 'WAT'], ['sol', 'SOLIDITY']
]);

/** 无扩展名的常见特殊文件名 → 徽章。 */
var SPECIAL_FILES = new Map([
  ['dockerfile', 'DOCKER'], ['makefile', 'MAKE'], ['gnumakefile', 'MAKE'],
  ['cmakelists.txt', 'CMAKE'],
  ['.gitignore', 'GIT'], ['.gitattributes', 'GIT'], ['.gitmodules', 'GIT'],
  ['.env', 'ENV'], ['.env.local', 'ENV'],
  ['.bashrc', 'SH'], ['.zshrc', 'SH'], ['.profile', 'SH'], ['.bash_profile', 'SH'],
  ['.editorconfig', 'CFG'], ['.npmrc', 'CFG'], ['.nvmrc', 'CFG'],
  ['.prettierrc', 'CFG'], ['.eslintrc', 'CFG'],
  ['license', 'TXT'], ['readme', 'MD'], ['changelog', 'MD'], ['contributing', 'MD']
]);

function isSpaceChar(c) {
  return c === undefined || c === ' ' || c === '\t';
}

/**
 * 文件名/路径检测：返回徽章缩写（如 'JS'）或 null。
 * 只认「无空白、有已知扩展名或特殊文件名」的短字符串——宁可不出徽章，
 * 不给普通标识符误贴标签。
 */
function detectBadge(src) {
  if (typeof src !== 'string') return null;
  var s = src.trim();
  if (s.length === 0 || s.length > 120 || /\s/.test(s)) return null;
  // 限定路径字符，排除调用、赋值、URL、算术表达式；允许中文与 Windows 分隔符。
  var path = s.replace(/\\/g, '/');
  if (/^[a-z]:\//i.test(path)) path = path.slice(3);
  else if (path.startsWith('//')) path = path.slice(2);
  else if (path.startsWith('/')) path = path.slice(1);
  if (!/^(?:[\p{L}\p{N}_.~-]+\/)*[\p{L}\p{N}_.~-]+$/u.test(path)) return null;
  var basename = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  var special = SPECIAL_FILES.get(basename);
  if (special !== undefined) return special;
  var m = /\.([a-z0-9]+)$/i.exec(basename);
  return m === null ? null : EXT_BADGE.get(m[1]) ?? null;
}

/**
 * 路径形状判定：宿主工具行（read/write/edit）摘要里的文件路径。
 * 只认「无空白、路径字符、且是已知文件名或带目录分隔符」的短文本——
 * URL、命令、术语一律不认。宁可漏染，不误伤术语（DESIGN.md §2.2）。
 * @param src - 候选文本。
 * @returns true 表示该文本像一条文件路径。
 */
function detectPathLike(src) {
  if (typeof src !== 'string') return false;
  var s = src.trim();
  if (s.length === 0 || s.length > 200 || /\s/.test(s)) return false;
  // URL 自带分隔符与协议，先排除，避免把 http(s) 地址当路径。
  if (/^[a-z][\w+.-]*:\/\//i.test(s)) return false;
  s = s.replace(/#L\d+(?:-L?\d+)?$/, '');
  if (detectBadge(s) !== null) return true;
  var path = s.replace(/\\/g, '/');
  path = path.replace(/^[a-z]:\//i, '').replace(/^\/{1,2}/, '');
  return /^(?:[\p{L}\p{N}_.~-]+\/)+[\p{L}\p{N}_.~-]+$/u.test(path);
}

/** 首词是否为已知命令（决定整段是否按 shell 规则着色）。 */
function detectCommand(src) {
  if (typeof src !== 'string') return false;
  var m = /^\s*([A-Za-z][\w-]*)/.exec(src);
  return m !== null && COMMANDS.has(m[1]) && (src[m[0].length] === undefined || /\s/.test(src[m[0].length]));
}

/**
 * 句子级降级检测：宿主 Markdown 解析器把成对反引号间的普通文字并进同一个
 * code span 时（开口与收口反引号都粘连在正文里，聊天流中整句被套上代码
 * 底色与等宽字体），插件不能改正文子节点，也无法把宿主的 code 拆回去，
 * 只能降级装饰：识别出「成对反引号包着真实片段 + 足够长的散文尾巴」的
 * 句子级文本后，把文字指回正文变量并取消等宽字体；底色与内边距保留
 * （多行折叠时表现为行块底色，属于可接受的降级）。样式走普通文本级联，
 * token 高亮仍走 ::highlight 伪元素，不受这条规则影响。
 *
 * 判定边界：
 * - 文本含且仅含一对反引号，且引号外至少一侧有正文（整段代码并进来时
 *   两侧都是代码，不算）；第三枚反引号视为嵌套结构，不猜。注意：作者用
 *   双反引号定界符书写的合法行内代码（内容含字面反引号）无法与融合区分，
 *   会被一并降级——只影响颜色/字体，不改文字，可在设置中关闭；
 * - 两引号之间是「短、至少含一个词字符、无句读」的片段；过长的多是
 *   被折叠的多行代码，含句读的说明反引号自成结构，均不降级；
 * - 开口前若有正文，不得含引号、赋值、管道、反斜杠等代码字符，也不得以
 *   已知命令（echo、cp 等）或语句关键字（return 等）起头，否则
 *   `echo `date` foo bar` 这类命令替换示例会被误降级；
 * - 收口引号之后存在散文尾巴：至少两个词（中日韩文字每 2 字符折算 1 词，
 *   与紧贴的拉丁词分开计数），且非空白长度足够长，或开口前已有正文
 *   （句子被引号截断）。词数要求保住了 `echo `date` output` 这类真实的命令替换示例。
 */
var SENTENCE_MAX = 300;
var SENTENCE_TAIL = 24;
var SENTENCE_FRAG = 120;
// 以这些语句关键字起头的开口前缀视为代码而非正文（命令词另用 COMMANDS）。
var SENTENCE_CODE_LEAD = new Set(('return throw yield await new delete typeof import export const let var ' +
  'function class def print console').split(' '));
// 散文词数：中日韩文字不以空白分词，先把每段连续文字按每 2 个字符折算 1 个词
// （rounding 指定取整方式），再把它们替换成空白，数剩余的拉丁／数字词，
// 避免拉丁词匹配把后面紧贴的中文吞成同一个词。
function countWords(text, rounding) {
  var count = 0;
  var rest = text.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu, function (run) {
    count += rounding(run.length / 2);
    return ' ';
  });
  var latin = rest.match(/[\p{L}\p{N}][\p{L}\p{N}_-]*/gu);
  return count + (latin === null ? 0 : latin.length);
}
function detectSentenceFallback(src) {
  if (typeof src !== 'string' || src.length > SENTENCE_MAX || src.length < 3) return false;
  var open = src.indexOf('`');
  if (open === -1) return false;
  var close = src.indexOf('`', open + 1);
  if (close === -1 || close === open + 1) return false;
  if (src.indexOf('`', close + 1) !== -1) return false;
  var proseBefore = open > 0;
  if (!proseBefore && close >= src.length - 1) return false;
  var frag = src.slice(open + 1, close);
  if (frag.length > SENTENCE_FRAG || /[\p{L}\p{N}]/u.test(frag) === false) return false;
  if (/[;；，。！？、]/.test(frag)) return false;
  // 开口前若为正文，应以词、闭括号或冒号收尾（句子被引号截断的常见位置）；
  // 标点收尾说明引号自成一词（正常 Markdown 行内代码），保持宿主样式。
  if (proseBefore) {
    var head = src.slice(0, open);
    if (!/[\p{L}\p{N}_)\]:]\s*$/u.test(head)) return false;
    // 开口前必须像正文：不含引号、赋值、管道等代码字符，且不以已知命令或语句
    // 关键字起头（区分大小写，句首大写的普通英文词不受影响）；
    // 否则 `echo `date` foo bar`、`return `x` + y` 这类代码示例会被误当成整句。
    if (/["$={}|\\]/.test(head)) return false;
    var lead = head.match(/^\s*([\w-]+)/);
    if (lead !== null && (COMMANDS.has(lead[1]) || SENTENCE_CODE_LEAD.has(lead[1]))) return false;
  }
  var tail = src.slice(close + 1);
  var tailSolid = tail.replace(/\s/g, '');
  if (tailSolid.length === 0) return false;
  if (countWords(tail, Math.floor) < 2) return false;
  return tailSolid.length >= SENTENCE_TAIL || proseBefore;
}

// 行内文字先判语境，避免把路径、文件名、术语当作表达式拆色。
// badge 可选传入（detectInlineContext 已算过时复用），缺省内部自算。
function detectInlineMode(src, badge) {
  if (typeof src !== 'string') return 'plain';
  var s = src.trim();
  if (badge === undefined) badge = detectBadge(s);
  if (!s || badge !== null || /^(?:[a-z][\w+.-]*:\/\/|[a-z]:[\\/]|\\\\|\.{0,2}\/)/i.test(s)) return 'plain';
  if (/^[\w.@~+-]+(?:[\\/][\w.@~+-]+)+$/.test(s)) return 'plain';
  if (detectCommand(s) && /\s+\S/.test(s)) return 'shell';
  if (/^[\w.$-]+$/.test(s) || /^#[\da-f]{3,8}$/i.test(s)) return 'plain';
  if (/[A-Za-z_$][\w.$]*\s*\(/.test(s) || /(?:=>|(?<![=!<>])=(?!=))/.test(s)
    || /^(?:const|let|var|function|class|def|return|if|for|SELECT|INSERT|UPDATE)\s+/.test(s)) return 'code';
  return 'plain';
}

/**
 * tokenizer 对外唯一入口（DESIGN.md §5）：一次计算返回
 * { mode: 'plain'|'shell'|'code', badge: string|null }。
 * badge 命中（文件名）时 mode 恒为 'plain'——文件名永远不拆色。
 */
function detectInlineContext(src) {
  var badge = detectBadge(src);
  return { mode: detectInlineMode(src, badge), badge: badge };
}

/**
 * 把 src 切成着色区间。
 * @param src - inline code 文本（单行）。
 * @param bash - 按 shell 规则着色（--flag 参数色、$VAR 常量色）。
 * @returns 区间数组 [{ start, end, cls }]，cls ∈ kwc|kwd|str|com|num|fn|typ|cst|prm；
 *          普通标识符与标点不着色（继承 pill 的琥珀默认色）。
 */
function tokenizeRanges(src, bash) {
  var out = [];
  if (typeof src !== 'string' || src.length === 0) return out;
  var n = src.length;
  var i = 0;
  var prevSig = '';
  while (i < n) {
    var ch = src[i];
    if (isSpaceChar(ch)) { i++; continue; }

    // ---- 注释（保守规则，避免误伤 URL/CSS 颜色/自减/命令 flag）----
    if (ch === '/' && src[i + 1] === '/' && prevSig !== ':') {
      out.push({ start: i, end: n, cls: 'com' });
      break;
    }
    if (ch === '/' && src[i + 1] === '*') {
      var closeBlock = src.indexOf('*/', i + 2);
      var blockEnd = closeBlock === -1 ? n : closeBlock + 2;
      out.push({ start: i, end: blockEnd, cls: 'com' });
      i = blockEnd;
      prevSig = '/';
      continue;
    }
    if (ch === '<' && src[i + 1] === '!' && src[i + 2] === '-' && src[i + 3] === '-') {
      var closeHtml = src.indexOf('-->', i + 4);
      var htmlEnd = closeHtml === -1 ? n : closeHtml + 3;
      out.push({ start: i, end: htmlEnd, cls: 'com' });
      i = htmlEnd;
      prevSig = '>';
      continue;
    }
    if (ch === '#' && (i === 0 || isSpaceChar(src[i - 1]))
      && (isSpaceChar(src[i + 1]) || (i === 0 && src[1] === '!'))) {
      out.push({ start: i, end: n, cls: 'com' });
      break;
    }
    if (ch === '-' && src[i + 1] === '-' && (i === 0 || isSpaceChar(src[i - 1]))
      && (isSpaceChar(src[i + 2]) || src[i + 2] === undefined)) {
      out.push({ start: i, end: n, cls: 'com' });
      break;
    }

    // ---- 字符串 ----
    if (ch === '"' || ch === "'" || ch === '`') {
      var triple = src.slice(i, i + 3);
      if (triple === '"""' || triple === "'''") {
        var closeTriple = src.indexOf(triple, i + 3);
        var tripleEnd = closeTriple === -1 ? n : closeTriple + 3;
        out.push({ start: i, end: tripleEnd, cls: 'str' });
        i = tripleEnd;
        prevSig = '"';
        continue;
      }
      var j = i + 1;
      while (j < n) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === ch) { j++; break; }
        j++;
      }
      if (j > n) j = n;
      out.push({ start: i, end: j, cls: 'str' });
      i = j;
      prevSig = ch;
      continue;
    }

    // ---- 数字（含 0x/0b/0o、小数、指数、常见后缀）----
    if ((ch >= '0' && ch <= '9') || (ch === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
      var mNum = /^(?:0[xXbBoO][0-9a-fA-F_]+|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?)[fFuUlL]*/.exec(src.slice(i));
      var numEnd = i + (mNum !== null ? mNum[0].length : 1);
      out.push({ start: i, end: numEnd, cls: 'num' });
      i = numEnd;
      prevSig = '0';
      continue;
    }

    // ---- shell：--flag / -x 参数色 ----
    if (bash === true && ch === '-' && (i === 0 || isSpaceChar(src[i - 1]))) {
      var mFlag = /^--?[A-Za-z][\w-]*/.exec(src.slice(i));
      if (mFlag !== null) {
        out.push({ start: i, end: i + mFlag[0].length, cls: 'prm' });
        i += mFlag[0].length;
        prevSig = '-';
        continue;
      }
    }
    // ---- shell：$VAR 常量色 ----
    if (bash === true && ch === '$') {
      var mVar = /^\$[\w{}]+/.exec(src.slice(i));
      if (mVar !== null) {
        out.push({ start: i, end: i + mVar[0].length, cls: 'cst' });
        i += mVar[0].length;
        prevSig = ')';
        continue;
      }
    }

    // ---- 标识符 ----
    if (/[A-Za-z_$]/.test(ch)) {
      var mId = /^[A-Za-z_$][\w$]*/.exec(src.slice(i));
      var word = mId[0];
      var wordEnd = i + word.length;
      var k = wordEnd;
      while (k < n && isSpaceChar(src[k])) k++;
      var nextSig = k < n ? src[k] : '';
      var cls = null;
      if (prevSig === '.') cls = nextSig === '(' ? 'fn' : 'prm';
      else if (KW_CONTROL.has(word)) cls = 'kwc';
      else if (KW_DECL_UPPER.has(word)) cls = 'kwd';
      else if (nextSig === '(') cls = 'fn';
      else if (KW_DECL.has(word)) cls = 'kwd';
      else if (bash === true && BUILTIN.has(word) && isSpaceChar(src[wordEnd])) cls = 'fn';
      else if (BUILTIN.has(word) && nextSig === '(') cls = 'fn';
      else if (/^[A-Z][A-Z0-9_]{1,}$/.test(word)) cls = 'cst';
      else if (/^[A-Z]/.test(word)) cls = 'typ';
      if (cls !== null) out.push({ start: i, end: wordEnd, cls: cls });
      i = wordEnd;
      prevSig = word[word.length - 1];
      continue;
    }

    // ---- HTML/XML tag 名着声明色（<div、</span），尖括号本身不着 ----
    if (ch === '<' && /[A-Za-z/]/.test(src[i + 1] ?? '')) {
      var mTag = /^<\/?([A-Za-z][\w.-]*)/.exec(src.slice(i));
      if (mTag !== null) {
        var nameStart = i + (src[i + 1] === '/' ? 2 : 1);
        out.push({ start: nameStart, end: nameStart + mTag[1].length, cls: 'kwd' });
        i = nameStart + mTag[1].length;
        prevSig = '>';
        continue;
      }
    }

    // ---- 其余（运算符/标点）：不着色，继承琥珀默认 ----
    i++;
    prevSig = ch;
  }
  return out;
}

if (typeof module !== 'undefined' && module.exports !== undefined && typeof window === 'undefined') {
  module.exports = { tokenizeRanges, detectBadge, detectCommand, detectInlineMode, detectInlineContext, detectPathLike, detectSentenceFallback };
}


		var CSS_TEXT = `/* All palette values are generated from settings-core.cjs, the sole colour source. */
/* 胶囊外观：行内 <code> 与宿主工具行里的文件路径共用同一套几何与色板变量。 */
html body :is(code.dshcp-pill, .dshcp-tool-path) {
  color: var(--dshcp-plain) !important;
  background: var(--dshcp-bg) !important;
  border-radius: var(--dshcp-radius) !important;
  padding: 0.08em var(--dshcp-padding) !important;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
/* 行内代码按插件比例缩放；工具行路径保留宿主的次级字号。 */
html body code.dshcp-pill {
  font-size: var(--dshcp-font-scale) !important;
  border: none !important;
  box-shadow: none !important;
}
/* 工具行路径是宿主给文件链接的虚线下划线，胶囊本身已经是可点击提示。 */
html body .dshcp-tool-path { text-decoration: none !important; }
/* PathLabel 的目录/文件名子 span 原有独立颜色；只在该明确容器内统一。 */
html body [data-path-label].dshcp-tool-path span { color: inherit !important; }
:is(code.dshcp-pill, .dshcp-tool-path)[data-dshcp-badge]:not([data-dshcp-icon])::before,
:is(code.dshcp-pill, .dshcp-tool-path)[data-dshcp-badge][data-dshcp-icon]::after {
  content: attr(data-dshcp-badge);
  font-size: 0.78em;
  font-weight: 650;
  line-height: 1;
  padding: 1px 3px;
  border-radius: 3px;
  letter-spacing: 0.02em;
  vertical-align: 0.04em;
  background: var(--dshcp-badge-bg);
  color: var(--dshcp-badge-text);
  user-select: none;
}
:is(code.dshcp-pill, .dshcp-tool-path)[data-dshcp-badge]:not([data-dshcp-icon])::before { margin-right: 0.4em; }
:is(code.dshcp-pill, .dshcp-tool-path)[data-dshcp-badge][data-dshcp-icon]::after { margin-left: 0.4em; }
:is(code.dshcp-pill, .dshcp-tool-path)[data-dshcp-icon]::before {
  content: '';
  display: inline-block;
  width: 0.9em;
  height: 0.95em;
  margin-right: 0.25em;
  vertical-align: -0.12em;
  background: currentColor;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='none' stroke='black' stroke-width='1.4' stroke-linejoin='round' d='M3 1.5h6l4 4v9H3z M9 1.5v4h4 M5.5 8h5 M5.5 10.5h5'/%3E%3C/svg%3E") center / contain no-repeat;
}
/* 配置文件类（JSON/YAML/TOML/INI/ENV/CFG/PROPS）用滑块形状，区别于普通文件图标。 */
:is(code.dshcp-pill, .dshcp-tool-path)[data-dshcp-icon="config"]::before {
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='none' stroke='black' stroke-width='1.4' stroke-linecap='round' d='M2.5 5.5h11M2.5 10.5h11'/%3E%3Ccircle cx='6' cy='5.5' r='1.9' fill='black'/%3E%3Ccircle cx='10' cy='10.5' r='1.9' fill='black'/%3E%3C/svg%3E") center / contain no-repeat;
}
/* 句子级降级：整句话被 Markdown 解析并进单个 code span（成对反引号粘连正文）
   时不拆宿主子节点，只把文字恢复为正文色与正文字体；底色与内边距保留
   （多行折叠时表现为行块底色）。需压过本插件基础规则的 !important 胶囊色与
   字号，但不影响 ::highlight 伪元素的 token 高亮（伪元素作用于区间文字，
   不与元素级 color 竞争）。 */
html body code.dshcp-pill[data-dshcp-sentence] {
  color: var(--dshcp-sentence-color, inherit) !important;
  font-family: inherit !important;
  font-size: inherit !important;
}
::highlight(dshcp-kwc) { color: var(--dshcp-kwc); }::highlight(dshcp-kwd) { color: var(--dshcp-kwd); }
::highlight(dshcp-str) { color: var(--dshcp-str); }
::highlight(dshcp-com) { color: var(--dshcp-com); }
::highlight(dshcp-num) { color: var(--dshcp-num); }
::highlight(dshcp-fn) { color: var(--dshcp-fn); }
::highlight(dshcp-typ) { color: var(--dshcp-typ); }
::highlight(dshcp-cst) { color: var(--dshcp-cst); }
::highlight(dshcp-prm) { color: var(--dshcp-prm); }

/* 显示平滑：宿主已交出块级结构、而块内文字还在逐字揭示时，先别让空格式露面。
   只隐藏绘制，不移除挂载也不改变布局尺寸，撤销后宿主与 React 看到的 DOM 不变。 */
html body [data-dshcp-smooth-hold],
html body [data-dshcp-smooth-hold] > * {
  visibility: hidden !important;
}

/* Settings use host design tokens; no remote assets or bundled fonts. */
.dshcp-settings { color: var(--dsw-alias-label-primary, inherit); max-width: 820px; padding: 8px 4px 20px; }
.dshcp-settings * { box-sizing: border-box; }
.dshcp-settings-header, .dshcp-section-heading, .dshcp-control-row, .dshcp-settings-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.dshcp-settings h2 { margin: 0; font-size: 22px; font-weight: 650; letter-spacing: -.02em; }
.dshcp-settings h3 { margin: 0 0 12px; font-size: 14px; font-weight: 650; }
.dshcp-settings-header p { margin: 6px 0 18px; }
.dshcp-hint, .dshcp-settings-header p, .dshcp-control-row small { color: var(--dsw-alias-label-secondary, #757575); font-size: 12px; line-height: 1.6; }
.dshcp-local-tag, .dshcp-theme-pill { font-size: 11px; padding: 4px 8px; border-radius: 6px; color: var(--dsw-alias-label-secondary, #757575); background: var(--dsw-alias-bg-layer-1, #8881); white-space: nowrap; }
.dshcp-theme-pill { padding: 3px 8px; border-radius: 999px; }
.dshcp-panel { padding: 16px; border: 1px solid var(--dsw-alias-border-l4, #8883); border-radius: 12px; margin-bottom: 14px; }
.dshcp-panel > .dshcp-hint { margin: 0 0 12px; }
.dshcp-preset-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 10px; }
.dshcp-preset { display: flex; flex-direction: column; align-items: stretch; justify-content: flex-start; padding: 12px; border: 1px solid var(--dsw-alias-border-l4, #8884); border-radius: 10px; text-align: left; color: inherit; background: var(--dsw-alias-bg-layer-1, transparent); cursor: pointer; }
.dshcp-preset[aria-pressed='true'] { border-color: var(--dsw-alias-brand-primary, #916200); box-shadow: inset 0 0 0 1px var(--dsw-alias-brand-primary, #916200); }
.dshcp-preset:hover { background: var(--dsw-alias-bg-layer-2, #8881); }
.dshcp-preset strong { display: block; font-size: 13px; margin: 0 0 4px; }
.dshcp-preset small { display: block; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary, #757575); }
.dshcp-preset-sample { display: flex; align-items: center; min-height: 46px; padding: 9px 10px; margin-bottom: 10px; overflow: hidden; border: 1px solid #8883; border-radius: 6px; font-family: var(--ds-font-family-code, ui-monospace, monospace); white-space: nowrap; }
.dshcp-custom-tag { margin-left: 8px; padding: 2px 6px; border-radius: 5px; color: var(--dsw-alias-label-secondary, #757575); background: var(--dsw-alias-bg-layer-2, #8881); font-size: 11px; font-weight: 500; vertical-align: 1px; }
.dshcp-theme-toggle, .dshcp-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.dshcp-theme-toggle button, .dshcp-actions button { min-height: 34px; }
.dshcp-section-heading h3 { margin-bottom: 0; }
.dshcp-section-heading { margin-bottom: 12px; }
.dshcp-preview { border: 1px solid #8883; border-radius: 10px; padding: 14px 16px; margin-bottom: 14px; font-size: 14px; line-height: 1.8; overflow-wrap: anywhere; }
.dshcp-preview-caption { font-size: 11px; opacity: .7; margin-bottom: 10px; }
.dshcp-preview p { margin: 8px 0; }
.dshcp-preview-rows { margin: 12px 0 0; padding-top: 10px; border-top: 1px solid color-mix(in oklab, currentColor 14%, transparent); font-size: 13px; line-height: 24px; }
.dshcp-preview-row { display: flex; align-items: center; gap: 6px; height: 24px; white-space: nowrap; }
.dshcp-preview-rows-caption { margin-bottom: 4px; color: inherit; opacity: .72; font-size: 11px; line-height: 1.5; }
.dshcp-preview-icon { flex: none; width: 11px; height: 11px; margin: 0 2px; border: 1.5px solid currentColor; border-radius: 3px; }
.dshcp-preview-desc { overflow: hidden; text-overflow: ellipsis; }
.dshcp-preview-block { background: #8881; padding: 10px; border-radius: 6px; font-size: 12px; white-space: pre-wrap; margin: 12px 0 0; }
.dshcp-advanced { border-top: 1px solid var(--dsw-alias-border-l4, #8883); }
.dshcp-advanced summary { padding: 13px 0; }
.dshcp-advanced > .dshcp-hint { margin: 0 0 12px; }
.dshcp-settings details > summary { display: flex; align-items: center; gap: 8px; list-style: none; user-select: none; }
.dshcp-settings details > summary::-webkit-details-marker { display: none; }
.dshcp-settings details > summary::before { content: ''; width: 6px; height: 6px; border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor; transform: rotate(-45deg); transition: transform 140ms ease; flex: none; opacity: .65; margin-right: 2px; }
.dshcp-settings details[open] > summary::before { transform: rotate(45deg); }
.dshcp-count { margin-left: auto; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary, #757575)); font-size: 11px; font-weight: 400; white-space: nowrap; }
.dshcp-advanced-actions { display: flex; justify-content: flex-end; margin-bottom: 12px; }
.dshcp-color-grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(150px,1fr)); gap: 12px; }
.dshcp-color-field > span { display: block; font-size: 12px; margin-bottom: 5px; }
.dshcp-color-field > div { display: flex; align-items: center; gap: 7px; }
.dshcp-color-field input[type='color'] { appearance: none; border: 1px solid var(--dsw-alias-border-l4, #8884); border-radius: 6px; background: transparent; padding: 2px; width: 34px; height: 34px; flex-shrink: 0; cursor: pointer; }
.dshcp-color-field input:not([type='color']) { min-width: 0; width: 100%; font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 12px; }
.dshcp-warning { color: var(--dsw-alias-state-warning-primary, inherit); background: color-mix(in oklab, var(--dsw-alias-state-warning-primary, #b06000) 10%, transparent); border: 1px solid color-mix(in oklab, var(--dsw-alias-state-warning-primary, #b06000) 28%, transparent); border-radius: 6px; padding: 8px 10px; font-size: 12px; line-height: 1.65; margin: 12px 0 0; }
.dshcp-subhead { margin: 14px 0 4px; padding-top: 12px; border-top: 1px solid var(--dsw-alias-border-l4, #8882); font-size: 11px; font-weight: 600; letter-spacing: .02em; color: var(--dsw-alias-label-secondary, #757575); }
.dshcp-subhead:first-of-type { margin-top: 2px; padding-top: 0; border-top: none; }
.dshcp-control-row { padding: 11px 0; font-size: 12px; }
.dshcp-control-row + .dshcp-control-row { border-top: 1px solid var(--dsw-alias-border-l4, #8882); }
.dshcp-control-row > div { flex: 1 1 auto; min-width: 0; }
.dshcp-control-row > button, .dshcp-control-row > select { flex: 0 0 auto; white-space: nowrap; }
.dshcp-control-row strong { display: block; font-size: 13px; font-weight: 600; margin-bottom: 2px; }
.dshcp-control-row small { display: block; }
.dshcp-settings select { color: inherit; background: var(--dsw-alias-bg-layer-1, transparent); border: 1px solid var(--dsw-alias-border-l4, #8884); padding: 6px 8px; border-radius: 6px; font: inherit; max-width: 65%; }
.dshcp-slider-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px 20px; padding: 14px 0 6px; border-top: 1px solid var(--dsw-alias-border-l4, #8882); }
.dshcp-slider > span { display: flex; justify-content: space-between; align-items: baseline; font-size: 12px; margin-bottom: 6px; }
.dshcp-slider output { color: var(--dsw-alias-label-secondary, #757575); font-family: var(--ds-font-family-code, ui-monospace, monospace); font-variant-numeric: tabular-nums; font-size: 11px; }
.dshcp-slider input { width: 100%; accent-color: var(--dsw-alias-brand-primary, #916200); }
.dshcp-settings summary { cursor: pointer; font-size: 13px; font-weight: 600; }
.dshcp-settings textarea { width: 100%; min-height: 140px; resize: vertical; color: inherit; background: var(--dsw-alias-bg-layer-1, transparent); border: 1px solid var(--dsw-alias-border-l4, #8884); border-radius: 8px; padding: 10px; margin: 10px 0; font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 12px; line-height: 1.55; }
.dshcp-tab-note { margin: 0 0 14px; color: var(--dsw-alias-label-secondary, #757575); font-size: 12px; line-height: 1.6; }
/* Keep explicit save actions in the host's scrolling settings pane, not at the viewport bottom. */
.dshcp-settings-toolbar { position: sticky; top: 0; z-index: 2; padding: 11px 14px; margin-bottom: 14px; background: var(--dsw-alias-bg-layer-1, Canvas); border: 1px solid var(--dsw-alias-border-l4, #8883); border-radius: 10px; box-shadow: 0 2px 10px color-mix(in oklab, black 8%, transparent); flex-wrap: wrap; transition: border-color 140ms ease; }
.dshcp-settings-toolbar[data-dirty='true'] { border-color: color-mix(in oklab, var(--dsw-alias-brand-primary, #916200) 45%, var(--dsw-alias-border-l4, #8883)); }
.dshcp-settings-toolbar > [role='status'] { display: inline-flex; align-items: center; gap: 7px; min-width: 0; overflow-wrap: anywhere; }
.dshcp-settings-toolbar[data-dirty='true'] > [role='status'] { color: var(--dsw-alias-label-primary, inherit); font-weight: 500; }
.dshcp-settings-toolbar[data-dirty='true'] > [role='status']::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-brand-primary, #916200); flex: none; }
.dshcp-settings :focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #916200); outline-offset: 3px; }
@media (max-width: 480px) { .dshcp-preset-grid { grid-template-columns: repeat(2,minmax(0,1fr)); } .dshcp-preset { padding: 9px; } .dshcp-preset-sample { padding: 8px 7px; } .dshcp-panel { padding: 12px; } .dshcp-slider-grid { grid-template-columns: 1fr; } .dshcp-settings-header { align-items: flex-start; } .dshcp-theme-toggle button, .dshcp-actions button { min-height: 38px; } }
@media (forced-colors: active) { code.dshcp-pill, .dshcp-tool-path { outline: 1px solid CanvasText; } .dshcp-preset[aria-pressed='true'] { outline: 2px solid Highlight; } }

/*
 * dsh-font-lab — 设置页「字体」区块的样式。
 * 全部走核心的语义令牌（--dsw-alias-*），跟随主题明暗，不写死颜色。
 */

.dshcp-tabs { display: flex; gap: 8px; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l1, #8883)); }
.dshcp-tabs button { display: inline-flex; align-items: center; gap: 6px; font: inherit; min-height: 38px; padding: 8px 16px; border: 1px solid transparent; border-radius: 8px; color: var(--dsw-alias-label-secondary, #757575); background: transparent; cursor: pointer; }
.dshcp-tabs button:hover:not([aria-selected="true"]) { color: var(--dsw-alias-label-primary, inherit); background: var(--dsw-alias-bg-layer-1, #8881); }
.dshcp-tabs button[aria-selected="true"] { color: var(--dsw-alias-label-primary, inherit); font-weight: 600; border-color: var(--dsw-alias-border-l4, var(--dsw-alias-border-l2, #8884)); background: var(--dsw-alias-bg-layer-1, #8881); }
.dshcp-tabs button[data-dirty="true"]::after { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-brand-primary, #916200); flex: none; }

.dfl-root {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 0 0 20px;
  color: var(--dsw-alias-label-primary, inherit);
}

.dfl-desc {
  margin: 0;
  color: var(--dsw-alias-label-secondary, #757575);
  font-size: 13px;
  line-height: 1.6;
}

.dfl-cardHead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.dfl-cardTitle {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.dfl-btnGroup {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.dfl-master {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border: 1px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l1, #8883));
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1, transparent);
}

.dfl-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l1, #8883));
  border-radius: 12px;
  transition: opacity 160ms ease;
}

.dfl-card[data-paused="true"] {
  opacity: 0.7;
}

.dfl-switch {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 650;
  cursor: pointer;
}

.dfl-switchLabel {
  color: var(--dsw-alias-label-primary, inherit);
}

.dfl-picker {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dfl-catalog {
  padding: 16px;
  border: 1px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l1, #8883));
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dfl-pickerFilters { display: flex; flex-wrap: wrap; gap: 8px; }
.dfl-pickerFilters > * { flex: 1 1 150px; min-width: 0; }
.dfl-fontSearch { box-sizing: border-box; padding: 6px 10px; font: inherit; font-size: 13px; border: 1px solid var(--dsw-alias-border-l2, #8884); border-radius: 8px; color: inherit; background: var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-1, transparent)); }
.dfl-btn:disabled { opacity: 0.5; cursor: default; }
.dfl-fontSearch:focus-visible, .dfl-select:focus-visible, .dfl-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #916200); outline-offset: 2px; }

.dfl-pickerRow {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.dfl-sizeRow {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dfl-sizeRow > .dfl-input {
  flex: 1 1 auto;
  min-width: 0;
}

.dfl-sizeRow > .dfl-btn {
  flex: none;
}

.dfl-select {
  flex: 1 1 160px;
  min-width: 0;
  font: inherit;
  font-size: 13px;
  padding: 6px 10px;
  border: 1px solid var(--dsw-alias-border-l2, #8884);
  border-radius: 8px;
  background: var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-1, transparent));
  color: var(--dsw-alias-label-primary, inherit);
  color-scheme: inherit;
}

.dfl-select:focus {
  outline: none;
  border-color: var(--dsw-alias-brand-primary, #916200);
}

.dfl-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dfl-fieldLabel {
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}

.dfl-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.dfl-btn {
  font: inherit;
  min-height: 34px;
  font-size: 12px;
  line-height: 18px;
  padding: 6px 12px;
  border: 1px solid var(--dsw-alias-border-l2, #8884);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1, transparent);
  color: inherit;
  white-space: nowrap;
  /* 让原生部件（下拉箭头、数字微调、滚动条）跟随主题明暗 */
  color-scheme: inherit;
  cursor: pointer;
}

.dfl-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, #8882);
}

.dfl-btnDanger {
  color: var(--dsw-alias-state-error-primary, #d94a4a);
}

/*
 * 主按钮刻意不做实心填充：--dsw-alias-brand-primary 是主题反转色
 * （亮色近黑、暗色近白），实心填充再配硬编码前景会在暗色下变成白底白字。
 * 这里改为「品牌色描边 + 品牌色文字」，两种主题下都自动可读。
 */
.dfl-btnPrimary {
  border-color: var(--dsw-alias-brand-primary, #916200);
  color: var(--dsw-alias-brand-primary, #916200);
  font-weight: 600;
}

.dfl-btnPrimary:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, #8882);
  filter: none;
}

.dfl-btnActive {
  border-color: var(--dsw-alias-brand-primary, #916200);
  color: var(--dsw-alias-brand-primary, #916200);
  font-weight: 600;
  box-shadow: inset 0 0 0 1px var(--dsw-alias-brand-primary, #916200);
}

.dfl-group {
  border: 1px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l1, #8883));
  border-radius: 12px;
  padding: 12px 16px;
}

.dfl-group > summary {
  flex-wrap: wrap;
  row-gap: 4px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}

.dfl-count {
  margin-left: auto;
  font-size: 11px;
  font-weight: 400;
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary, #757575));
}

.dfl-rows {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;
}

.dfl-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-top: 10px;
  border-top: 1px solid var(--dsw-alias-border-l4, #8882);
}

.dfl-row:first-of-type {
  padding-top: 0;
  border-top: none;
}

.dfl-compactPicker {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dfl-compactPicker > .dfl-input {
  flex: 1 1 auto;
  min-width: 0;
}

.dfl-compactPicker > .dfl-btn {
  flex: none;
}

.dfl-varEditorActions {
  display: flex;
  justify-content: flex-end;
}

.dfl-rowHead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 10px;
}

.dfl-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  font-size: 13px;
  cursor: pointer;
}

.dfl-label {
  color: var(--dsw-alias-label-primary, inherit);
}

.dfl-varName {
  font-family: var(--ds-font-family-code, ui-monospace, monospace);
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary, #757575);
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dfl-input {
  box-sizing: border-box;
  width: 100%;
  font: inherit;
  font-size: 13px;
  padding: 6px 10px;
  border: 1px solid var(--dsw-alias-border-l2, #8884);
  border-radius: 8px;
  background: var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-1, transparent));
  color: var(--dsw-alias-label-primary, inherit);
  color-scheme: inherit;
}

.dfl-input:focus {
  outline: none;
  border-color: var(--dsw-alias-brand-primary, #916200);
}

.dfl-hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary, #757575));
  word-break: break-word;
}

.dfl-error {
  color: var(--dsw-alias-state-error-primary, #d94a4a);
}

.dfl-ruleRow {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) minmax(0, 1fr) 32px;
  gap: 8px;
  align-items: center;
}

.dfl-export {
  box-sizing: border-box;
  width: 100%;
  min-height: 170px;
  font-family: var(--ds-font-family-code, ui-monospace, monospace);
  font-size: 12px;
  line-height: 1.6;
  padding: 10px;
  border: 1px solid var(--dsw-alias-border-l2, #8884);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1, transparent);
  color: var(--dsw-alias-label-secondary, #757575);
  color-scheme: inherit;
  resize: vertical;
}

@media (max-width: 480px) {
  .dfl-master, .dfl-catalog, .dfl-card { padding: 12px; }
  .dfl-group { padding: 10px 12px; }
}

/*
 * 暗色主题下让原生部件（下拉箭头、数字微调、滚动条）也按暗色渲染。
 * 核心一般会在 html 上设 color-scheme，这里再按暗色属性兜一层，
 * 避免宿主没设时出现「深色按钮里嵌一个亮色下拉箭头」。
 */
body[data-ds-dark-theme] .dfl-btn,
body[data-ds-dark-theme] .dfl-select,
body[data-ds-dark-theme] .dfl-input,
body[data-ds-dark-theme] .dfl-export {
  color-scheme: dark;
}
`;

		/**
 * dsh-code-pill — settings core（纯函数，无依赖）。
 *
 * 设置页的数据契约：六套配对深浅色预设、自定义色板、图标徽章开关、
 * 排版参数、导入导出。所有函数纯计算、无副作用，node 侧供测试与审计
 * 脚本导入（文件尾 module.exports）；浏览器侧由 scripts/build.mjs 把全文
 * 内联进 client factory，留在 factory 作用域（window 存在时不触发
 * exports 赋值）。
 *
 * 单一事实源（DESIGN.md §2.6）：色板数值只定义在本文件的 PRESETS，
 * styles.css 的默认色与 scripts/color-audit.mjs 都以这里为准——
 * 内置预设全部经 color-audit 审计（WCAG 2.x ≥ 4.5）；自定义色板允许
 * 低对比，由 CP_SETTINGS.audit 输出 pass/false 供设置页警告。
 *
 * 配置形状（version 1）：
 *   { version, preset, syntax, marker, toolPath, thinkRainbow, rowTint, displaySmooth, rowColors, fontScale, radius,
 *     padding, bgOpacity, blockTheme, light: {palette}, dark: {palette} }
 * light / dark 直接是 palette 对象（不再包一层 palette 键）。
 */

/** 调色键：6 个语法角色 + pill 底色基准 + 徽章实色对。 */
var PALETTE_KEYS = ['plain', 'kwc', 'kwd', 'str', 'com', 'num', 'bg', 'badgeBg', 'badgeText'];

/** 徽章开关：off 关闭 / label 文字徽章 / icon 图标徽章 / both 两者。 */
var MARKERS = ['off', 'label', 'icon', 'both'];

/** 代码块主题：host 沿用宿主 shiki / preset 由色板生成 shiki 变量。 */
var BLOCK_THEMES = ['host', 'preset'];

var CONFIG_KEYS = ['version', 'preset', 'syntax', 'marker', 'toolPath', 'sentenceFallback', 'thinkRainbow', 'rowTint', 'displaySmooth', 'rowColors', 'fontScale', 'radius', 'padding', 'bgOpacity', 'blockTheme', 'light', 'dark'];

/** 6 个独立语法角色（fn/typ/cst/prm 渲染层继承 plain，见 DESIGN.md §3）。 */
var ROLE_KEYS = ['plain', 'kwc', 'kwd', 'str', 'com', 'num'];

/**
 * 动作类别的唯一映射：以 data-variant / data-tool 判定，不解析本地化标题或参数。
 * 未知 MCP/插件工具用 tool 兜底；新工具不会因没进入宿主的五种 variant 而漏色。
 * tools 用空格分隔，供 CSS 生成与逐工具回归共用；具体示例同时供设置预览使用。
 */
var ROW_CATEGORIES = [
  { key: 'read', label: '读取', variants: 'read', tools: 'read read_image web_fetch cordis_package_inspect cordis_runtime_inspect cordis_inspect_list cordis_inspect_query cordis_inspect_self load_workspace_dependencies', title: '读取', description: '设置说明' },
  { key: 'search', label: '搜索', variants: 'search', tools: 'glob grep web_search lsp', title: '查找文件', description: 'src/**' },
  { key: 'write', label: '写入／编辑／交付', variants: 'write edit', tools: 'write edit present', title: '编辑', description: '路径与描述' },
  { key: 'run', label: '命令与终端', variants: 'bash code', tools: 'bash pwsh run_code job_list job_output job_kill terminal_open terminal_read terminal_list terminal_send terminal_signal terminal_close terminal_resize cordis_run cordis_stop cordis_undefine', title: '运行命令', description: '核对测试结果' },
  { key: 'think', label: '思考', variants: 'think', tools: '', title: '思考', description: '核对实现与验证范围' },
  { key: 'session', label: '会话与事件', variants: '', tools: 'session_search session_trace session_event_search session_event_read session_event_trace', title: '搜索会话', description: '2 条匹配' },
  { key: 'agent', label: '代理与编排', variants: '', tools: 'subagent subagent_fork list_agents list_subagent_models send_message interrupt_agent spawn_teammate wait_agent workflow ralph', title: '委派子代理', description: '核验回归覆盖' },
  { key: 'task', label: '任务与目标', variants: '', tools: 'todo_write create_goal get_goal update_goal team_task_create team_task_get team_task_update team_task_list', title: '更新任务清单', description: '核对当前进度' },
  { key: 'schedule', label: '定时与提醒', variants: '', tools: 'schedule_create schedule_list schedule_update schedule_delete', title: '创建提醒', description: '检查任务结果' },
  { key: 'skill', label: '技能', variants: '', tools: 'skill', title: '加载技能', description: 'engineering-delivery' },
  { key: 'ask', label: '提问与确认', variants: '', tools: 'ask_user_question exit_plan_mode', title: '提问', description: '确认实施范围' },
  { key: 'tool', label: '工具与上下文', variants: 'others', tools: 'tool_list tool_search tool_load cordis_define', title: '工具调用', description: 'MCP／插件工具、已添加工具提示' },
];
/** 类别色只给图标与动作名上色；失败/中断优先，描述保留宿主色。 */
var ROW_TINTS = {
  light: { read: '#2563b8', search: '#0e7a86', write: '#7b45b8', run: '#b0397f', think: '#6b6f9a', session: '#3c7185', agent: '#8852a8', task: '#6458a6', schedule: '#62668b', skill: '#476e8f', ask: '#8b4d7c', tool: '#536ba8', ok: '#1a7f37', warn: '#9a6700', err: '#c62828' },
  dark: { read: '#6ea8fe', search: '#4fc7cf', write: '#b894f0', run: '#ec8ac3', think: '#9aa0d6', session: '#7cbdd1', agent: '#d0a0ec', task: '#b3a5ef', schedule: '#a6aed1', skill: '#91b9db', ask: '#dba0ca', tool: '#9eb8ef', ok: '#4ecb7a', warn: '#e3a548', err: '#f26d6d' },
};
var ROW_KEYS = ROW_CATEGORIES.map(function (category) { return category.key; }).concat(['ok', 'warn', 'err']);
var ROW_LABELS = { ok: '完成状态', warn: '中断／警示', err: '失败' };
ROW_CATEGORIES.forEach(function (category) { ROW_LABELS[category.key] = category.label; });

/** 彩虹刷入的明度随主题：浅色背景用较深的色，深色背景用较亮的色。 */
var INK_LIGHTNESS = { light: '48%', dark: '66%' };

var HEX6 = /^#[0-9a-fA-F]{6}$/;

// ---------------------------------------------------------------------------
// 预设（唯一色源；内置预设全部通过 scripts/color-audit.mjs 审计 ≥ 4.5）
// ---------------------------------------------------------------------------

var PRESETS = [
  {
    id: 'amber',
    name: '琥珀经典',
    description: '琥珀正文，蓝紫语法色与柔和暖底。',
    light: {
      plain: '#916200', kwc: '#9c27b0', kwd: '#0451a5', str: '#8a1e1e',
      com: '#5d6973', num: '#0a7a52', bg: '#916200',
      badgeBg: '#f3e7c6', badgeText: '#6e4a00',
    },
    dark: {
      plain: '#e2bf70', kwc: '#c5a2cd', kwd: '#7aa7d4', str: '#ceaa83',
      com: '#8fa67e', num: '#6aab87', bg: '#e2bf70',
      badgeBg: '#463615', badgeText: '#e7c67e',
    },
  },
  {
    id: 'readable',
    name: '柔和阅读',
    description: '石板正文，低饱和语法色，适合长读。',
    light: {
      plain: '#365066', kwc: '#6f4b8c', kwd: '#2a5fa8', str: '#8b5550',
      com: '#525e69', num: '#3f6a0d', bg: '#365066',
      badgeBg: '#e4e9ef', badgeText: '#2e3d4d',
    },
    dark: {
      plain: '#c3ccd6', kwc: '#c39ad6', kwd: '#82a9dc', str: '#d9a679',
      com: '#97a88e', num: '#5fb392', bg: '#c3ccd6',
      badgeBg: '#2c3641', badgeText: '#ccd7e2',
    },
  },
  {
    id: 'cool',
    name: '冷调清晰',
    description: '青蓝正文，冷色语法信号与清爽底色。',
    light: {
      plain: '#0b4a63', kwc: '#7a4bb2', kwd: '#2a5fa8', str: '#96302f',
      com: '#5a6d78', num: '#3f6a0d', bg: '#0b4a63',
      badgeBg: '#dceef4', badgeText: '#0b4a61',
    },
    dark: {
      plain: '#7cc7de', kwc: '#b9a0e0', kwd: '#72a2d8', str: '#e0a58a',
      com: '#84a76d', num: '#55b196', bg: '#7cc7de',
      badgeBg: '#17323d', badgeText: '#8fd2e8',
    },
  },
  {
    id: 'editor',
    name: '编辑器经典',
    description: '接近 VS Code Light+ / Dark+ 的熟悉配色。',
    light: {
      plain: '#795e26', kwc: '#0000cc', kwd: '#000080', str: '#a13326',
      com: '#5d6973', num: '#0a7a52', bg: '#795e26',
      badgeBg: '#eee9dc', badgeText: '#54400f',
    },
    dark: {
      plain: '#dcdcaa', kwc: '#569cd6', kwd: '#4ec9b0', str: '#ce9178',
      com: '#74ab60', num: '#5da48f', bg: '#dcdcaa',
      badgeBg: '#33301f', badgeText: '#d6d2a8',
    },
  },
  {
    id: 'contrast',
    name: '高对比',
    description: '更高文字明暗差，语法角色更醒目。',
    light: {
      plain: '#1f1f1f', kwc: '#6d21b3', kwd: '#123f9e', str: '#8f1d1d',
      com: '#626262', num: '#3f6a0d', bg: '#1f1f1f',
      badgeBg: '#dcdcdc', badgeText: '#1a1a1a',
    },
    dark: {
      plain: '#f0f0f0', kwc: '#c78bf5', kwd: '#7db3f7', str: '#f49090',
      com: '#a3a3a3', num: '#3fd0a0', bg: '#f0f0f0',
      badgeBg: '#2e2e2e', badgeText: '#f0f0f0',
    },
  },
  {
    id: 'minimal',
    name: '素雅简约',
    description: '中性正文，更淡底色、小圆角与紧凑间距。',
    layout: { radius: 3, padding: 0.2, bgOpacity: 0.025 },
    light: {
      plain: '#333333', kwc: '#7d3c98', kwd: '#2a5fa8', str: '#8a1e1e',
      com: '#525e69', num: '#3f6a0d', bg: '#333333',
      badgeBg: '#ececee', badgeText: '#333333',
    },
    dark: {
      plain: '#d3d4d6', kwc: '#c1a3c7', kwd: '#88a8c6', str: '#cbb397',
      com: '#8fa67e', num: '#74ae8b', bg: '#d3d4d6',
      badgeBg: '#303134', badgeText: '#d3d4d6',
    },
  },
];

/** 初始化必须在 PRESETS 赋值后，custom 只作为配置状态，不作为内置预设。 */
var PRESET_IDS = PRESETS.map(function (p) { return p.id; });
var CONFIG_PRESETS = PRESET_IDS.concat(['custom']);
var PRESET_BY_ID = Object.create(null);
for (var i = 0; i < PRESETS.length; i++) PRESET_BY_ID[PRESETS[i].id] = PRESETS[i];

// ---------------------------------------------------------------------------
// 校验工具
// ---------------------------------------------------------------------------

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function assertHex(v, what) {
  if (typeof v !== 'string' || !HEX6.test(v)) {
    throw new Error('dsh-code-pill settings: ' + what + ' must be #rrggbb, got ' + JSON.stringify(v));
  }
  return v.toLowerCase();
}

function assertEnum(v, list, what) {
  if (list.indexOf(v) === -1) {
    throw new Error('dsh-code-pill settings: ' + what + ' must be one of ' + list.join('/') + ', got ' + JSON.stringify(v));
  }
  return v;
}

function assertNumber(v, min, max, what) {
  if (typeof v !== 'number' || !isFinite(v) || v < min || v > max) {
    throw new Error('dsh-code-pill settings: ' + what + ' must be a number in [' + min + ', ' + max + '], got ' + JSON.stringify(v));
  }
  return v;
}

function assertNoUnknownKeys(obj, allowed, what) {
  for (var k in obj) {
    if (allowed.indexOf(k) === -1) {
      throw new Error('dsh-code-pill settings: unknown key "' + k + '" in ' + what);
    }
  }
}

function copyPalette(p) {
  var out = {};
  for (var i = 0; i < PALETTE_KEYS.length; i++) out[PALETTE_KEYS[i]] = p[PALETTE_KEYS[i]];
  return out;
}

function copyRowTheme(p) {
  var out = {};
  for (var i = 0; i < ROW_KEYS.length; i++) out[ROW_KEYS[i]] = p[ROW_KEYS[i]];
  return out;
}

function copyRowColors(p) {
  return { light: copyRowTheme(p.light), dark: copyRowTheme(p.dark) };
}

/** 校验（可部分）行颜色：{ light?: {...}, dark?: {...} }；缺失键由 fallback 补齐。返回全新对象。 */
function normalizeRowColors(input, fallback) {
  var out = copyRowColors(fallback);
  if (input === undefined) return out;
  if (!isPlainObject(input)) {
    throw new Error('dsh-code-pill settings: rowColors must be an object, got ' + JSON.stringify(input));
  }
  assertNoUnknownKeys(input, ['light', 'dark'], 'rowColors');
  ['light', 'dark'].forEach(function (theme) {
    if (input[theme] === undefined) return;
    if (!isPlainObject(input[theme])) {
      throw new Error('dsh-code-pill settings: rowColors.' + theme + ' must be an object, got ' + JSON.stringify(input[theme]));
    }
    assertNoUnknownKeys(input[theme], ROW_KEYS, 'rowColors.' + theme);
    for (var i = 0; i < ROW_KEYS.length; i++) {
      var key = ROW_KEYS[i];
      if (input[theme][key] !== undefined) out[theme][key] = assertHex(input[theme][key], 'rowColors.' + theme + '.' + key);
    }
  });
  return out;
}

/** 校验（可部分）palette 对象；缺失键由 fallback 补齐。返回全新对象。 */
function normalizePalette(input, fallback, what) {
  var out = copyPalette(fallback);
  if (input === undefined) return out;
  if (!isPlainObject(input)) {
    throw new Error('dsh-code-pill settings: ' + what + ' must be an object, got ' + JSON.stringify(input));
  }
  assertNoUnknownKeys(input, PALETTE_KEYS, what);
  for (var i = 0; i < PALETTE_KEYS.length; i++) {
    var key = PALETTE_KEYS[i];
    if (input[key] !== undefined) out[key] = assertHex(input[key], what + '.' + key);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 颜色数学（WCAG 2.x；audit 与脚本共用同一套定义）
// ---------------------------------------------------------------------------

function hexToRgb(hex) {
  var h = hex.replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error('bad hex: ' + hex);
  return [0, 2, 4].map(function (i) { return parseInt(h.slice(i, i + 2), 16); });
}

function toLinear(c8) {
  var c = c8 / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG 2.x 相对亮度，0..1。 */
function luminance(rgb) {
  var r = toLinear(rgb[0]); var g = toLinear(rgb[1]); var b = toLinear(rgb[2]);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 对比度。 */
function contrast(hexA, hexB) {
  var la = luminance(hexToRgb(hexA));
  var lb = luminance(hexToRgb(hexB));
  var hi = Math.max(la, lb); var lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/** alpha 合成到不透明底，返回 8-bit rgb 数组。 */
function composite(hexFg, alpha, hexBg) {
  var fg = hexToRgb(hexFg); var bg = hexToRgb(hexBg);
  return fg.map(function (c, i) {
    return Math.min(255, Math.max(0, Math.round(c * alpha + bg[i] * (1 - alpha))));
  });
}

function rgbToHex(rgb) {
  return '#' + rgb.map(function (c) {
    return Math.min(255, Math.max(0, Math.round(c))).toString(16).padStart(2, '0');
  }).join('');
}

/** 合成结果直接取 hex（audit 的 pill 背景口径）。 */
function compositeRgbHex(hexFg, alpha, hexBg) {
  return rgbToHex(composite(hexFg, alpha, hexBg));
}

/** rgba() CSS 值；alpha 保留原值（最多 4 位小数，与 slider step 0.005 一致），
 *  不做两位四舍五入——css 输出与审计合成必须用同一 alpha。 */
function rgbaCss(hex, alpha) {
  var rgb = hexToRgb(hex);
  var a = Math.round(alpha * 10000) / 10000;
  return 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + a + ')';
}

// ---------------------------------------------------------------------------
// 配置 API
// ---------------------------------------------------------------------------

/**
 * 默认配置：amber 预设 + 默认排版参数。
 * 每次调用返回全新对象（palette 深拷贝，不与 PRESETS 共享引用）。
 */
function defaults() {
  var base = PRESET_BY_ID.amber;
  return {
    version: 1,
    preset: 'amber',
    syntax: true,
    marker: 'label',
    toolPath: true,
    sentenceFallback: true,
    thinkRainbow: false,
    rowTint: false,
    displaySmooth: false,
    rowColors: copyRowColors(ROW_TINTS),
    fontScale: 0.94,
    radius: 4,
    padding: 0.25,
    bgOpacity: 0.06,
    blockTheme: 'host',
    light: copyPalette(base.light),
    dark: copyPalette(base.dark),
  };
}

/**
 * 严格校验输入并返回完整的新配置。规则：未知键 / version≠1 /
 * 非法枚举 / 越界数值 / 非 #rrggbb 颜色一律抛 Error，不静默接受；
 * 缺失的合法字段从默认补齐。
 */
function normalize(input) {
  if (input === undefined) return defaults();
  if (input === null) {
    throw new Error('dsh-code-pill settings: config must be an object with explicit version, got null');
  }
  if (!isPlainObject(input)) {
    throw new Error('dsh-code-pill settings: config must be an object, got ' + JSON.stringify(input));
  }
  assertNoUnknownKeys(input, CONFIG_KEYS, 'config');

  var out = defaults();

  // 导入/持久化的配置必须显式声明 version，避免 {} / null 被当成有效配置。
  if (input.version === undefined) {
    throw new Error('dsh-code-pill settings: missing required "version" field');
  }
  if (input.version !== 1) {
    throw new Error('dsh-code-pill settings: unsupported version ' + JSON.stringify(input.version));
  }
  out.version = 1;

  // preset 先定型：缺失的 palette 字段从「所选 preset」补齐而非一律 amber；
  // 'custom'（用户在 UI 改过色/排版）以 amber 为 fallback，但实际配置里
  // light/dark 总是携带全量色板。
  if (input.preset !== undefined) {
    if (typeof input.preset !== 'string' || CONFIG_PRESETS.indexOf(input.preset) === -1) {
      throw new Error('dsh-code-pill settings: unknown preset ' + JSON.stringify(input.preset));
    }
    out.preset = input.preset;
    var base = PRESET_BY_ID[input.preset] || PRESET_BY_ID.amber;
    out.light = copyPalette(base.light);
    out.dark = copyPalette(base.dark);
    Object.assign(out, base.layout || {});
  }
  if (input.syntax !== undefined) {
    if (typeof input.syntax !== 'boolean') throw new Error('dsh-code-pill settings: syntax must be boolean');
    out.syntax = input.syntax;
  }
  if (input.marker !== undefined) out.marker = assertEnum(input.marker, MARKERS, 'marker');
  if (input.toolPath !== undefined) {
    if (typeof input.toolPath !== 'boolean') throw new Error('dsh-code-pill settings: toolPath must be boolean');
    out.toolPath = input.toolPath;
  }
  if (input.sentenceFallback !== undefined) {
    if (typeof input.sentenceFallback !== 'boolean') throw new Error('dsh-code-pill settings: sentenceFallback must be boolean');
    out.sentenceFallback = input.sentenceFallback;
  }
  if (input.thinkRainbow !== undefined) {
    if (typeof input.thinkRainbow !== 'boolean') throw new Error('dsh-code-pill settings: thinkRainbow must be boolean');
    out.thinkRainbow = input.thinkRainbow;
  }
  if (input.rowTint !== undefined) {
    if (typeof input.rowTint !== 'boolean') throw new Error('dsh-code-pill settings: rowTint must be boolean');
    out.rowTint = input.rowTint;
  }
  if (input.displaySmooth !== undefined) {
    if (typeof input.displaySmooth !== 'boolean') throw new Error('dsh-code-pill settings: displaySmooth must be boolean');
    out.displaySmooth = input.displaySmooth;
  }
  if (input.rowColors !== undefined) out.rowColors = normalizeRowColors(input.rowColors, out.rowColors);
  if (input.blockTheme !== undefined) out.blockTheme = assertEnum(input.blockTheme, BLOCK_THEMES, 'blockTheme');
  if (input.fontScale !== undefined) out.fontScale = assertNumber(input.fontScale, 0.8, 1.1, 'fontScale');
  if (input.radius !== undefined) out.radius = assertNumber(input.radius, 0, 10, 'radius');
  if (input.padding !== undefined) out.padding = assertNumber(input.padding, 0, 0.6, 'padding');
  if (input.bgOpacity !== undefined) out.bgOpacity = assertNumber(input.bgOpacity, 0, 0.2, 'bgOpacity');
  if (input.light !== undefined) out.light = normalizePalette(input.light, out.light, 'light');
  if (input.dark !== undefined) out.dark = normalizePalette(input.dark, out.dark, 'dark');
  return out;
}

/** 完整默认配置换成指定预设的配色；非法 id 抛 Error。 */
function presetConfig(id) {
  var preset = PRESET_BY_ID[id];
  if (preset === undefined) {
    throw new Error('dsh-code-pill settings: unknown preset ' + JSON.stringify(id));
  }
  var out = defaults();
  out.preset = id;
  out.light = copyPalette(preset.light);
  out.dark = copyPalette(preset.dark);
  Object.assign(out, preset.layout || {});
  return out;
}

// ---------------------------------------------------------------------------
// CSS 生成
// ---------------------------------------------------------------------------

/** 由 palette 推导 shiki 代码块变量（blockTheme = 'preset' 时）。 */
function shikiVars(p) {
  return [
    ['--shiki-foreground', p.plain],
    ['--shiki-token-constant', p.kwd],
    ['--shiki-token-string', p.str],
    ['--shiki-token-string-expression', p.str],
    ['--shiki-token-comment', p.com],
    ['--shiki-token-keyword', p.kwc],
    ['--shiki-token-parameter', p.kwd],
    ['--shiki-token-function', p.plain],
    ['--shiki-token-punctuation', p.plain],
    ['--shiki-token-link', p.kwc],
  ];
}

/** 单个主题的变量声明行（不含选择器与花括号）。 */
function themeDeclarations(cfg, palette, theme) {
  var lines = [];
  for (var i = 0; i < ROLE_KEYS.length; i++) {
    var role = ROLE_KEYS[i];
    lines.push('  --dshcp-' + role + ': ' + palette[role] + ';');
  }
  lines.push('  --dshcp-fn: var(--dshcp-plain);');
  lines.push('  --dshcp-typ: var(--dshcp-plain);');
  lines.push('  --dshcp-cst: var(--dshcp-plain);');
  lines.push('  --dshcp-prm: var(--dshcp-plain);');
  lines.push('  --dshcp-bg: ' + rgbaCss(palette.bg, cfg.bgOpacity) + ';');
  // 句子级降级文字色：整句被并进 code 时的正文色，跟随宿主正文令牌而非语法色板。
  lines.push('  --dshcp-sentence-color: var(--dsw-alias-label-primary, inherit);');
  lines.push('  --dshcp-badge-bg: ' + palette.badgeBg + ';');
  lines.push('  --dshcp-badge-text: ' + palette.badgeText + ';');
  lines.push('  --dshcp-font-scale: ' + cfg.fontScale + 'em;');
  lines.push('  --dshcp-radius: ' + cfg.radius + 'px;');
  lines.push('  --dshcp-padding: ' + cfg.padding + 'em;');
  if (theme !== undefined) {
    lines.push('  --dshcp-ink-l: ' + INK_LIGHTNESS[theme] + ';');
    ROW_KEYS.forEach(function (kind) { lines.push('  --dshcp-row-' + kind + ': ' + cfg.rowColors[theme][kind] + ';'); });
  }
  if (cfg.blockTheme === 'preset') {
    var sv = shikiVars(palette);
    for (var j = 0; j < sv.length; j++) lines.push('  ' + sv[j][0] + ': ' + sv[j][1] + ';');
  }
  return lines;
}

/**
 * 生成 CSS 变量规则：默认两段（selector 的亮色段 + 深色主题的暗色段）。
 * selector 省略时为 'html:root'，暗色段落在 'html body[data-ds-dark-theme]'；
 * 自定义 selector 时暗色段为其内层 body[data-ds-dark-theme] 作用域。
 */
function css(config, selector) {
  var cfg = normalize(config);
  var lightSel = (selector === undefined || selector === null) ? 'html:root' : String(selector);
  var darkSel = lightSel === 'html:root'
    ? 'html body[data-ds-dark-theme]'
    : lightSel + ' body[data-ds-dark-theme]';
  return lightSel + ' {\n' + themeDeclarations(cfg, cfg.light, 'light').join('\n') + '\n}\n'
    + darkSel + ' {\n' + themeDeclarations(cfg, cfg.dark, 'dark').join('\n') + '\n}';
}

/** React style 对象形式的自定义属性（隔离预览用，var() 全部解析为实色）。 */
function previewStyle(config, theme) {
  var cfg = normalize(config);
  if (theme !== 'light' && theme !== 'dark') {
    throw new Error('dsh-code-pill settings: theme must be light/dark, got ' + JSON.stringify(theme));
  }
  var p = cfg[theme];
  var out = {};
  for (var i = 0; i < ROLE_KEYS.length; i++) out['--dshcp-' + ROLE_KEYS[i]] = p[ROLE_KEYS[i]];
  out['--dshcp-fn'] = p.plain;
  out['--dshcp-typ'] = p.plain;
  out['--dshcp-cst'] = p.plain;
  out['--dshcp-prm'] = p.plain;
  out['--dshcp-bg'] = rgbaCss(p.bg, cfg.bgOpacity);
  out['--dshcp-sentence-color'] = 'var(--dsw-alias-label-primary, inherit)';
  out['--dshcp-badge-bg'] = p.badgeBg;
  out['--dshcp-badge-text'] = p.badgeText;
  out['--dshcp-font-scale'] = cfg.fontScale + 'em';
  out['--dshcp-radius'] = cfg.radius + 'px';
  out['--dshcp-padding'] = cfg.padding + 'em';
  if (cfg.blockTheme === 'preset') {
    var sv = shikiVars(p);
    for (var j = 0; j < sv.length; j++) out[sv[j][0]] = sv[j][1];
  }
  return out;
}

// ---------------------------------------------------------------------------
// 对比度审计
// ---------------------------------------------------------------------------

var AA_NORMAL = 4.5;

/**
 * 对比度审计：6 个语法角色分别对 pageBg 与 pill 合成背景
 * （palette.bg @ bgOpacity 叠到 pageBg）取最差值；badge 对按实色口径
 * （badgeText vs badgeBg，与 css 的 --dshcp-badge-* 一致）。
 * 返回 [{ role, ratio, pass, ratioPage, ratioPill }]，ratio = min 为完整精度浮点。
 */
function audit(config, theme, pageBg) {
  var cfg = normalize(config);
  if (theme !== 'light' && theme !== 'dark') {
    throw new Error('dsh-code-pill settings: theme must be light/dark, got ' + JSON.stringify(theme));
  }
  assertHex(pageBg, 'pageBg');
  var p = cfg[theme];
  var pillHex = compositeRgbHex(p.bg, cfg.bgOpacity, pageBg);
  var out = [];
  for (var i = 0; i < ROLE_KEYS.length; i++) {
    var role = ROLE_KEYS[i];
    var ratioPage = contrast(p[role], pageBg);
    var ratioPill = contrast(p[role], pillHex);
    var ratio = Math.min(ratioPage, ratioPill);
    out.push({ role: role, ratio: ratio, pass: ratio >= AA_NORMAL, ratioPage: ratioPage, ratioPill: ratioPill });
  }
  var badgeRatio = contrast(p.badgeText, p.badgeBg);
  out.push({ role: 'badge', ratio: badgeRatio, pass: badgeRatio >= AA_NORMAL });
  return out;
}

// ---------------------------------------------------------------------------
// 导入 / 导出
// ---------------------------------------------------------------------------

/** 导入：JSON.parse + normalize（格式非法抛 Error）。 */
function parse(text) {
  return normalize(JSON.parse(text));
}

/** 导出：先 normalize 校验（非法配置抛 Error），紧凑 JSON。 */
function stringify(config) {
  return JSON.stringify(normalize(config));
}

var CP_SETTINGS = {
  PRESETS: PRESETS,
  PALETTE_KEYS: PALETTE_KEYS,
  ROLE_KEYS: ROLE_KEYS,
  ROW_TINTS: ROW_TINTS,
  ROW_KEYS: ROW_KEYS,
  ROW_CATEGORIES: ROW_CATEGORIES,
  ROW_LABELS: ROW_LABELS,
  MARKERS: MARKERS,
  BLOCK_THEMES: BLOCK_THEMES,
  AA_NORMAL: AA_NORMAL,
  defaults: defaults,
  normalize: normalize,
  presetConfig: presetConfig,
  css: css,
  previewStyle: previewStyle,
  audit: audit,
  parse: parse,
  stringify: stringify,
  // 颜色数学暴露给审计脚本复用（同一实现，避免双源漂移）。
  hexToRgb: hexToRgb,
  luminance: luminance,
  contrast: contrast,
  composite: composite,
  compositeRgbHex: compositeRgbHex,
  rgbaCss: rgbaCss,
};

if (typeof module !== 'undefined' && module.exports !== undefined && typeof window === 'undefined') {
  module.exports = { CP_SETTINGS };
}


		/* Client-only font inspection. No family-name heuristics or bundled font files. */
var CP_FONT_CATALOG = (function () {
  var LATIN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  var ASCII = Array.from({ length: 95 }, function (_, i) { return String.fromCharCode(32 + i); }).join('');
  var HAN = '中文字体阅读界面代码测试汉語繁體國學書體';
  var FILTERS = [
    { id: 'all', label: '全部字体' },
    { id: 'latin', label: '英文 / 拉丁字母' },
    { id: 'han', label: '中文 / 汉字（抽样）' },
    { id: 'mono', label: '等宽（拉丁字符）' },
    { id: 'unknown', label: '未完整识别' }
  ];
  function unknown() { return { latin: null, han: null, mono: null }; }
  function inspect(buffer) {
    try {
      var view = new DataView(buffer);
      function check(offset, length, end) {
        if (offset < 0 || length < 0 || offset + length > (end === undefined ? view.byteLength : end)) throw Error('Invalid font table');
      }
      function u16(p) { check(p, 2); return view.getUint16(p); }
      function u32(p) { check(p, 4); return view.getUint32(p); }
      check(0, 12);
      var signature = u32(0);
      if ([0x00010000, 0x4f54544f, 0x74727565].indexOf(signature) < 0) return unknown();
      var count = u16(4), tables = Object.create(null);
      check(12, count * 16);
      for (var i = 0; i < count; i++) {
        var p = 12 + i * 16, tag = '';
        for (var j = 0; j < 4; j++) tag += String.fromCharCode(view.getUint8(p + j));
        var offset = u32(p + 8), length = u32(p + 12);
        check(offset, length);
        if (tables[tag]) throw Error('Duplicate font table');
        tables[tag] = { start: offset, end: offset + length };
      }
      var cmap = tables.cmap, mapping = null;
      if (cmap) {
        check(cmap.start, 4, cmap.end);
        var records = u16(cmap.start + 2), candidates = [];
        check(cmap.start + 4, records * 8, cmap.end);
        for (i = 0; i < records; i++) {
          p = cmap.start + 4 + i * 8;
          var platform = u16(p), encoding = u16(p + 2);
          if (!(platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10)))) continue;
          var sub = cmap.start + u32(p + 4);
          check(sub, 2, cmap.end);
          var format = u16(sub);
          if (format === 4 || format === 12) candidates.push({ start: sub, format: format });
        }
        candidates.sort(function (a, b) { return b.format - a.format; });
        if (candidates.length) {
          var selected = candidates[0], start = selected.start;
          if (selected.format === 12) {
            check(start, 16, cmap.end);
            var end = start + u32(start + 4), groups = u32(start + 12);
            check(start, end - start, cmap.end); check(start + 16, groups * 12, end);
            var previous = -1;
            for (var g = 0; g < groups; g++) {
              var gp = start + 16 + g * 12, low = u32(gp), high = u32(gp + 4);
              if (low > high || high > 0x10ffff || low <= previous) throw Error('Invalid cmap groups');
              previous = high;
            }
            mapping = function (code) {
              var lo = 0, hi = groups - 1;
              while (lo <= hi) {
                var mid = (lo + hi) >>> 1, at = start + 16 + mid * 12;
                var first = u32(at), last = u32(at + 4);
                if (code < first) hi = mid - 1;
                else if (code > last) lo = mid + 1;
                else return u32(at + 8) + code - first;
              }
              return 0;
            };
          } else {
            check(start, 16, cmap.end);
            end = start + u16(start + 2);
            var segments = u16(start + 6) / 2;
            if (!Number.isInteger(segments) || !segments) throw Error('Invalid segments');
            check(start, end - start, cmap.end); check(start + 14, segments * 8 + 2, end);
            previous = -1;
            for (var seg = 0; seg < segments; seg++) {
              low = u16(start + 16 + segments * 2 + seg * 2); high = u16(start + 14 + seg * 2);
              if (low > high || low <= previous) throw Error('Invalid cmap segments');
              previous = high;
            }
            mapping = function (code) {
              var lo = 0, hi = segments - 1;
              while (lo <= hi) {
                var mid = (lo + hi) >>> 1;
                if (u16(start + 14 + mid * 2) < code) lo = mid + 1; else hi = mid - 1;
              }
              if (lo >= segments) return 0;
              var first = u16(start + 16 + segments * 2 + lo * 2);
              if (code < first) return 0;
              var delta = u16(start + 16 + segments * 4 + lo * 2);
              var at = start + 16 + segments * 6 + lo * 2, range = u16(at);
              if (!range) return (code + delta) & 65535;
              var glyphAt = at + range + (code - first) * 2;
              if (glyphAt < start + 16 + segments * 8) throw Error('Invalid glyph offset');
              check(glyphAt, 2, end);
              var glyph = u16(glyphAt);
              return glyph ? (glyph + delta) & 65535 : 0;
            };
          }
        }
      }
      var result = unknown();
      function glyphs(text) { return Array.from(text).map(function (char) { return mapping(char.codePointAt(0)); }); }
      if (mapping) {
        var maxp = tables.maxp, glyphCount = null;
        if (maxp) { check(maxp.start, 6, maxp.end); glyphCount = u16(maxp.start + 4); }
        if (glyphCount === null || !glyphCount) return unknown();
        function valid(glyph) {
          if (glyph >= glyphCount) throw Error('Invalid glyph index');
          return glyph > 0;
        }
        var latin = glyphs(LATIN);
        result.latin = latin.every(valid);
        result.han = glyphs(HAN).every(valid);
        var hhea = tables.hhea, hmtx = tables.hmtx;
        if (result.latin && glyphCount !== null && hhea && hmtx) {
          check(hhea.start, 36, hhea.end);
          var metrics = u16(hhea.start + 34);
          if (!metrics || metrics > glyphCount) throw Error('Invalid metrics');
          check(hmtx.start, metrics * 4 + (glyphCount - metrics) * 2, hmtx.end);
          var ascii = glyphs(ASCII);
          if (ascii.every(valid)) {
            var widths = ascii.map(function (glyph) { return u16(hmtx.start + Math.min(glyph, metrics - 1) * 4); });
            result.mono = widths[0] > 0 && widths.every(function (width) { return width === widths[0]; });
          } else result.mono = false;
        }
      }
      return result;
    } catch (error) { return unknown(); }
  }
  function filter(entries, category, search) {
    var query = String(search || '').trim().toLocaleLowerCase();
    return entries.filter(function (entry) {
      var match = category === 'all' || !category || (category === 'unknown'
        ? entry.latin === null || entry.han === null || entry.mono === null
        : entry[category] === true);
      return match && entry.family.toLocaleLowerCase().indexOf(query) !== -1;
    });
  }
  async function inspectBlob(blob) {
    // FontData.blob() is specified to return a standalone SFNT face. Unsupported
    // containers remain unknown; never merge unrelated faces from a collection.
    var header = new DataView(await blob.slice(0, 12).arrayBuffer());
    if (header.byteLength < 12) return unknown();
    var signature = header.getUint32(0), count = header.getUint16(4);
    if ([0x00010000, 0x4f54544f, 0x74727565].indexOf(signature) < 0 || count > 4096) return unknown();
    var bytes = await blob.slice(12, 12 + count * 16).arrayBuffer();
    if (bytes.byteLength !== count * 16) return unknown();
    var directory = new DataView(bytes), wanted = ['cmap', 'maxp', 'hhea', 'hmtx'], selected = [], total = 12, seen = new Set();
    for (var i = 0; i < count; i++) {
      var p = i * 16, tag = '';
      for (var j = 0; j < 4; j++) tag += String.fromCharCode(directory.getUint8(p + j));
      if (seen.has(tag)) return unknown();
      seen.add(tag);
      if (wanted.indexOf(tag) < 0) continue;
      var offset = directory.getUint32(p + 8), length = directory.getUint32(p + 12);
      if (offset + length > blob.size || length > 4 * 1024 * 1024) return unknown();
      selected.push({ tag: tag, offset: offset, length: length }); total += length + 16;
    }
    var compact = new ArrayBuffer(total), view = new DataView(compact);
    view.setUint32(0, signature); view.setUint16(4, selected.length);
    var cursor = 12 + selected.length * 16;
    for (i = 0; i < selected.length; i++) {
      var item = selected[i]; p = 12 + i * 16;
      for (j = 0; j < 4; j++) view.setUint8(p + j, item.tag.charCodeAt(j));
      view.setUint32(p + 8, cursor); view.setUint32(p + 12, item.length);
      var table = await blob.slice(item.offset, item.offset + item.length).arrayBuffer();
      if (table.byteLength !== item.length) return unknown();
      new Uint8Array(compact, cursor, item.length).set(new Uint8Array(table)); cursor += item.length;
    }
    return inspect(compact);
  }
  async function enumerate(faces, options) {
    options = options || {};
    var families = new Map();
    (faces || []).forEach(function (face) {
      if (!face || typeof face.family !== 'string' || !face.family.trim()) return;
      if (!families.has(face.family)) families.set(face.family, []);
      families.get(face.family).push(face);
    });
    var entries = [], done = 0;
    // Sequential reads keep large CJK font buffers out of memory after each face.
    for (var pair of families) {
      if (options.cancelled && options.cancelled()) return null;
      var capability = unknown(), evidence = [];
      for (var face of pair[1]) {
        if (options.cancelled && options.cancelled()) return null;
        var found = unknown();
        try { if (typeof face.blob === 'function') found = await inspectBlob(await face.blob()); }
        catch (error) { /* Listed family remains available with unknown capabilities. */ }
        evidence.push(found);
      }
      ['latin', 'han', 'mono'].forEach(function (key) {
        if (evidence.every(function (face) { return face[key] === true; })) capability[key] = true;
        else if (evidence.every(function (face) { return face[key] === false; })) capability[key] = false;
      });
      entries.push(Object.assign({ family: pair[0], faces: evidence.length }, capability));
      done++;
      if (options.onProgress) options.onProgress(done, families.size);
    }
    return entries.sort(function (a, b) { return a.family.localeCompare(b.family); });
  }
  return { inspect: inspect, inspectBlob: inspectBlob, filter: filter, enumerate: enumerate, FILTERS: FILTERS, LATIN: LATIN, HAN: HAN, ASCII: ASCII };
})();
if (typeof module !== 'undefined' && module.exports) module.exports.CP_FONT_CATALOG = CP_FONT_CATALOG;

var CP_FONTS = (function () {
		var PLUGIN_ID = "dsh-code-pill-fonts";
		var STORAGE_KEY = "dsh-code-pill.fonts.v1";

		// ── 部位槽位（高级用；变量名取自核心实际使用的排版令牌）──────────────────

		/** 角色级：决定整块 UI 的默认字体。 */
		var ROLE_SLOTS = [
			{ name: "--dsh-font-family-text", label: "界面与会话正文", hint: "整个 UI 的默认字体（核心 --dsw-font-family 由它派生）" },
			{ name: "--dsh-font-family-code", label: "代码与工具输出", hint: "代码块、行内代码、工具输出的等宽字体" },
			{ name: "--dsh-font-family-terminal", label: "侧栏终端", hint: "侧边栏终端单元格字体" },
			{ name: "--dsw-font-family-brand", label: "品牌字样", hint: "品牌标题类文本" },
			{ name: "--dsw-font-mono", label: "第三方等宽兜底", hint: "插件里写 var(--dsw-font-mono) 的位置" },
		];

		/** 字号档位：核心每个档位都有独立 font-family 令牌。 */
		var SIZE_SLOTS = [
			{ name: "--dsw-font-xxxs-11-font-family", label: "11px 微字" },
			{ name: "--dsw-font-xxxs-strong-11-font-family", label: "11px 微字 · 加粗" },
			{ name: "--dsw-font-xxs-12-font-family", label: "12px 次要" },
			{ name: "--dsw-font-xxs-strong-12-font-family", label: "12px 次要 · 加粗" },
			{ name: "--dsw-font-xs-13-font-family", label: "13px 常规" },
			{ name: "--dsw-font-xs-strong-13-font-family", label: "13px 常规 · 加粗" },
			{ name: "--dsw-font-s-14-font-family", label: "14px 小正文" },
			{ name: "--dsw-font-s-strong-14-font-family", label: "14px 小正文 · 加粗" },
			{ name: "--dsw-font-base-16-font-family", label: "16px 正文" },
			{ name: "--dsw-font-base-strong-16-font-family", label: "16px 正文 · 加粗" },
			{ name: "--dsw-font-m-18-font-family", label: "18px 小标题" },
			{ name: "--dsw-font-l-20-font-family", label: "20px 标题" },
			{ name: "--dsw-font-xl-24-font-family", label: "24px 大标题" },
		];

		/** Markdown：会话内容的逐级字体。 */
		var MARKDOWN_SLOTS = [
			{ name: "--dsw-font-markdown-base-font-family", label: "正文" },
			{ name: "--dsw-font-markdown-base-strong-font-family", label: "正文 · 加粗" },
			{ name: "--dsw-font-markdown-base-italic-font-family", label: "正文 · 斜体" },
			{ name: "--dsw-font-markdown-base-strong-italic-font-family", label: "正文 · 粗斜体" },
			{ name: "--dsw-font-markdown-small-font-family", label: "小字" },
			{ name: "--dsw-font-markdown-small-strong-font-family", label: "小字 · 加粗" },
			{ name: "--dsw-font-markdown-small-italic-font-family", label: "小字 · 斜体" },
			{ name: "--dsw-font-markdown-small-strong-italic-font-family", label: "小字 · 粗斜体" },
			{ name: "--dsw-font-markdown-h1-font-family", label: "一级标题" },
			{ name: "--dsw-font-markdown-h2-font-family", label: "二级标题" },
			{ name: "--dsw-font-markdown-h3-font-family", label: "三级标题" },
			{ name: "--dsw-font-markdown-h4-font-family", label: "四级标题" },
			{ name: "--dsw-font-markdown-code-font-family", label: "行内代码" },
			{ name: "--dsw-font-markdown-code-block-font-family", label: "代码块" },
			{ name: "--dsw-font-markdown-code-block-small-font-family", label: "小号代码块" },
			{ name: "--dsw-font-markdown-table-font-family", label: "表格" },
			{ name: "--dsw-font-markdown-table-head-font-family", label: "表头" },
		];

		/** 可选的界面缩放百分比。 */
		var UI_SCALES = [100, 110, 120, 130, 140];

		/** 会话正文字号允许范围（与核心 ui-theme 的 10–22 对齐）。 */
		var CONTENT_SIZE_MIN = 10;
		var CONTENT_SIZE_MAX = 22;
		/** 核心默认的会话正文字号（px）。 */
		var FONT_CONTENT_DEFAULT = 14;

		/** CSS 通用族关键字与继承关键字，不能加引号。 */
		var GENERIC = new Set([
			"serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui",
			"ui-serif", "ui-sans-serif", "ui-monospace", "ui-rounded", "emoji", "math",
			"fangsong", "-apple-system", "blinkmacsystemfont",
			"inherit", "initial", "unset", "revert", "revert-layer",
		]);

		// ── 状态 ────────────────────────────────────────────────────────────

		function normalizeState(raw) {
			var source = raw !== null && typeof raw === "object" ? raw : {};
            var vars = {};
            ROLE_SLOTS.concat(SIZE_SLOTS, MARKDOWN_SLOTS).forEach(function (slot) {
                var entry = source.vars && source.vars[slot.name];
                if (entry && typeof entry === 'object') vars[slot.name] = { on: entry.on === true, stack: typeof entry.stack === 'string' ? entry.stack : '' };
            });
			return {
				master: source.master === undefined ? true : source.master === true,
				uiScale: typeof source.uiScale === "number" && isFinite(source.uiScale) && source.uiScale >= 80 && source.uiScale <= 160 ? source.uiScale : 100,
				contentSize: typeof source.contentSize === "string" ? source.contentSize : "",
				globalFamily: typeof source.globalFamily === "string" ? source.globalFamily : "",
				globalMono: typeof source.globalMono === "string" ? source.globalMono : "",
				vars: vars,
				rules: Array.isArray(source.rules) ? source.rules.filter(function (rule) { return rule && typeof rule === 'object'; }).map(function (rule, index) { return { id: 'r' + index, on: rule.on === true, selector: typeof rule.selector === 'string' ? rule.selector : '', stack: typeof rule.stack === 'string' ? rule.stack : '' }; }) : [],
			};
		}

		/** 读取持久化状态（损坏或缺失时回退为默认状态并反馈）。
		 *  错误随结果一起返回，不写模块级共享变量——避免多个 store 实例互相覆盖。 */
		function loadState() {
			try {
				var raw = window.localStorage.getItem(STORAGE_KEY);
				if (raw === null) raw = window.localStorage.getItem("dsh-font-lab/v1");
				if (raw === null) return { state: normalizeState(null), error: "" };
				return { state: normalizeState(JSON.parse(raw)), error: "" };
			} catch (error) {
				return { state: normalizeState(null), error: '字体配置无法读取，当前使用默认值：' + error.message };
			}
		}

		// ── 纯函数 ──────────────────────────────────────────────────────────

		/** 按顶层逗号切分：括号内与引号内的逗号属于同一个值（var(--x, sans-serif)）。 */
		function splitTopLevel(input) {
			var parts = [];
			var current = "";
			var depth = 0;
			var quote = "";
			for (var i = 0; i < input.length; i += 1) {
				var ch = input.charAt(i);
				if (quote !== "") {
					current += ch;
					if (ch === quote) quote = "";
					continue;
				}
				if (ch === '"' || ch === "'") {
					quote = ch;
					current += ch;
					continue;
				}
				if (ch === "(") depth += 1;
				else if (ch === ")") depth = depth > 0 ? depth - 1 : 0;
				if (ch === "," && depth === 0) {
					parts.push(current);
					current = "";
					continue;
				}
				current += ch;
			}
			parts.push(current);
			return parts;
		}

		/** 把一个逗号分隔的字体输入规范成安全的 CSS font-family 列表。 */
		function normalizeStack(input) {
			var source = String(input === undefined || input === null ? "" : input);
            if (/[<>{};\n\r\\]|\/\*|\*\//.test(source)) return '';
			return splitTopLevel(source)
				.map(function (raw) { return raw.trim(); })
				.filter(function (raw) { return raw !== ""; })
				.map(function (raw) {
					// var()/env() 之类函数值与已加引号的族名原样保留（只清理结构性字符）。
					if (/^(var|env)\(/i.test(raw) || raw.charAt(0) === '"' || raw.charAt(0) === "'") {
						return raw.replace(/[<>{};]/g, "").trim();
					}
					var bare = raw.replace(/["'<>{};]/g, "").replace(/\s+/g, " ").trim();
					if (bare === "") return "";
					return GENERIC.has(bare.toLowerCase()) ? bare : '"' + bare + '"';
				})
				.filter(function (raw) { return raw !== ""; })
				.join(", ");
		}

		/** 选择器只做结构性清理：去掉会截断规则块的字符。 */
		function normalizeSelector(input) {
            var value = String(input === undefined || input === null ? '' : input).trim();
            if (/[{};@\\\n\r]|\/\*|\*\//.test(value)) return '';
            if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
                try { document.querySelector(value); } catch (error) { return ''; }
            }
            return value;
		}

		/**
		 * 由状态生成注入用的 CSS 文本。
		 *
		 * 顺序即优先级：先写全局基座（界面/代码/终端），再逐条写高级槽位——同名变量后者覆盖前者，
		 * 所以「高级」永远压过「全局」。!important 是必需的：核心 ui-theme 的 boot 脚本把角色
		 * 变量写在 body 的行内样式上，普通样式表声明会被行内声明压过。
		 */
		function buildCss(state) {
			var normalized = normalizeState(state);
			if (normalized.master !== true) return "";

			var declarations = [];
			var index = Object.create(null);
			var put = function (name, line) {
				if (index[name] !== undefined) declarations[index[name]] = line;
				else {
					index[name] = declarations.length;
					declarations.push(line);
				}
			};
			/** 字体族类声明：值先规范化成安全的 font-family 列表。 */
			var pushFamily = function (name, value) {
				var stack = normalizeStack(value);
				if (stack === "") return;
				put(name, "  " + name + ": " + stack + " !important;");
                // Host components consume the font shorthand, not only its family field.
                // Recompose using the host's existing size/weight/style/line-height tokens.
                if (SIZE_SLOTS.concat(MARKDOWN_SLOTS).some(function (slot) { return slot.name === name; })) {
                    var base = name.slice(0, -'-font-family'.length);
                    put(base, '  ' + base + ': var(' + base + '-font-style, normal) var(' + base + '-font-weight, 400) var(' + base + '-font-size) / var(' + base + '-line-height) var(' + name + ') !important;');
                }
			};
			/** 原样声明：用于 font 简写与长度值，不做字体族引号处理。 */
			var pushRaw = function (name, value) {
				put(name, "  " + name + ": " + value + " !important;");
			};

			// 1) 全局：正文基座（所有档位与 Markdown 都引用它）与等宽基座。
			pushFamily("--dsh-font-family-text", normalized.globalFamily);
			pushFamily("--dsh-font-family-code", normalized.globalMono);
			pushFamily("--dsh-font-family-terminal", normalized.globalMono);
			pushFamily("--dsw-font-mono", normalized.globalMono);

			// 2) 高级：逐部位覆盖（同名时压过全局）。
			Object.keys(normalized.vars).forEach(function (name) {
				var entry = normalized.vars[name];
				if (!entry || entry.on !== true) return;
				if (ROLE_SLOTS.concat(SIZE_SLOTS, MARKDOWN_SLOTS).some(function (slot) { return slot.name === name; })) pushFamily(name, entry.stack);
			});

			// 3) 会话正文字号：Markdown 各级按 delta 自动跟随这个变量。
			var contentSize = Number(normalized.contentSize);
			if (normalized.contentSize !== "" && isFinite(contentSize) && contentSize >= CONTENT_SIZE_MIN && contentSize <= CONTENT_SIZE_MAX) {
				pushRaw("--dsh-content-font-size", contentSize + "px");
			}

			var blocks = [];
			if (declarations.length > 0) {
				blocks.push(":root,\nbody {\n" + declarations.join("\n") + "\n}");
			}

			// 4) 界面整体缩放：用 CSS zoom 放大页面布局，不等同浏览器缩放。
			//    不能靠改写字号令牌——核心大量组件用硬编码 px，只有少数位置引用
			//    --dsw-font-* 档位，改写令牌会出现「只放大了左下角一块」的结果。
			var scale = Number(normalized.uiScale);
			if (isFinite(scale) && scale >= 80 && scale <= 160 && scale !== 100) {
				blocks.push("html {\n  zoom: " + (scale / 100) + " !important;\n}");
			}

			// 3) 高级：任意选择器规则。
			normalized.rules.forEach(function (rule) {
				if (!rule || rule.on !== true) return;
				var selector = normalizeSelector(rule.selector);
				var stack = normalizeStack(rule.stack);
				if (selector === "" || stack === "") return;
				blocks.push(selector + " {\n  font-family: " + stack + " !important;\n}");
			});

			return blocks.join("\n\n");
		}

		function entryOf(state, name) {
			var entry = state.vars ? state.vars[name] : undefined;
			return entry && typeof entry === "object" ? { on: entry.on === true, stack: typeof entry.stack === "string" ? entry.stack : "" } : { on: false, stack: "" };
		}

		function withVar(state, name, patch) {
			var current = entryOf(state, name);
			var next = { on: current.on, stack: current.stack };
			Object.keys(patch).forEach(function (key) { next[key] = patch[key]; });
			var vars = {};
			Object.keys(state.vars || {}).forEach(function (key) { vars[key] = state.vars[key]; });
			vars[name] = next;
			return normalizeState({
				uiScale: state.uiScale, contentSize: state.contentSize,
				master: state.master,
				globalFamily: state.globalFamily,
				globalMono: state.globalMono,
				vars: vars,
				rules: state.rules,
			});
		}


function createStore() {
  var loaded = loadState(), current = loaded.state, listeners = new Set(), error = loaded.error;
  function notify() { listeners.forEach(function (cb) { cb(); }); }
  function onStorage(event) {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    try { current = event.newValue === null ? normalizeState(null) : normalizeState(JSON.parse(event.newValue)); error = ''; notify(); }
    catch (err) { error = '其他窗口的字体配置无效：' + err.message; current = normalizeState(current); notify(); }
  }
  return {
    getSnapshot: function () { return current; }, getError: function () { return error; },
    subscribe: function (cb) {
      if (!listeners.size && typeof window.addEventListener === 'function') window.addEventListener('storage', onStorage);
      listeners.add(cb);
      return function () { listeners.delete(cb); if (!listeners.size && typeof window.removeEventListener === 'function') window.removeEventListener('storage', onStorage); };
    },
    save: function (input) {
      var next = normalizeState(input);
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); error = ''; }
      catch (err) { error = '字体已在本页应用，但保存失败：' + err.message; }
      current = next; notify();
    }
  };
}
function start(store) {
  var tag = document.createElement('style'); tag.dataset.pluginCss = PLUGIN_ID;
  (document.head || document.body).appendChild(tag);
  function update() { var css = buildCss(store.getSnapshot()); if (tag.textContent !== css) tag.textContent = css; }
  update(); var off = store.subscribe(update);
  return function () { off(); tag.remove(); };
}
return { createStore: createStore, start: start, normalizeState: normalizeState, normalizeStack: normalizeStack, buildCss: buildCss, withVar: withVar,
 ROLE_SLOTS: ROLE_SLOTS, SIZE_SLOTS: SIZE_SLOTS, MARKDOWN_SLOTS: MARKDOWN_SLOTS,
 splitTopLevel: splitTopLevel, entryOf: entryOf, normalizeSelector: normalizeSelector,
 UI_SCALES: UI_SCALES,
 CONTENT_SIZE_MIN: CONTENT_SIZE_MIN, CONTENT_SIZE_MAX: CONTENT_SIZE_MAX, FONT_CONTENT_DEFAULT: FONT_CONTENT_DEFAULT };

})();
if (typeof module !== "undefined" && module.exports) module.exports.CP_FONTS = CP_FONTS;


		function createFontSettings(React, store) {
var h = React.createElement;
var normalizeState = CP_FONTS.normalizeState;
var normalizeStack = CP_FONTS.normalizeStack;
var buildCss = CP_FONTS.buildCss;
var withVar = CP_FONTS.withVar;
var ROLE_SLOTS = CP_FONTS.ROLE_SLOTS;
var SIZE_SLOTS = CP_FONTS.SIZE_SLOTS;
var MARKDOWN_SLOTS = CP_FONTS.MARKDOWN_SLOTS;
var splitTopLevel = CP_FONTS.splitTopLevel;
var entryOf = CP_FONTS.entryOf;
var normalizeSelector = CP_FONTS.normalizeSelector;
var UI_SCALES = CP_FONTS.UI_SCALES;
var CONTENT_SIZE_MIN = CP_FONTS.CONTENT_SIZE_MIN;
var CONTENT_SIZE_MAX = CP_FONTS.CONTENT_SIZE_MAX;
var FONT_CONTENT_DEFAULT = CP_FONTS.FONT_CONTENT_DEFAULT;
var sessionFonts = [];
        function literalFamily(family) {
            // API family is one literal name, never a comma-separated stack.
            if (/["\\<>{};\n\r]|\/\*|\*\//.test(family)) return '';
            return normalizeStack('"' + family + '"');
        }
		/** 字体族下拉 + 「添加」/「清空」，下面是一个可手工编辑的字体栈输入框。 */
		function FamilyPicker(props) {
			var pickedRef = React.useState("");
			var picked = pickedRef[0];
			var setPicked = pickedRef[1];
            var errorRef = React.useState('');

			/** 把选中的字体族追加到字体栈末尾（已存在则不重复添加）。 */
			var append = function (family) {
				if (family === "") return;
				var existing = splitTopLevel(String(props.value || ""))
					.map(function (raw) { return raw.trim().replace(/^["']|["']$/g, "").toLowerCase(); })
					.filter(function (raw) { return raw !== ""; });
				if (existing.indexOf(family.toLowerCase()) !== -1) return;
				var literal = literalFamily(family);
                if (!literal) { errorRef[1]('此族名含无法安全编码的字符，可手动填写字体栈。'); return; }
                errorRef[1]('');
                props.onChange(props.value ? props.value + ", " + literal : literal);
			};

            var categoryRef = React.useState(props.mono ? 'mono' : 'all');
            var category = categoryRef[0], setCategory = categoryRef[1];
            var searchRef = React.useState('');
            var search = searchRef[0], setSearch = searchRef[1];
            var available = React.useMemo(function () {
                return CP_FONT_CATALOG.filter(props.systemFonts || [], category, search);
            }, [props.systemFonts, category, search]);
            var selected = available.some(function (font) { return font.family === picked; }) ? picked : '';

			return h("div", { className: "dfl-picker" },
				h("div", { className: "dfl-pickerFilters" },
                    h("select", { className: "dfl-select", "aria-label": "字体分类", value: category,
                        onChange: function (event) { setCategory(event.target.value); setPicked(''); } },
                        CP_FONT_CATALOG.FILTERS.map(function (item) {
                            var count = CP_FONT_CATALOG.filter(props.systemFonts || [], item.id, '').length;
                            return h("option", { key: item.id, value: item.id }, item.label + ' · ' + count);
                        })),
                    h("input", { className: "dfl-fontSearch", type: "search", "aria-label": "搜索字体", placeholder: "搜索已读取的字体…", value: search,
                        onChange: function (event) { setSearch(event.target.value); setPicked(''); } })),
                h("div", { className: "dfl-pickerRow" },
					h("select", {
						className: "dfl-select", "aria-label": "选择字体",
						value: selected, disabled: available.length === 0,
						onChange: function (event) { setPicked(event.target.value); },
					},
						h("option", { value: "" }, available.length ? "选择字体…" : "无匹配字体"),
                        available.map(function (font) { return h("option", { key: font.family, value: font.family }, font.family); })),
					h("button", {
						type: "button",
						className: "dfl-btn dfl-btnPrimary",
						disabled: !selected, onClick: function () { append(selected); setPicked(""); },
					}, "添加"),
					h("button", {
						type: "button",
						className: "dfl-btn",
						disabled: !props.value,
						onClick: function () { props.onChange(""); },
					}, "清空")),

				h("input", {
					className: "dfl-input",
					type: "text", "aria-label": props.label || props.placeholder || "字体栈",
					spellCheck: false,
					placeholder: props.placeholder,
					value: props.value,
					onChange: function (event) { props.onChange(event.target.value); },
				}), errorRef[0] ? h('p', { className: 'dfl-hint', role: 'alert' }, errorRef[0]) : null);
		}

		function VarRow(props) {
			var entry = props.entry;
            var expandedRef = React.useState(false);
            var expanded = expandedRef[0], setExpanded = expandedRef[1];
            var picker = h(FamilyPicker, {
                value: entry.stack,
                placeholder: "字体族，多个用逗号分隔",
                compact: true,
                systemFonts: props.systemFonts,
                onChange: props.onChange,
            });
			return h("div", { className: "dfl-row" },
				h("div", { className: "dfl-rowHead" },
					h("label", { className: "dfl-toggle" },
						h("input", {
							type: "checkbox",
							checked: entry.on === true,
							onChange: function (event) { props.onToggle(event.target.checked); },
						}),
						h("span", { className: "dfl-label" }, props.label)),
					h("code", { className: "dfl-varName" }, props.name)),
                expanded ? h(React.Fragment, null, picker,
                    h("div", { className: "dfl-varEditorActions" }, h("button", {
                        type: "button", className: "dfl-btn", onClick: function () { setExpanded(false); },
                    }, "收起选择器")))
                    : h("div", { className: "dfl-compactPicker" },
                        h("input", {
                            className: "dfl-input", type: "text", "aria-label": props.label + "字体栈",
                            spellCheck: false, placeholder: "字体族，多个用逗号分隔", value: entry.stack,
                            onChange: function (event) { props.onChange(event.target.value); },
                        }),
                        h("button", { type: "button", className: "dfl-btn", onClick: function () { setExpanded(true); } }, "选择字体")),
				props.hint ? h("p", { className: "dfl-hint" }, props.hint) : null);
		}

        function Fold(props) {
            var openRef = React.useState(false);
            var children = React.Children.toArray(props.children);
            return h('details', { className: props.className, open: openRef[0],
                onToggle: function (event) { openRef[1](event.currentTarget.open); } },
                children[0], openRef[0] ? children.slice(1) : null);
        }

		function SlotGroup(props) {
			return h(Fold, { className: "dfl-group" },
				h("summary", null, props.title, h("span", { className: "dfl-count" }, props.slots.length + " 项")),
				h("div", { className: "dfl-rows" },
					props.slots.map(function (slot) {
						return h(VarRow, {
							key: slot.name,
							name: slot.name,
							label: slot.label,
							hint: slot.hint,
							entry: entryOf(props.state, slot.name),
							systemFonts: props.systemFonts,
							onToggle: function (on) { props.onVar(slot.name, { on: on }); },
							onChange: function (stack) { props.onVar(slot.name, { stack: stack, on: true }); },
						});
					})));
		}

		function FontLabSection() {
			var state = React.useSyncExternalStore(store.subscribe, store.getSnapshot);
            function setState(update) { store.save(typeof update === 'function' ? update(store.getSnapshot()) : update); }
            var active = React.useRef(true);
            React.useEffect(function () { active.current = true; return function () { active.current = false; }; }, []);
			var copiedRef = React.useState(false);
			var copied = copiedRef[0];
			var setCopied = copiedRef[1];
            var copyStatusRef = React.useState('');
            var copyStatus = copyStatusRef[0], setCopyStatus = copyStatusRef[1];

            // Only the current client session's authorized enumeration is offered.
            var systemRef = React.useState(function () { return sessionFonts; });
            var systemFonts = systemRef[0], setSystemFonts = systemRef[1];
            var fontStatusRef = React.useState(function () { return sessionFonts.length ? '使用本次插件会话已读取的名单；字体可能已变化，可刷新或清除。' : '尚未读取本机字体；可以手动输入字体栈。'; });
            var fontStatus = fontStatusRef[0], setFontStatus = fontStatusRef[1];
            var loadingRef = React.useState(false), loading = loadingRef[0], setLoading = loadingRef[1];
            var request = React.useRef(0);
            React.useEffect(function () { return function () { request.current++; }; }, []);
            var loadSystemFonts = function () {
                if (loading) return;
                if (typeof window.queryLocalFonts !== 'function') {
                    setFontStatus('此客户端不支持读取本机字体，仍可手动输入；不会提供假定已安装的候选。');
                    return;
                }
                var id = ++request.current;
                function cancelled() { return !active.current || id !== request.current; }
                setLoading(true); setFontStatus('正在请求读取权限…');
                // Call before any await to preserve transient user activation.
                var query;
                try { query = window.queryLocalFonts(); }
                catch (error) { query = Promise.reject(error); }
                Promise.resolve(query).then(function (faces) {
                    if (cancelled()) return null;
                    return CP_FONT_CATALOG.enumerate(faces, {
                        cancelled: cancelled,
                        onProgress: function (done, total) { if (!cancelled()) setFontStatus('正在识别字体能力：' + done + ' / ' + total); }
                    });
                }).then(function (entries) {
                    if (cancelled() || entries === null) return;
                    sessionFonts = entries; setSystemFonts(entries); setLoading(false);
                    setFontStatus(entries.length ? '已读取 ' + entries.length + ' 个字体族。分类来自字体文件，不按名称推测；同一字体可属于多个类别。' : '没有读到字体，可以继续手动输入。');
                }).catch(function (error) {
                    if (cancelled()) return;
                    sessionFonts = []; setSystemFonts([]); setLoading(false);
                    setFontStatus('读取失败（' + (error.name || 'Error') + '）：' + (error.message || '权限未授予') + '。可继续手动输入。');
                });
            };

			var css = React.useMemo(function () { return buildCss(state); }, [state]);
			React.useEffect(function () { setCopied(false); }, [css]);



			var patchState = function (patch) {
				setState(function (current) {
					var next = {};
					Object.keys(current).forEach(function (key) { next[key] = current[key]; });
					Object.keys(patch).forEach(function (key) { next[key] = patch[key]; });
					return normalizeState(next);
				});
			};
			var onVar = function (name, patch) {
				setState(function (current) { return withVar(current, name, patch); });
			};
			var restoreDefaults = function () {
				patchState({ master: true, globalFamily: "", globalMono: "", uiScale: 100, contentSize: "", vars: {}, rules: [] });
			};
			var addRule = function () {
				setState(function (current) {
					var rules = (current.rules || []).slice();
					rules.push({
						id: "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
						on: true,
						selector: "",
						stack: "",
					});
					return normalizeState({ uiScale: current.uiScale, contentSize: current.contentSize, master: current.master, globalFamily: current.globalFamily, globalMono: current.globalMono, vars: current.vars, rules: rules });
				});
			};
			var patchRule = function (id, patch) {
				setState(function (current) {
					var rules = (current.rules || []).map(function (rule) {
						if (rule.id !== id) return rule;
						var next = { on: rule.on, selector: rule.selector, stack: rule.stack, id: rule.id };
						Object.keys(patch).forEach(function (key) { next[key] = patch[key]; });
						return next;
					});
					return normalizeState({ uiScale: current.uiScale, contentSize: current.contentSize, master: current.master, globalFamily: current.globalFamily, globalMono: current.globalMono, vars: current.vars, rules: rules });
				});
			};
			var removeRule = function (id) {
				setState(function (current) {
					return normalizeState({
						uiScale: current.uiScale, contentSize: current.contentSize,
						master: current.master,
						globalFamily: current.globalFamily,
						globalMono: current.globalMono,
						vars: current.vars,
						rules: (current.rules || []).filter(function (rule) { return rule.id !== id; }),
					});
				});
			};
			var copyCss = function () {
				try {
					window.navigator.clipboard.writeText(css).then(function () {
                        if (active.current) { setCopied(true); setCopyStatus('CSS 已复制到剪贴板。'); }

                    }, function () { if (active.current) { setCopied(false); setCopyStatus('复制失败，请在上方文本框中手动选择复制。'); } });
				} catch (error) {
                    setCopied(false); setCopyStatus('复制失败，请在上方文本框中手动选择复制。');
				}
			};

			var advancedVarCount = Object.keys(state.vars || {}).filter(function (name) {
				var entry = state.vars[name];
				return entry && entry.on === true && normalizeStack(entry.stack) !== "";
			}).length;
			var advancedRuleCount = (state.rules || []).filter(function (rule) {
				return rule && rule.on === true && normalizeSelector(rule.selector) !== "" && normalizeStack(rule.stack) !== "";
			}).length;

			var activeParts = [];
			if (normalizeStack(state.globalFamily) !== "") activeParts.push("全局字体 " + normalizeStack(state.globalFamily));
			if (normalizeStack(state.globalMono) !== "") activeParts.push("等宽字体 " + normalizeStack(state.globalMono));
			if (Number(state.uiScale) !== 100) activeParts.push("界面缩放 " + state.uiScale + "%");
			if (state.contentSize !== "") activeParts.push("会话正文字号 " + state.contentSize + "px");
			var summary = state.master !== true
				? "已关闭：本插件当前不干预任何字体与字号"
				: (activeParts.length > 0
					? "已生效：" + activeParts.join("；")
					: "已开启但没有任何设置：当前仍是 DSH 默认与官方「外观」设置");

			var hasOverrides = state.master !== true
				|| normalizeStack(state.globalFamily) !== ""
				|| normalizeStack(state.globalMono) !== ""
				|| Number(state.uiScale) !== 100
				|| state.contentSize !== ""
				|| Object.keys(state.vars || {}).some(function (name) { var e = state.vars[name]; return e && (e.on === true || e.stack !== ""); })
				|| (state.rules || []).length > 0;
			var paused = state.master !== true ? "true" : undefined;

			return h("div", { className: "dfl-root" },
				h("section", { className: "dfl-master" },
					h("div", { className: "dfl-cardHead" },
						h("label", { className: "dfl-switch" },
							h("input", {
								type: "checkbox",
								checked: state.master === true,
								onChange: function (event) { patchState({ master: event.target.checked }); },
							}),
							h("span", { className: "dfl-switchLabel" }, "启用字体覆盖")),
						h("button", { type: "button", className: "dfl-btn", disabled: !hasOverrides, title: "包括高级槽位与自定义选择器规则", onClick: restoreDefaults }, "清除全部字体设置")),
					h("p", { className: "dfl-desc" }, summary),
					h("p", { className: "dfl-hint" }, "关闭后本插件完全不注入样式，回到 DSH 默认与官方「外观」里的字体设置。")),

                h("section", { className: "dfl-catalog", "aria-label": "本机字体库" },
                    h("div", { className: "dfl-cardHead" },
                        h("h3", { className: "dfl-cardTitle" }, "本机字体库"),
                        h("div", { className: "dfl-btnGroup" },
                            h("button", { type: "button", className: "dfl-btn", disabled: loading, onClick: loadSystemFonts }, loading ? "正在读取…" : "读取 / 刷新本机字体"),
                            h("button", { type: "button", className: "dfl-btn", disabled: !loading && systemFonts.length === 0, onClick: function () {
                                request.current++; sessionFonts = []; setSystemFonts([]); setLoading(false);
                                setFontStatus('已清除本次读取的名单；已选字体配置不变。');
                            } }, "清除已读取名单"))),
                    h("p", { className: "dfl-hint", role: "status" }, fontStatus),
                    h("p", { className: "dfl-hint" }, "仅在点击后读取，字体文件只在本页解析，不上传、不保存字体清单。中文为常用简繁汉字抽样；等宽检测全部可打印 ASCII（含空格、标点）。仅各已枚举字面均满足时归类，差异或读取失败归入未完整识别；不保证汉字双宽或变体实例。")),
				h("section", { className: "dfl-global dfl-card", "data-paused": paused },
					h("h3", { className: "dfl-cardTitle" }, "全局与等宽字体"),
					h("div", { className: "dfl-field" },
						h("span", { className: "dfl-fieldLabel" }, "全局字体（界面与会话正文）"),
						h(FamilyPicker, {
							value: state.globalFamily,
							placeholder: "留空则不覆盖；也可在下拉里选字体后点「添加」",
							systemFonts: systemFonts,
							onChange: function (value) { patchState({ globalFamily: value, master: true }); },
						})),
					h("div", { className: "dfl-field" },
						h("span", { className: "dfl-fieldLabel" }, "等宽字体（代码、工具输出、终端）"),
						h(FamilyPicker, {
							value: state.globalMono,
                            mono: true,
							placeholder: "留空则不覆盖；也可在下拉里选字体后点「添加」",
							systemFonts: systemFonts,
							onChange: function (value) { patchState({ globalMono: value, master: true }); },
						})),
					store.getError() ? h("p", { className: "dfl-hint dfl-error", role: "status" }, store.getError()) : h("p", { className: "dfl-hint", role: "status", hidden: true }, ""),
					h("p", { className: "dfl-hint" }, "这两项覆盖全部字号档位与 Markdown 各级的字体（它们默认都引用全局基座），所以日常只需要这两行。")),

				h("section", { className: "dfl-scale dfl-card", "data-paused": paused },
					h("h3", { className: "dfl-cardTitle" }, "缩放与字号"),
					h("div", { className: "dfl-field" },
						h("span", { className: "dfl-fieldLabel" }, "界面整体缩放（文字与间距一起放大）"),
						h("div", { className: "dfl-presets" },
							UI_SCALES.map(function (scale) {
								return h("button", {
									key: scale,
									type: "button",
									className: "dfl-btn" + (Number(state.uiScale) === scale ? " dfl-btnActive" : ""),
                                    'aria-pressed': Number(state.uiScale) === scale,
									onClick: function () { patchState({ uiScale: scale, master: true }); },
								}, scale + "%");
							}))),
					h("label", { className: "dfl-field" },
						h("span", { className: "dfl-fieldLabel" }, "会话正文字号（px）"),
						h("div", { className: "dfl-sizeRow" },
							h("input", {
								className: "dfl-input",
								type: "number",
								min: CONTENT_SIZE_MIN,
								max: CONTENT_SIZE_MAX,
								step: 1,
								placeholder: "留空则用官方设置（默认 " + FONT_CONTENT_DEFAULT + "）",
								value: state.contentSize,
								onChange: function (event) { patchState({ contentSize: event.target.value, master: true }); },
							}),
							state.contentSize !== "" ? h("button", { type: "button", className: "dfl-btn", "aria-label": "还原正文字号", onClick: function () { patchState({ contentSize: "" }); } }, "还原") : null)),
					h("p", { className: "dfl-hint" }, "整体缩放使用 CSS zoom 放大布局，界面文字、间距与图标一起放大；并非浏览器缩放，具体弹窗布局需按宿主核验。会话正文另有独立字号，也可用官方「外观 → 字号大小」。都是点一下即时生效。")),

				h(Fold, { className: "dfl-group" },
					h("summary", null, "高级：逐部位微调",
						h("span", { className: "dfl-count" }, (ROLE_SLOTS.length + SIZE_SLOTS.length + MARKDOWN_SLOTS.length) + " 个槽位"
							+ (advancedVarCount + advancedRuleCount > 0 ? " · 已启用 " + advancedVarCount + " 槽位 / " + advancedRuleCount + " 规则" : ""))),
					h("div", { className: "dfl-rows" },
						h("p", { className: "dfl-hint" }, "高级项会压过上面的全局设置；不需要时保持关闭即可。"),
						ROLE_SLOTS.map(function (slot) {
							return h(VarRow, {
								key: slot.name,
								name: slot.name,
								label: slot.label,
								hint: slot.hint,
								entry: entryOf(state, slot.name),
								systemFonts: systemFonts,
								onToggle: function (on) { onVar(slot.name, { on: on }); },
								onChange: function (stack) { onVar(slot.name, { stack: stack, on: true }); },
							});
						})),
					h(SlotGroup, { title: "字号档位", slots: SIZE_SLOTS, state: state, onVar: onVar, systemFonts: systemFonts }),
					h(SlotGroup, { title: "Markdown 各级", slots: MARKDOWN_SLOTS, state: state, onVar: onVar, systemFonts: systemFonts }),
					h(Fold, { className: "dfl-group" },
						h("summary", null, "自定义选择器规则", h("span", { className: "dfl-count" }, (state.rules || []).length + " 条")),
						h("div", { className: "dfl-rows" },
							(state.rules || []).map(function (rule) {
								return h("div", { className: "dfl-ruleRow", key: rule.id },
									h("input", {
										type: "checkbox",
										checked: rule.on === true,
										onChange: function (event) { patchRule(rule.id, { on: event.target.checked }); },
									}),
									h("input", {
										className: "dfl-input",
										type: "text",
										spellCheck: false,
										"aria-label": "规则选择器", placeholder: "CSS 选择器（例如 [data-dsh-bottom-panel]）",
										value: rule.selector === undefined ? "" : rule.selector,
										onChange: function (event) { patchRule(rule.id, { selector: event.target.value, on: true }); },
									}),
									h("input", {
										className: "dfl-input",
										type: "text",
										"aria-label": "规则字体",
										spellCheck: false,
										placeholder: "字体族",
										value: rule.stack === undefined ? "" : rule.stack,
										onChange: function (event) { patchRule(rule.id, { stack: event.target.value, on: true }); },
									}),
									h("button", {
										type: "button",
										className: "dfl-btn dfl-btnDanger",
										title: "删除这条规则",
										onClick: function () { removeRule(rule.id); },
									}, "×"));
							}),
							h("button", { type: "button", className: "dfl-btn", onClick: addRule }, "+ 添加规则"),
							h("p", { className: "dfl-hint" }, "规则会在选中元素上强制 font-family（!important），适合覆盖变量够不到的具体面板。")))),

				h(Fold, { className: "dfl-group" },
					h("summary", null, "导出 / 固化"),
					h("div", { className: "dfl-rows" },
						h("p", { className: "dfl-hint" }, "下面是当前生效的 CSS。想脱离本插件固化，可把等价设置写进 profile patch 的 ui-theme 条目（textFontFamily / codeFontFamily / terminalFontFamily），或放进任意自定义 CSS 注入点。"),
						h("textarea", { className: "dfl-export", readOnly: true, value: css, spellCheck: false }),
						h("button", { type: "button", className: "dfl-btn", onClick: copyCss }, copied ? "已复制" : "复制 CSS"),
                        h("p", { className: "dfl-hint", role: "status" }, copyStatus))));
		}


return FontLabSection;
}


		/** Host settings.section UI. Drafts never mutate chat until explicitly saved. */
var CP_STORAGE_KEY = 'dsh-code-pill.settings.v1';
function createSettingsStore() {
  var current = CP_SETTINGS.defaults();
  var listeners = new Set();
  var storageError = '';
  try {
    if (typeof localStorage !== 'undefined') {
      var saved = localStorage.getItem(CP_STORAGE_KEY);
      if (saved !== null) current = CP_SETTINGS.parse(saved);
    }
  } catch (err) { storageError = '已保存配置无法读取，当前使用默认设置：' + err.message; }
  function notify() { for (var cb of listeners) cb(); }
  function onStorage(event) {
    if (event.key !== CP_STORAGE_KEY) return;
    try {
      current = event.newValue === null ? CP_SETTINGS.defaults() : CP_SETTINGS.parse(event.newValue);
      storageError = '';
      notify();
    } catch (err) { storageError = '其他窗口的配置无效：' + err.message; notify(); }
  }
  return {
    getSnapshot: function () { return current; },
    getError: function () { return storageError; },
    subscribe: function (cb) {
      if (listeners.size === 0 && typeof window.addEventListener === 'function') window.addEventListener('storage', onStorage);
      listeners.add(cb);
      return function () {
        listeners.delete(cb);
        if (listeners.size === 0 && typeof window.removeEventListener === 'function') window.removeEventListener('storage', onStorage);
      };
    },
    save: function (input) {
      var next = CP_SETTINGS.normalize(input);
      if (typeof localStorage === 'undefined') throw new Error('浏览器存储不可用，设置未保存。');
      localStorage.setItem(CP_STORAGE_KEY, CP_SETTINGS.stringify(next));
      current = next;
      storageError = '';
      notify();
    }
  };
}

function installSettings(ctx, store, fontStore) {
  var slots = typeof ctx.get === 'function' ? ctx.get('slots') : ctx.slots;
  if (!slots) {
    if (typeof ctx.inject !== 'function') return function () {};
    var waiting = ctx.inject(['slots'], function (child) {
      child.effect(function () { return installSettings(child, store, fontStore); }, 'dsh-code-pill: deferred settings');
    });
    return function () { waiting.dispose(); };
  }
  if (typeof slots.inject !== 'function' || typeof slots.register !== 'function') return function () {};
  var React, ui;
  try {
    React = require('react');
    ui = require('@deepseek-ai/dsh-client-ui-primitives/client');
  } catch (err) {
    console.warn('dsh-code-pill: settings UI modules unavailable', err);
    return function () {};
  }
  if (!React || !ui || !ui.Button || !ui.Switch || !ui.Input) {
    console.warn('dsh-code-pill: settings require host Button, Switch and Input primitives');
    return function () {};
  }
  var h = React.createElement;
  var colorNames = { plain: '默认文字', kwc: '控制流', kwd: '声明与类型', str: '字符串', com: '注释', num: '数字', bg: '胶囊底色', badgeBg: '徽章底色', badgeText: '徽章文字' };
  var rowNames = CP_SETTINGS.ROW_LABELS;
  // 显示名以 MARKERS 的取值为键，顺序由单一事实源决定。
  var markerNames = { off: '关闭', label: '语言文字', icon: '小图标', both: '图标＋文字' };
  function tokenText(text, config, theme) {
    var toks = config.syntax ? tokenizeRanges(text, false) : [];
    var nodes = [], position = 0;
    for (var token of toks) {
      if (token.start > position) nodes.push(text.slice(position, token.start));
      nodes.push(h('span', { key: token.start, style: { color: config[theme][token.cls] || config[theme].plain } }, text.slice(token.start, token.end)));
      position = token.end;
    }
    if (position < text.length) nodes.push(text.slice(position));
    return nodes;
  }
  /** 折叠动作行示意：图标与动作名用类别色，状态词用状态色，描述保持宿主灰。 */
  function rowSamples(colors, gray, enabled) {
    function sample(key, tint, title, description, status, statusColor) {
      var actionColor = enabled && tint ? tint : gray;
      return h('div', { className: 'dshcp-preview-row', key: key },
        h('span', { className: 'dshcp-preview-icon', style: { color: actionColor }, 'aria-hidden': true }),
        h('span', { style: { color: enabled && tint ? 'color-mix(in oklab, ' + tint + ' 82%, ' + gray + ')' : gray } }, title),
        h('span', { className: 'dshcp-preview-desc', style: { color: gray } }, '· ' + description, status ? ' ' : null, status ? h('span', { style: { color: enabled ? statusColor : gray } }, status) : null));
    }
    var featured = { read: true, search: true, write: true, run: true, think: true };
    return CP_SETTINGS.ROW_CATEGORIES.filter(function (category) { return featured[category.key]; }).map(function (category) {
      return sample(category.key, colors[category.key], category.title, category.description);
    }).concat([sample('job', colors.run, '读取任务输出', 'bash-a256 ·', '已完成', colors.ok),
      sample('err', colors.err, '读取', 'Permission denied'), sample('warn', colors.warn, '结束任务', 'bash-2 ·', '已中断', colors.warn)]);
  }
  function Preview(props) {
    var cfg = props.config, theme = props.theme;
    var vars = CP_SETTINGS.previewStyle(cfg, theme);
    var isDark = theme === 'dark';
    function code(text, badge, syntax) {
      var attributes = { className: 'dshcp-pill' };
      if (badge && (cfg.marker === 'label' || cfg.marker === 'both')) attributes['data-dshcp-badge'] = badge;
      if (badge && (cfg.marker === 'icon' || cfg.marker === 'both')) attributes['data-dshcp-icon'] = badgeIconKind(badge);
      return h('code', attributes, syntax ? tokenText(text, cfg, theme) : text);
    }
    var blockStyle = cfg.blockTheme === 'preset' ? { color: cfg[theme].plain } : {};
    return h('div', { className: 'dshcp-preview', 'data-dshcp-preview': '', 'data-preview-theme': theme, style: Object.assign({}, vars, { background: isDark ? '#1e1e1e' : '#ffffff', color: isDark ? '#d7d7d7' : '#292929' }) },
      h('div', { className: 'dshcp-preview-caption' }, '预览 · ', isDark ? '深色' : '浅色', ' · 不影响当前聊天'),
      h('p', null, '在 ', code('src/settings.ts', 'TS'), ' 中调整 ', code('fontScale'), '，让长篇回答更容易阅读。'),
      h('p', null, '声明 ', code('const count = 42', null, true), '，调用 ', code('print("hello")', null, true), '。'),
      h('p', null, '执行 ', code('npm run build'), '，检查 ', code('Dockerfile', 'DOCKER'), '。'),
      h('pre', { className: 'dshcp-preview-block', style: blockStyle }, cfg.blockTheme === 'preset' ? tokenText('const count = 42; // 当前预设配色', Object.assign({}, cfg, { syntax: true }), theme) : 'const count = 42; // 保留宿主配色（示意）'),
      h('div', { className: 'dshcp-preview-rows', 'aria-label': '折叠动作行预览' },
        h('div', { className: 'dshcp-preview-rows-caption' }, cfg.rowTint ? '动作行预览 · 着色开启' : '动作行预览 · 当前关闭，显示宿主灰阶'),
        rowSamples(cfg.rowColors[theme], isDark ? '#8a8f98' : '#7b8190', cfg.rowTint)));
  }
  /** 系统深浅主题：跟随 prefers-color-scheme，变化时实时通知。 */
  function useSystemTheme() {
    return React.useSyncExternalStore(
      function (notify) {
        if (typeof matchMedia !== 'function') return function () {};
        var mq = matchMedia('(prefers-color-scheme: dark)');
        if (typeof mq.addEventListener === 'function') mq.addEventListener('change', notify);
        else if (typeof mq.addListener === 'function') mq.addListener(notify);
        return function () {
          if (typeof mq.removeEventListener === 'function') mq.removeEventListener('change', notify);
          else if (typeof mq.removeListener === 'function') mq.removeListener(notify);
        };
      },
      function () {
        return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      });
  }
  function CodeAppearance(props) {
    var saved = React.useSyncExternalStore(store.subscribe, store.getSnapshot);
    var draftState = React.useState(function () { return CP_SETTINGS.normalize(saved); });
    var draft = draftState[0], setDraft = draftState[1];
    // 编辑/预览主题：默认跟随系统，手动选浅色或深色后固定；下次打开回到跟随。
    var systemTheme = useSystemTheme();
    var modeState = React.useState('system'), themeMode = modeState[0], setThemeMode = modeState[1];
    var theme = themeMode === 'system' ? systemTheme : themeMode;
    var themeLabel = theme === 'dark' ? '深色' : '浅色';
    var themeMeta = themeMode === 'system' ? '跟随系统 · ' + themeLabel : themeLabel;
    var statusState = React.useState(store.getError()), status = statusState[0], setStatus = statusState[1];
    var transferState = React.useState(''), transfer = transferState[0], setTransfer = transferState[1];
    var dirty = CP_SETTINGS.stringify(draft) !== CP_SETTINGS.stringify(saved);
    var onDirtyChange = props && props.onDirtyChange;
    React.useEffect(function () { if (onDirtyChange) onDirtyChange(dirty); }, [dirty, onDirtyChange]);
    function change(key, value) { setDraft(function (old) { return Object.assign({}, old, { [key]: value, preset: 'custom' }); }); setStatus(''); }
    function color(role, value) {
      setDraft(function (old) { return Object.assign({}, old, { preset: 'custom', [theme]: Object.assign({}, old[theme], { [role]: value }) }); });
      setStatus('');
    }
    function rowColor(kind, value) {
      setDraft(function (old) { return Object.assign({}, old, { rowColors: Object.assign({}, old.rowColors, { [theme]: Object.assign({}, old.rowColors[theme], { [kind]: value }) }) }); });
      setStatus('');
    }
    function button(label, onClick, primary, disabled, extra) { return h(ui.Button, Object.assign({ type: 'button', size: 'sm', variant: primary ? 'primary' : 'outline', onClick: onClick, disabled: !!disabled }, extra || {}), label); }
    function commitOnEnter(event) { if (event.key === 'Enter') event.currentTarget.blur(); }
    function copyDraft() {
      var json = CP_SETTINGS.stringify(draft);
      setTransfer(json);
      try {
        window.navigator.clipboard.writeText(json).then(function () {
          setStatus('草稿 JSON 已复制到剪贴板。');
        }, function () {
          setStatus('复制失败，草稿已输出到文本框，请手动复制。');
        });
      } catch (err) {
        setStatus('复制失败，草稿已输出到文本框，请手动复制。');
      }
    }
    function themeToggle() {
      return h('div', { className: 'dshcp-theme-toggle', role: 'group', 'aria-label': '编辑与预览主题' },
        button('跟随系统', function () { setThemeMode('system'); }, themeMode === 'system', false, { 'aria-pressed': themeMode === 'system' }),
        button('浅色', function () { setThemeMode('light'); }, themeMode === 'light', false, { 'aria-pressed': themeMode === 'light' }),
        button('深色', function () { setThemeMode('dark'); }, themeMode === 'dark', false, { 'aria-pressed': themeMode === 'dark' }));
    }
    function range(label, key, min, max, step, suffix) {
      return h('label', { className: 'dshcp-slider', key: key }, h('span', null, label, h('output', null, String(Math.round(draft[key] * 100) / 100), suffix)),
        h('input', { type: 'range', min: min, max: max, step: step, value: draft[key], 'aria-label': label, onChange: function (event) { change(key, Number(event.target.value)); } }));
    }
    var rowPage = theme === 'dark' ? '#1e1e1e' : '#ffffff';
    var rowWarnings = CP_SETTINGS.ROW_KEYS.filter(function (kind) { return CP_SETTINGS.contrast(draft.rowColors[theme][kind], rowPage) < CP_SETTINGS.AA_NORMAL; });
    var warnings = CP_SETTINGS.audit(draft, theme, rowPage).filter(function (item) { return !item.pass; });
    return h('div', { className: 'dshcp-appearance' },
      h('div', { className: 'dshcp-settings-toolbar', role: 'group', 'aria-label': 'Code Pill 操作', 'data-dirty': dirty ? 'true' : undefined },
        h('span', { role: 'status', className: 'dshcp-hint' }, status || (dirty ? '有未保存的更改' : '已与保存设置一致')),
        h('div', { className: 'dshcp-actions' }, button('恢复默认', function () { setDraft(CP_SETTINGS.defaults()); setStatus('默认设置已进入草稿；保存后应用。'); }),
          button('取消更改', function () { setDraft(CP_SETTINGS.normalize(saved)); setStatus('已取消未保存的更改。'); }, false, !dirty),
          button('保存并应用', function () { try { store.save(draft); setStatus('已保存并应用。'); } catch (err) { setStatus('保存失败：' + err.message); } }, true, !dirty))),
      h('section', { className: 'dshcp-panel' }, h('div', { className: 'dshcp-section-heading' }, h('h3', null, '外观预设', draft.preset === 'custom' ? h('span', { className: 'dshcp-custom-tag' }, '自定义') : null), themeToggle()),
        h('p', { className: 'dshcp-hint' }, '选择会替换色板与排版草稿，保留行为开关；保存后才应用。'),
        h('div', { className: 'dshcp-preset-grid' }, CP_SETTINGS.PRESETS.map(function (preset) {
          var previewConfig = CP_SETTINGS.presetConfig(preset.id);
          var previewStyle = Object.assign({}, CP_SETTINGS.previewStyle(previewConfig, theme), { background: theme === 'dark' ? '#1e1e1e' : '#ffffff' });
          return h('button', { type: 'button', key: preset.id, className: 'dshcp-preset', 'aria-pressed': draft.preset === preset.id, onClick: function () { setDraft(function (old) { return Object.assign(CP_SETTINGS.presetConfig(preset.id), { toolPath: old.toolPath, sentenceFallback: old.sentenceFallback, thinkRainbow: old.thinkRainbow, rowTint: old.rowTint, displaySmooth: old.displaySmooth, rowColors: old.rowColors }); }); setStatus(''); } },
            h('span', { className: 'dshcp-preset-sample', 'data-dshcp-preview': '', style: previewStyle, 'aria-hidden': true },
              h('code', { className: 'dshcp-pill' }, h('span', { style: { color: preset[theme].kwd } }, 'const'), ' count = ', h('span', { style: { color: preset[theme].num } }, '42'))),
            h('strong', null, preset.name), h('small', null, preset.description));
        }))),
      h('section', { className: 'dshcp-panel' }, h('div', { className: 'dshcp-section-heading' }, h('h3', null, '实时预览'), h('span', { className: 'dshcp-theme-pill' }, themeMeta)),
        h(Preview, { config: draft, theme: theme }),
        h('details', { className: 'dshcp-advanced' }, h('summary', null, '自定义代码颜色', h('span', { className: 'dshcp-count' }, themeLabel + ' · 9 项' + (warnings.length ? ' · ' + warnings.length + ' 项低对比' : ''))),
          h('p', { className: 'dshcp-hint' }, '当前编辑' + themeLabel + '色板；修改后预设标记为自定义。输入十六进制后按回车或失焦生效。'),
          h('div', { className: 'dshcp-color-grid' }, Object.keys(colorNames).map(function (role) {
            return h('label', { className: 'dshcp-color-field', key: role }, h('span', null, colorNames[role]),
              h('div', null, h('input', { type: 'color', value: draft[theme][role], 'aria-label': colorNames[role] + '颜色', onChange: function (event) { color(role, event.target.value); } }),
                h(ui.Input, { key: theme + draft[theme][role], defaultValue: draft[theme][role], 'aria-label': colorNames[role] + '十六进制', maxLength: 7, onKeyDown: commitOnEnter, onBlur: function (event) {
                  var value = event.target.value;
                  if (/^#[0-9a-f]{6}$/i.test(value)) color(role, value.toLowerCase());
                  else { event.target.value = draft[theme][role]; setStatus('颜色需要完整的 #RRGGBB；已恢复原值。'); }
                } })));
          })),
          warnings.length ? h('p', { className: 'dshcp-warning', role: 'status' }, '低对比度提醒：', warnings.map(function (item) { return (colorNames[item.role] || item.role) + ' ' + item.ratio.toFixed(2) + ':1'; }).join('；'), '。仍可保存。') : h('p', { className: 'dshcp-hint' }, '当前预览背景下，全部文字达到 4.5:1。实际会话背景可能不同。')),
        h('details', { className: 'dshcp-advanced' }, h('summary', null, '自定义动作行颜色', h('span', { className: 'dshcp-count' }, themeLabel + ' · 15 项' + (rowWarnings.length ? ' · ' + rowWarnings.length + ' 项低对比' : ''))),
          h('p', { className: 'dshcp-hint' }, '颜色用于折叠的工具行：图标与动作名用类别色，失败行与完成状态词用状态色。需在下方「显示与排版」开启「折叠动作行着色」才会应用到聊天；选择预设不会改变这些颜色。'),
          h('div', { className: 'dshcp-advanced-actions' }, button('恢复行颜色默认', function () { setDraft(function (old) { return Object.assign({}, old, { rowColors: CP_SETTINGS.defaults().rowColors }); }); setStatus('行颜色已恢复默认；保存后应用。'); })),
          h('div', { className: 'dshcp-color-grid' }, CP_SETTINGS.ROW_KEYS.map(function (kind) {
            return h('label', { className: 'dshcp-color-field', key: kind }, h('span', null, rowNames[kind]),
              h('div', null, h('input', { type: 'color', value: draft.rowColors[theme][kind], 'aria-label': rowNames[kind] + '行颜色', onChange: function (event) { rowColor(kind, event.target.value); } }),
                h(ui.Input, { key: theme + draft.rowColors[theme][kind], defaultValue: draft.rowColors[theme][kind], 'aria-label': rowNames[kind] + '行十六进制', maxLength: 7, onKeyDown: commitOnEnter, onBlur: function (event) {
                  var value = event.target.value;
                  if (/^#[0-9a-f]{6}$/i.test(value)) rowColor(kind, value.toLowerCase());
                  else { event.target.value = draft.rowColors[theme][kind]; setStatus('颜色需要完整的 #RRGGBB；已恢复原值。'); }
                } })));
          })),
          rowWarnings.length ? h('p', { className: 'dshcp-warning', role: 'status' }, '行颜色低对比度提醒：', rowWarnings.map(function (kind) { return rowNames[kind] + ' ' + CP_SETTINGS.contrast(draft.rowColors[theme][kind], rowPage).toFixed(2) + ':1'; }).join('；'), '。仍可保存。') : h('p', { className: 'dshcp-hint' }, '当前预览背景下，行颜色全部达到 4.5:1。'))),
      h('section', { className: 'dshcp-panel' }, h('h3', null, '显示与排版'),
        h('div', { className: 'dshcp-subhead' }, '行内代码与路径'),
        h('div', { className: 'dshcp-control-row' }, h('div', null, h('strong', null, '行内语法着色'), h('small', null, '关闭后保留统一文字颜色')), h(ui.Switch, { checked: draft.syntax, label: '行内语法着色', onChange: function (value) { change('syntax', value); } })),
        h('div', { className: 'dshcp-control-row' }, h('div', null, h('strong', null, '聊天文件路径'), h('small', null, '统一工具摘要、正文文件引用、搜索结果与读取标题的路径外观')), h(ui.Switch, { checked: draft.toolPath, label: '聊天文件路径', onChange: function (value) { change('toolPath', value); } })),
        h('div', { className: 'dshcp-control-row' }, h('div', null, h('strong', null, '句子级降级'), h('small', null, '整句话被并进单个行内代码时恢复正文颜色与字体，保留胶囊底色；关闭后按完整代码渲染')), h(ui.Switch, { checked: draft.sentenceFallback, label: '句子级降级', onChange: function (value) { change('sentenceFallback', value); } })),
        h('div', { className: 'dshcp-control-row' }, h('div', null, h('strong', null, '文件标记'), h('small', null, '仅作用于识别出的文件名，不扩散到普通表达式')), h('select', { 'aria-label': '文件标记', value: draft.marker, onChange: function (event) { change('marker', event.target.value); } }, CP_SETTINGS.MARKERS.map(function (mode) { return h('option', { value: mode, key: mode }, markerNames[mode]); }))),
        h('div', { className: 'dshcp-control-row' }, h('div', null, h('strong', null, '代码块颜色'), h('small', null, '选择是否用当前色板覆盖宿主 Shiki 代码块配色')), h('select', { 'aria-label': '代码块颜色', value: draft.blockTheme, onChange: function (event) { change('blockTheme', event.target.value); } }, h('option', { value: 'host' }, '保留宿主配色'), h('option', { value: 'preset' }, '使用当前色板'))),
        h('div', { className: 'dshcp-slider-grid' }, range('字号比例', 'fontScale', .8, 1.1, .01, '×'), range('圆角', 'radius', 0, 10, 1, 'px'), range('水平内边距', 'padding', 0, .6, .01, 'em'), range('底色强度', 'bgOpacity', 0, .2, .005, '')),
        h('div', { className: 'dshcp-subhead' }, '流式与动作行增强'),
        h('div', { className: 'dshcp-control-row' }, h('div', null, h('strong', null, '思考文字彩虹刷入'), h('small', null, '新单词以固定颜色出现后淡回正文色，只保留最近少量词；不轮换单词色相，系统开启“减少动态效果”时自动停用')), h(ui.Switch, { checked: draft.thinkRainbow, label: '思考文字彩虹刷入', onChange: function (value) { setDraft(function (old) { return Object.assign({}, old, { thinkRainbow: value }); }); setStatus(''); } })),
        h('div', { className: 'dshcp-control-row' }, h('div', null, h('strong', null, '折叠动作行着色'), h('small', null, '按读取、搜索、命令、会话、代理、任务、技能等 12 类给图标和动作名上色，失败与中断优先，描述保持宿主色')), h(ui.Switch, { checked: draft.rowTint, label: '折叠动作行着色', onChange: function (value) { setDraft(function (old) { return Object.assign({}, old, { rowTint: value }); }); setStatus(''); } })),
        h('div', { className: 'dshcp-control-row' }, h('div', null, h('strong', null, '显示平滑'), h('small', null, '生成中的回复按帧连续揭示并平稳跟随底部，减少网络分块突然冒出；系统开启“减少动态效果”时自动停用')), h(ui.Switch, { checked: draft.displaySmooth, label: '显示平滑', onChange: function (value) { setDraft(function (old) { return Object.assign({}, old, { displaySmooth: value }); }); setStatus(''); } }))),
      h('details', { className: 'dshcp-panel' }, h('summary', null, '导入／导出配置'), h('p', { className: 'dshcp-hint' }, '仅导出 Code Pill 外观配置，不包含聊天内容。导入先进入草稿。'),
        h('textarea', { value: transfer, 'aria-label': '配置 JSON', spellCheck: false, placeholder: '粘贴配置 JSON，或点击导出草稿', onChange: function (event) { setTransfer(event.target.value); } }),
        h('div', { className: 'dshcp-actions' }, button('导出草稿', function () { setTransfer(CP_SETTINGS.stringify(draft)); setStatus('草稿已导出到文本框，可选中复制。'); }), button('复制配置', copyDraft), button('导入草稿', function () { try { setDraft(CP_SETTINGS.parse(transfer)); setStatus('导入成功；点击保存后应用。'); } catch (err) { setStatus('导入失败：' + err.message); } }, false, !transfer.trim()))),
    );
  }
  var FontSettings = createFontSettings(React, fontStore);
  function SettingsPage() {
    var tabState = React.useState('appearance'), tab = tabState[0], setTab = tabState[1];
    var dirtyState = React.useState(false), appearanceDirty = dirtyState[0], setAppearanceDirty = dirtyState[1];
    return h('div', { className: 'dshcp-settings' },
      h('header', { className: 'dshcp-settings-header' }, h('div', null, h('h2', null, 'Code Pill'), h('p', null, '让代码融入阅读，而不是打断阅读。')), h('span', { className: 'dshcp-local-tag' }, '本浏览器设置')),
      h('div', { className: 'dshcp-tabs', role: 'tablist', 'aria-label': 'Code Pill 设置分类' }, ['appearance', 'fonts'].map(function (id, index) {
        return h('button', { key: id, type: 'button', role: 'tab', id: 'dshcp-tab-' + id, 'aria-controls': 'dshcp-panel-' + id, 'aria-selected': tab === id, 'data-dirty': id === 'appearance' && appearanceDirty ? 'true' : undefined, tabIndex: tab === id ? 0 : -1,
          onClick: function () { setTab(id); }, onKeyDown: function (event) {
            var next = event.key === 'Home' ? 'appearance' : event.key === 'End' ? 'fonts' : /^(ArrowLeft|ArrowRight)$/.test(event.key) ? (tab === 'fonts' ? 'appearance' : 'fonts') : null;
            if (next) { event.preventDefault(); setTab(next); document.getElementById('dshcp-tab-' + next).focus(); }
          } }, ['代码外观', '字体'][index]);
      })),
      h('p', { className: 'dshcp-tab-note' }, tab === 'appearance' ? '外观修改先进入草稿，保存后应用。' : '字体与字号修改即时应用，并独立保存。'),
      h('div', { role: 'tabpanel', id: 'dshcp-panel-appearance', 'aria-labelledby': 'dshcp-tab-appearance', hidden: tab !== 'appearance' }, h(CodeAppearance, { onDirtyChange: setAppearanceDirty })),
      h('div', { role: 'tabpanel', id: 'dshcp-panel-fonts', 'aria-labelledby': 'dshcp-tab-fonts', hidden: tab !== 'fonts', 'data-dshcp-preview': '' }, tab === 'fonts' ? h(FontSettings) : null));
  }
  var registration = slots.inject('settings.section', function () {
    return slots.register({ name: 'settings.section', id: 'dsh-code-pill', order: 65, label: function () { return 'Code Pill'; } }, function () { return h(SettingsPage); });
  });
  return typeof registration === 'function' ? registration : function () {};
}


		/** 宿主路径适配器（增量）。只拥有 class/data；不创建或替换宿主子节点。
 * data 标记优先；少量 CSS-module 局部名回退均限制在已核实的组件边界内。
 * 工具行结构按 Core 0.4.0-rc.1 核对：ToolRow 根仍为 data-tool/data-variant/data-state，
 * DisclosureRow 由宿主 primitives 输出，单文件用 fileLink，多文件按钮用 fileTargetLink。
 *
 * 变更按影响范围入队，不再对整个聊天流全量重扫：
 * - queueSelf：复核单个元素；文本变化会沿祖先链复核所有候选形状的祖先
 *   （适配器只读元素自身的 textContent/title/class，祖先之外的候选不受影响）。
 * - queueTree：重扫一个子树（新增/删除节点、容器语义属性变化）。
 * - configure：请求一次全量对账（初始挂载与重新启用）。
 * 扫描即对账：子树 scope 先合并嵌套（DOM 子树不相交即嵌套），收集用单遍组合选择器；
 * 旧装饰按子树内的插件属性定位对账，不遍历全会话装饰表，开销只随变更范围增长。
 * 容器内未再命中（或归属失效）的旧装饰就地摘除；迁移的元素以 flush 时的
 * live-DOM 判定，天然不受变更记录顺序影响。关闭时直接遍历已装饰元素。
 */
function createPathRenderer(root, getConfig) {
	var CHAT_FLOW = '[data-chat-flow]';
	var CHAT_OWNER = '[data-chat-flow-kind], [data-chat-flow]';
	var TOOL_ROW = '[data-tool][data-variant]';
	var ROW = '[data-disclosure-row]';
	var applied = new Map();      // 已装饰元素 → { path, kind, marker }
	var pendingSelf = new Set();  // 待复核的候选形状元素
	var scopes = new Set();       // 待重扫的子树根
	var needFull = false;
	var ownClasses = new WeakMap();
	var firstRows = new Map();    // 工具行 → 首个 disclosure-row；单次 flush 内有效（期间无结构变化）

	function local(el, name) {
		var suffix = '_' + name;
		var list = el.classList;
		for (var i = 0; i < list.length; i++) {
			var c = list.item(i);
			if (c === name || c.endsWith(suffix)) return true;
		}
		return false;
	}
	function excluded(el) {
		return el.closest('[data-dshcp-preview], [data-message-attachments], [contenteditable], textarea, input, pre') !== null;
	}
	function pathValue(value) {
		if (typeof value !== 'string') return null;
		var s = value.trim();
		// 语义容器已证明是文件：允许空格、未知后缀、绝对路径和长路径。
		if (!s || /[\r\n\u0000-\u001f]/.test(s) || /^[a-z][\w+.-]*:\/\//i.test(s)) return null;
		return s;
	}
	function remove(el) {
		if (!applied.has(el)) return;
		applied.delete(el);
		el.classList.remove('dshcp-pill', 'dshcp-tool-path');
		ownClasses.set(el, el.getAttribute('class'));
		delete el.dataset.dshcpPath;
		delete el.dataset.dshcpBadge;
		delete el.dataset.dshcpIcon;
	}
	function apply(el, path, kind) {
		var marker = getConfig().marker;
		var old = applied.get(el);
		if (old && old.path === path && old.kind === kind && old.marker === marker && ownClasses.get(el) === el.getAttribute('class')) return;
		applied.set(el, { path: path, kind: kind, marker: marker });
		var basename = path.replace(/#L\d+(?:-L?\d+)?$/, '').split(/[\\/]/).pop();
		var extension = /\.([a-z0-9]+)$/i.exec(basename);
		var badge = detectBadge(basename);
		if (badge === null && extension !== null) badge = detectBadge('file.' + extension[1]);
		if (!el.classList.contains('dshcp-pill') || !el.classList.contains('dshcp-tool-path')) el.classList.add('dshcp-pill', 'dshcp-tool-path');
		ownClasses.set(el, el.getAttribute('class'));
		setDecoration(el, 'data-dshcp-path', path);
		// 读取卡片已经有语言栏；带宿主图标的引用不再叠加图标。
		setDecoration(el, 'data-dshcp-badge', kind !== 'read-title' && (marker === 'label' || marker === 'both') ? badge : null);
		setDecoration(el, 'data-dshcp-icon', badge !== null && kind !== 'reference' && kind !== 'read-title' && (marker === 'icon' || marker === 'both') ? badgeIconKind(badge) : null);
	}
	function inChatFlow(el) {
		return el.closest(CHAT_FLOW) !== null;
	}
	function summaryCandidate(el) {
		var tag = el.tagName;
		if (tag !== 'BUTTON' && tag !== 'A' && tag !== 'SPAN') return null;
		var row = el.closest(ROW);
		if (row === null) return null;
		var tool = row.closest(TOOL_ROW);
		// 宿主行只装饰工具行下第一个 disclosure-row，与元素级判定保持一致。
		if (tool === null || firstRowOf(tool) !== row) return null;
		if (!TOOL_PATH_VARIANTS.has(tool.dataset.variant) || tool.dataset.state === 'error' || tool.dataset.state === 'stopped') return null;
		if (local(el, 'fileLink') || (tag === 'BUTTON' && local(el, 'fileTargetLink'))) return { el: el, value: el.textContent, kind: 'summary' };
		if (local(el, 'summary') && (TOOL_PATH_VARIANTS.has(tool.dataset.tool) || detectPathLike(el.textContent))) return { el: el, value: el.textContent, kind: 'summary' };
		return null;
	}
	/** 首个 disclosure-row 身份在一次 flush 内稳定：摘要里每个嵌套 span 都是候选，
	 * 不缓存会让同一工具行被重复子树查询。 */
	function firstRowOf(tool) {
		if (!firstRows.has(tool)) firstRows.set(tool, tool.querySelector(ROW));
		return firstRows.get(tool);
	}
	function labelCandidate(el) {
		if (!el.hasAttribute('data-path-label') || !inChatFlow(el)) return null;
		return { el: el, value: el.getAttribute('title') || el.textContent, kind: 'label' };
	}
	function readTitleCandidate(el) {
		if (!local(el, 'title') || !inChatFlow(el)) return null;
		var banner = el.closest('[data-code-block-banner]');
		if (banner === null) return null;
		// 0.2.1 在读取行内输出独立 data-read；0.2.2rc1 改由行根 data-variant="read" 承载
		// （tool 包 TOOL_VARIANTS：read/read_image/web_fetch/cordis_package_inspect → "read"）。
		// 两种标记并存接受，横幅输出点在宿主 MarkdownText 内，随宿主现场回归。
		if (banner.closest('[data-read], [data-variant="read"]') === null) return null;
		return { el: el, value: el.getAttribute('title'), kind: 'read-title' };
	}
	function searchCandidate(el) {
		var search = el.closest('[data-search]');
		if (search === null || !inChatFlow(el)) return null;
		if (search.dataset.search === 'paths' && local(el, 'line') && el.childElementCount === 0) return { el: el, value: el.textContent, kind: 'search' };
		if (search.dataset.search === 'matches' && local(el, 'filePath') && el.parentElement !== null && el.parentElement.tagName === 'BUTTON') return { el: el, value: el.textContent, kind: 'search' };
		return null;
	}
	function mentionCandidate(el) {
		if (el.tagName !== 'BUTTON' || !local(el, 'fileMention') || el.hasAttribute('data-ref-chip')) return null;
		if (el.closest('[data-read], [data-search], [data-diff], [data-terminal], [data-tool]') !== null) return null;
		// code 内 fileMention 是宿主已解析的文件引用，title 可能是说明。
		if (el.parentElement !== null && el.parentElement.tagName === 'CODE') return { el: el, value: el.textContent.trim(), kind: 'reference' };
		// 图片预览成功时宿主移除 title；链接文案可能是任意别名，不能当文件路径。
		var value = el.getAttribute('title');
		if (!local(el, 'fileLink') || !value) return null;
		return { el: el, value: value, kind: 'reference' };
	}
	// CSS 只作粗筛，局部名仍须完整匹配。
	var SHAPE = /(?:^|[\s_])(?:fileLink|fileTargetLink|summary|title|fileMention|filePath|line)(?=\s|$)/;
	var COLLECT = '[data-path-label], [data-dshcp-path], [class*="fileLink"], button[class*="fileTargetLink"], '
		+ '[class*="summary"], [title][class*="title"], button[class*="fileMention"], [class*="filePath"], [class*="line"]';
	function shaped(el) {
		return applied.has(el) || el.hasAttribute('data-path-label') || SHAPE.test(el.getAttribute('class') || '');
	}
	function candidate(el) {
		if (el.tagName === 'CODE' || !shaped(el) || excluded(el)) return null;
		return mentionCandidate(el) || searchCandidate(el) || readTitleCandidate(el) || labelCandidate(el) || summaryCandidate(el);
	}
	/** 归属核验 + 装饰；owner 失效（含开关关闭）返回 false，由调用方摘除旧装饰。 */
	function adopt(hit) {
		var el = hit.el;
		var owner = el.closest(CHAT_OWNER) || el.closest(TOOL_ROW);
		if (owner === null || !owner.isConnected || !root.contains(owner) || excluded(owner) || getConfig().toolPath === false) return false;
		var path = pathValue(hit.value);
		if (path === null) return false;
		apply(el, path, hit.kind);
		return true;
	}
	// 候选与原装饰使用同一趟查询，宿主重写 class 后仍能循 data 标记完成清理。
	function collect(container) {
		if (!container.firstElementChild) return;
		var selector = container.isConnected ? COLLECT : '[data-dshcp-path]';
		for (var el of container.querySelectorAll(selector)) pendingSelf.add(el);
	}
	/** 合并嵌套的子树 scope：只保留最外层。内层 scope 元素自身仍在 pendingSelf，
	 * 其内部候选由外层 collect 覆盖，对账结果与逐棵扫描一致。 */
	function coalesce(trees) {
		var set = trees;
		var out = [];
		set.forEach(function (el) {
			for (var p = el.parentElement; p !== null; p = p.parentElement) {
				if (set.has(p)) return;
				if (p === root) break;
			}
			out.push(el);
		});
		return out;
	}
	function scanSelf(el) {
		// 脱离文档（含被直接移除或移出 root）的已装饰元素只能摘除，不能留着等以后再扫。
		if (!el.isConnected || !root.contains(el)) { remove(el); return; }
		var hit = candidate(el);
		if (hit === null || !adopt(hit)) remove(el);
	}
	// 文本和子节点更改才影响祖先的 textContent。普通 class/title 更新只复核元素自身。
	function queueSelf(el) {
		if (getConfig().toolPath !== false && shaped(el)) pendingSelf.add(el);
	}
	function queueTree(el, rowChanged) {
		if (!el || el.nodeType !== 1 || getConfig().toolPath === false || needFull) return;
		queueSelf(el);
		if (el.firstElementChild) scopes.add(el);
		if (rowChanged) {
			var tool = el.closest(TOOL_ROW);
			if (tool) scopes.add(tool);
		}
	}
	// 子树候选由共享观察器一次收集。只有行顺序变化才额外复核兄弟摘要。
	function queueRowOrder(anchor, nodes) {
		if (needFull || getConfig().toolPath === false || nodes.length === 0) return;
		var tool = anchor.closest(TOOL_ROW);
		if (!tool || scopes.has(tool)) return;
		for (var i = 0; i < nodes.length; i++) {
			var child = nodes[i];
			if (child.nodeType !== 1) continue;
			if (child.hasAttribute('data-disclosure-row') || (child.firstElementChild && child.querySelector(ROW))) {
				scopes.add(tool);
				return;
			}
		}
	}
	function clear() {
		applied.forEach(function (_, el) { remove(el); });
		pendingSelf.clear();
		scopes.clear();
		firstRows.clear();
		needFull = false;
	}
	return {
		queueSelf: queueSelf,
		selector: COLLECT,
		queueRowOrder: queueRowOrder,
		queueTree: queueTree,
		isOwnClass: function (el, current) { return ownClasses.has(el) && ownClasses.get(el) === current; },
		flush: function () {
			if (needFull) {
				needFull = false;
				collect(root);
			} else if (scopes.size) {
				for (var tree of coalesce(scopes)) collect(tree);
			}
			scopes.clear();
			pendingSelf.forEach(scanSelf);
			pendingSelf.clear();
			firstRows.clear();
		},
		configure: function (previous) {
			if (getConfig().toolPath === false) { clear(); return; }
			if (!previous || previous.toolPath === false) needFull = true;
			else if (previous.marker !== getConfig().marker) applied.forEach(function (_, el) { pendingSelf.add(el); });
		},
		hasPending: function () { return needFull || pendingSelf.size > 0 || scopes.size > 0; },
		dispose: clear
	};
}


		/**
 * 新词刷入：一个单词只有一个初始色相，短暂停留后淡回宿主色。
 * 不改 React 子节点、不等待动画再显示文本；只保留最新的少量词。
 * StaticRange 避免 nodeValue 追加重写时 Range 折叠。
 */
function createThinkInk(root, getConfig, updateFeatures) {
	var STEPS = 4;          // 满色 + 三个淡出档，不轮换色相
	var OFFSETS = 5;        // 相邻新词的固定初始颜色
	var HOLD_MS = 160;
	var STEP_MS = 80;       // 总寿命 400ms
	var MIN_TICK_MS = 50;   // 单个合并定时器，不跑逐帧 RAF
	var MAX_UNITS = 16;     // 所有思考正文/摘要共享的活跃词上限
	var MAX_CHUNK = 1200;   // 整段重挂载不播放
	var TAIL_CHARS = 128;   // 大批新增仅处理尾部，不分词整段 CoT
	var WORD_CONTEXT = 48;  // 识别跨流式批次的半个词
	var HISTORY = 120;
	var SCOPE = '[data-variant="think"][data-state="running"] :is([data-markdown-variant="compact"], [data-streaming])';
	var SCOPES = SCOPE + ', [data-dshcp-ink]';
	var checkUnits = false;
	var SKIP = '[data-dshcp-preview], pre, textarea, input';
	var NAME = 'dshcp-ink-';
	var highlights = null;
	var scopes = new Set();
	var seen = new WeakMap();
	var units = [];
	var pendingScopes = new Set();
	var pendingNodes = new Set();
	var silent = false;
	var phase = 0;
	var timerId = 0;
	var segmenter = null; // 仅在首次开启动画时创建，不给默认关闭路径增加分词初始化成本
	var media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

	function available() {
		return typeof Highlight === 'function' && typeof StaticRange === 'function'
			&& typeof CSS !== 'undefined' && CSS.highlights != null
			&& typeof CSS.supports === 'function' && CSS.supports('color', 'color-mix(in oklab, red, blue)');
	}
	function enabled() {
		return getConfig().thinkRainbow === true && available() && !(media !== null && media.matches);
	}
	function css() {
		var out = ['[data-dshcp-ink] { --dshcp-ink-base: var(--dsw-alias-label-tertiary, GrayText); }'];
		for (var s = 0; s < STEPS; s++) {
			for (var o = 0; o < OFFSETS; o++) {
				var color = 'hsl(' + (o * 72) + ' 92% var(--dshcp-ink-l, 60%))';
				var value = s === 0 ? color : 'color-mix(in oklab, ' + color + ' ' + (100 - s * 25) + '%, var(--dshcp-ink-base, var(--dsw-alias-label-tertiary, GrayText)))';
				out.push('::highlight(' + NAME + (s * OFFSETS + o) + ') { color: ' + value + '; }');
			}
		}
		return out.join('\n');
	}
	function textNodes(el) {
		var found = [];
		var walker = document.createTreeWalker(el, 4);
		for (var node = walker.nextNode(); node !== null; node = walker.nextNode()) {
			if (node.parentElement !== null && node.parentElement.closest(SKIP) === null) found.push(node);
		}
		return found;
	}
	function setBucket(unit, bucket) {
		if (unit.b === bucket) return;
		if (unit.b >= 0) highlights[unit.b].delete(unit.sr);
		highlights[bucket].add(unit.sr);
		unit.b = bucket;
	}
	function release(unit) {
		if (unit.b >= 0 && highlights !== null) highlights[unit.b].delete(unit.sr);
		unit.b = -1;
	}
	function dropUnits(node) {
		units = units.filter(function (unit) {
			if (unit.node !== node) return true;
			release(unit);
			return false;
		});
	}
	function addUnit(node, scope, start, end, now) {
		if (units.length >= MAX_UNITS) release(units.shift());
		var unit = { node: node, scope: scope, start: start, end: end, t0: now, b: -1, off: phase++ % OFFSETS,
			sr: new StaticRange({ startContainer: node, startOffset: start, endContainer: node, endOffset: end }) };
		setBucket(unit, unit.off);
		units.push(unit);
	}
	function extend(unit, end) {
		var bucket = unit.b;
		release(unit);
		unit.end = end;
		unit.sr = new StaticRange({ startContainer: unit.node, startOffset: unit.start, endContainer: unit.node, endOffset: end });
		setBucket(unit, bucket); // 同一词追加字母不换颜色、不重新计时
	}
	function ink(node, scope, start, end, now, budget) {
		if (end <= start || end - start > MAX_CHUNK || budget <= 0) return 0;
		var text = node.nodeValue;
		var tail = Math.max(start, end - TAIL_CHARS);
		var scanStart = Math.max(0, tail - WORD_CONTEXT);
		var sample = text.slice(scanStart, end);
		var words = [];
		if (segmenter !== null) {
			for (var part of segmenter.segment(sample)) {
				if (part.isWordLike) words.push({ start: scanStart + part.index, end: scanStart + part.index + part.segment.length });
			}
		} else {
			// 旧浏览器降级：英文按词，汉字/假名按短片段，仍受同一预算限制。
			var pattern = /[\u3400-\u9fff\u3040-\u30ff]{1,2}|[A-Za-z0-9_]+/g;
			for (var match = pattern.exec(sample); match !== null; match = pattern.exec(sample)) {
				words.push({ start: scanStart + match.index, end: scanStart + match.index + match[0].length });
			}
		}
		var candidates = [];
		for (var i = 0; i < words.length; i++) {
			var word = words[i];
			if (word.end <= start || word.start < tail && word.start >= start) continue;
			// 分词窗口截在长词中间时，不把旧词尾冒充新单词。
			if (word.start === scanStart && scanStart > 0 && /[\p{L}\p{N}_]/u.test(text.charAt(scanStart - 1))) continue;
			if (word.end - word.start > WORD_CONTEXT) continue;
			candidates.push(word);
		}
		var changed = 0;
		var first = Math.max(0, candidates.length - budget);
		for (var w = first; w < candidates.length; w++) {
			var candidate = candidates[w];
			if (candidate.start < start) {
				for (var u = units.length - 1; u >= 0; u--) {
					var existing = units[u];
					if (existing.node === node && existing.start === candidate.start && existing.end === start
						&& now - existing.t0 < HOLD_MS + (STEPS - 1) * STEP_MS) {
						extend(existing, candidate.end);
						changed++;
						break;
					}
				}
			} else {
				addUnit(node, scope, candidate.start, candidate.end, now);
				changed++;
			}
		}
		return changed;
	}
	function scheduleTick() {
		if (timerId !== 0 || units.length === 0) return;
		var now = performance.now();
		var delay = Infinity;
		for (var i = 0; i < units.length; i++) {
			var step = Math.floor(units[i].b / OFFSETS);
			var next = units[i].t0 + HOLD_MS + step * STEP_MS;
			delay = Math.min(delay, next - now);
		}
		timerId = setTimeout(tick, Math.max(MIN_TICK_MS, delay));
	}
	function tick() {
		timerId = 0;
		if (highlights === null) return;
		var now = performance.now();
		var keep = [];
		for (var i = 0; i < units.length; i++) {
			var unit = units[i];
			var age = now - unit.t0;
			var step = age < HOLD_MS ? 0 : 1 + Math.floor((age - HOLD_MS) / STEP_MS);
			if (step >= STEPS || !unit.node.isConnected || !scopes.has(unit.scope) || unit.node.nodeValue.length < unit.end
				|| unit.node.parentElement === null || unit.node.parentElement.closest(SKIP) !== null || unit.node.parentElement.closest(SCOPE) !== unit.scope) release(unit);
			else { setBucket(unit, step * OFFSETS + unit.off); keep.push(unit); }
		}
		units = keep;
		scheduleTick();
	}
	function addScope(el) {
		if (scopes.has(el)) return;
		scopes.add(el);
		el.setAttribute('data-dshcp-ink', '');
		var nodes = textNodes(el);
		var total = 0;
		for (var i = 0; i < nodes.length; i++) total += nodes[i].nodeValue.length;
		var history = silent || total > HISTORY;
		for (var j = 0; j < nodes.length; j++) {
			if (history) seen.set(nodes[j], nodes[j].nodeValue);
			else pendingNodes.add(nodes[j]);
		}
	}
	function dropScope(el) {
		if (!scopes.delete(el)) return;
		el.removeAttribute('data-dshcp-ink');
		units = units.filter(function (unit) { if (unit.scope !== el) return true; release(unit); return false; });
	}
	function queueScope(node) {
		if (highlights && (scopes.has(node) || node.matches(SCOPE))) pendingScopes.add(node);
	}
	function queueInside(node) {
		if (scopes.size && node.isConnected && node.closest('[data-dshcp-ink]') !== null) {
			for (var text of textNodes(node)) pendingNodes.add(text);
		}
	}
	function queueTree(node) {
		if (!highlights) return;
		queueScope(node);
		if (node.firstElementChild) for (var scope of node.querySelectorAll(SCOPES)) pendingScopes.add(scope);
		queueInside(node);
	}
	function queueText(node) {
		// 新作用域由 addScope 一次性读取，只有已标记的区域需要逐个收集增量。
		if (scopes.size) pendingNodes.add(node);
	}
	function removed() { if (units.length) checkUnits = true; }
	function flush() {
		if (highlights === null || (!checkUnits && !pendingScopes.size && !pendingNodes.size)) return;
		var now = performance.now();
		if (checkUnits) {
			checkUnits = false;
			units = units.filter(function (unit) {
				if (unit.node.isConnected && unit.scope.contains(unit.node)) return true;
				release(unit);
				return false;
			});
		}
		pendingScopes.forEach(function (el) {
			if (el.isConnected && root.contains(el) && el.matches(SCOPE) && el.closest(SKIP) === null) addScope(el);
			else dropScope(el);
		});
		pendingScopes.clear();
		var budget = MAX_UNITS;
		// 优先最新节点；所有节点仍登记历史，未获预算的旧文字不在下一批补播。
		var nodes = Array.from(pendingNodes);
		pendingNodes.clear();
		for (var i = nodes.length - 1; i >= 0; i--) {
			var node = nodes[i];
			var parent = node.parentElement;
			var scope = node.isConnected && parent !== null ? parent.closest(SCOPE) : null;
			if (scope === null || !scopes.has(scope) || parent.closest(SKIP) !== null) continue;
			var value = node.nodeValue;
			var old = seen.get(node);
			seen.set(node, value);
			if (old === value) continue;
			var appended = old !== undefined && value.length > old.length && value.startsWith(old);
			if (old !== undefined && !appended) dropUnits(node);
			budget -= ink(node, scope, appended ? old.length : 0, value.length, now, budget);
		}
		if (units.length === 0 && timerId) { clearTimeout(timerId); timerId = 0; }
		scheduleTick();
	}
	function stop() {
		if (timerId !== 0) clearTimeout(timerId);
		timerId = 0;
		for (var i = 0; i < units.length; i++) release(units[i]);
		units = [];
		scopes.forEach(function (el) { el.removeAttribute('data-dshcp-ink'); });
		scopes.clear(); pendingScopes.clear(); pendingNodes.clear(); checkUnits = false;
		if (highlights !== null && typeof CSS !== 'undefined' && CSS.highlights != null) {
			for (var b = 0; b < highlights.length; b++) {
				if (CSS.highlights.get(NAME + b) === highlights[b]) CSS.highlights.delete(NAME + b);
			}
		}
		highlights = null;
	}
	function configure() {
		if (media && typeof media.addEventListener === 'function') {
			if (getConfig().thinkRainbow && available()) media.addEventListener('change', onMediaChange);
			else media.removeEventListener('change', onMediaChange);
		}
		if (!enabled()) { stop(); return; }
		if (highlights === null) {
			if (segmenter === null && typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
			highlights = [];
			for (var b = 0; b < STEPS * OFFSETS; b++) {
				var h = new Highlight(); h.priority = 1;
				highlights.push(h); CSS.highlights.set(NAME + b, h);
			}
		}
		silent = true; queueTree(root); flush(); silent = false;
	}
	function onMediaChange() { configure(); updateFeatures(); }
	return { css: css, active: function () { return highlights !== null; }, selector: SCOPES, queueScope: queueScope, queueInside: queueInside,
		queueTree: queueTree, queueText: queueText, removed: removed, flush: flush, configure: configure,
		dispose: function () { if (media !== null && typeof media.removeEventListener === 'function') media.removeEventListener('change', onMediaChange); stop(); } };
}


		/**
 * 折叠动作行着色：让「图标 + 动作 + 完成状态」一眼能分辨。
 *
 * 标准折叠行由 DisclosureRow 渲染，技能与 Cordis 执行有独立头部，
 * 行根带 data-variant / data-tool / data-state；上下文提示按聊天 flow 定位。因此：
 * - 类别与状态着色是纯 CSS，选择器只依赖宿主的语义属性与 DisclosureRow 的固定结构，
 *   不需要观察器，也不碰任何宿主节点；
 * - 摘要末尾的完成状态词（已完成、已交付…）是文本的一部分，只能用 CSS Custom Highlight 给
 *   文字区间上色，区间用 StaticRange（nodeValue 被整体重写时 Range 会折叠）。
 * 状态词只在「其它类」行（任务、定时、目标、交付文件等）里识别，并且要求行状态与词义一致；
 * 命令/读取/写入的摘要是用户或模型写的描述与路径，不去猜。
 */
function createRowTint(root, getConfig) {
	var OWNER = ':is([data-variant], [data-tool])[data-state]';
	var ROW = OWNER + ' > div > [data-disclosure-header] > [data-disclosure-row]';
	var BASH = '[data-sample="bash"][data-variant="bash"][data-state]';
	var ROW_SELECTOR = '[data-disclosure-row]';
	var NAMES = { ok: 'dshcp-st-ok', warn: 'dshcp-st-warn', err: 'dshcp-st-err' };
	var STATE_KIND = { ok: 'ok', error: 'err', stopped: 'warn' };
	// 英文状态词必须自成一词（前面不是字母/数字，避免 incomplete、undone 这类误染）；
	// 中文词不加边界，因为宿主自己的文案就是粘连的（“交付失败”“处理失败”），
	// 但成功类只认带“已”的“已完成/已交付”，不认裸的“完成/成功”（避免“任务完成”这类描述误染）。
	var WORDS = {
		ok: /(?:已完成|已交付|(?<![\p{L}\p{N}])(?:completed|complete|done|delivered|succeeded|success|finished))$/iu,
		err: /(?:失败|错误|出错|(?<![\p{L}\p{N}])(?:failed|failure|error))$/iu,
		warn: /(?:已停止|已中断|已取消|(?<![\p{L}\p{N}])(?:stopped|interrupted|cancelled|canceled))$/iu,
	};
	var registered = false;
	var buckets = {};
	var tracked = new Map();   // 行 → [{ sr, kind }]
	var pending = new Set();

	function available() {
		return typeof Highlight !== 'undefined' && typeof StaticRange !== 'undefined'
			&& typeof CSS !== 'undefined' && CSS.highlights != null;
	}

	/** 类别/状态着色规则；开关关闭时不注入，不修改宿主属性或子节点。 */
	function css() {
		// 技能有独立卡片；工具新增提示没有 data-tool/state，只能按已核实的聊天 context 位置识别。
		var skill = '[data-tool="skill"][data-state] > div:first-of-type';
		var context = '[data-chat-flow-kind="context"] > [data-slot="conversation.chat.node"] > div > [data-disclosure-header] > [data-disclosure-row]';
		var cordis = ':is([data-tool="cordis_run"], [data-tool="cordis_stop"], [data-tool="cordis_undefine"])[data-state] > div:first-of-type';
		var lead = [ROW + ' > :first-child', BASH + ' > :first-child', skill + ' > span:first-child', context + ' > :first-child', cordis + ' > span:first-child'];
		var title = [ROW + ' > :nth-child(2) > :first-child > :first-child', BASH + ' > :last-child > :first-child > :first-child',
			skill + ' > span:last-child > :first-child > :first-child', context + ' > :nth-child(2) > :first-child > :first-child', cordis + ' > span:nth-child(2)'];
		var hoverTitle = [ROW + ':hover > :nth-child(2) > :first-child > :first-child', BASH + ':hover > :last-child > :first-child > :first-child',
			skill + ':hover > span:last-child > :first-child > :first-child', context + ':hover > :nth-child(2) > :first-child > :first-child', cordis + ':hover > span:nth-child(2)'];
		var out = [
			// 每个 owner 重设变量，防止嵌套工具行继承外层类别/失败色；未知工具有明确兜底。
			OWNER + ' { --dshcp-row-tint: var(--dshcp-row-tool); }',
			context + ' { --dshcp-row-tint: var(--dshcp-row-tool); }',
		];
		function rule(selectors, key) {
			if (selectors.length > 0) out.push(':is(' + selectors.join(', ') + ')[data-state] { --dshcp-row-tint: var(--dshcp-row-' + key + '); }');
		}
		// 先按通用 variant 分类，再按 wire 工具名细分（会话/任务等宿主仍叫 others）。
		CP_SETTINGS.ROW_CATEGORIES.forEach(function (category) {
			rule(category.variants.split(/\s+/).filter(Boolean).map(function (variant) { return '[data-variant="' + variant + '"]'; }), category.key);
		});
		CP_SETTINGS.ROW_CATEGORIES.forEach(function (category) {
			rule(category.tools.split(/\s+/).filter(Boolean).map(function (tool) { return '[data-tool="' + tool + '"]'; }), category.key);
		});
		out.push(
			OWNER.replace('[data-state]', '[data-state="error"]') + ' { --dshcp-row-tint: var(--dshcp-row-err); }',
			OWNER.replace('[data-state]', '[data-state="stopped"]') + ' { --dshcp-row-tint: var(--dshcp-row-warn); }',
			lead.join(',\n') + ' { color: var(--dshcp-row-tint); }',
			// 动作名略向宿主灰回混，悬停时回到满色；描述保持宿主色，层级不变。
			title.join(',\n') + ' { color: color-mix(in oklab, var(--dshcp-row-tint) 82%, var(--dsw-alias-label-tertiary, GrayText)); }',
			hoverTitle.join(',\n') + ' { color: var(--dshcp-row-tint); }',
			'::highlight(' + NAMES.ok + ') { color: var(--dshcp-row-ok); }',
			'::highlight(' + NAMES.warn + ') { color: var(--dshcp-row-warn); }',
			'::highlight(' + NAMES.err + ') { color: var(--dshcp-row-err); }'
		);
		return out.join('\n');
	}

	function highlightOf(kind) { return buckets[kind]; }

	function clearRow(row) {
		var records = tracked.get(row);
		if (records === undefined) return;
		for (var i = 0; i < records.length; i++) highlightOf(records[i].kind).delete(records[i].sr);
		tracked.delete(row);
	}

	/** 行所属的状态元素：行 → 头 → DisclosureRow 根 → 宿主行根。 */
	function ownerOf(row) {
		var header = row.parentElement;
		var inner = header === null ? null : header.parentElement;
		var owner = inner === null ? null : inner.parentElement;
		return owner !== null && header.hasAttribute('data-disclosure-header') && inner.tagName === 'DIV' && owner.matches(OWNER) ? owner : null;
	}

	/** 只在「其它类」与交付文件行里识别状态词：这些摘要由宿主生成。 */
	function eligibleOwner(owner) {
		return owner.dataset.variant === 'others' || owner.dataset.tool === 'present';
	}

	function titleOf(row) {
		var shimmer = row.children.length > 1 ? row.children[1] : null;
		var content = shimmer === null ? null : shimmer.firstElementChild;
		return content === null ? null : content.firstElementChild;
	}

	function wordRange(node, kind) {
		var text = node.nodeValue;
		var end = text.length;
		while (end > 0 && /\s/.test(text.charAt(end - 1))) end--;
		var match = WORDS[kind].exec(text.slice(0, end));
		if (match === null) return null;
		// 「2/4 已完成」只是进度，不是完成：分数没满就不染成功色。
		var progress = /(\d+)\s*\/\s*(\d+)\s*$/.exec(text.slice(0, match.index));
		if (kind === 'ok' && progress !== null && progress[1] !== progress[2]) return null;
		return { start: match.index, end: match.index + match[0].length };
	}

	function scanRow(row) {
		clearRow(row);
		if (!row.isConnected || !root.contains(row) || !row.hasAttribute('data-disclosure-row')) return;
		var owner = ownerOf(row);
		if (owner === null || !eligibleOwner(owner)) return;
		var kind = STATE_KIND[owner.dataset.state];
		if (typeof kind !== 'string') return;
		var title = titleOf(row);
		var records = [];
		var walker = document.createTreeWalker(row, 4);
		for (var node = walker.nextNode(); node !== null; node = walker.nextNode()) {
			if (title !== null && title.contains(node)) continue;
			var range = wordRange(node, kind);
			if (range === null) continue;
			var sr = new StaticRange({ startContainer: node, startOffset: range.start, endContainer: node, endOffset: range.end });
			highlightOf(kind).add(sr);
			records.push({ sr: sr, kind: kind });
		}
		if (records.length > 0) tracked.set(row, records);
	}

	function queueRow(el) {
		if (registered && (tracked.has(el) || el.hasAttribute('data-disclosure-row'))) pending.add(el);
	}
	// 删除和移动同样按变更子树入队，最终以当前归属为准。无需轮询历史行。
	function queueTree(node) {
		if (!registered) return;
		queueRow(node);
		if (node.firstElementChild) for (var row of node.querySelectorAll(ROW_SELECTOR)) pending.add(row);
	}
	function flush() {
		pending.forEach(scanRow);
		pending.clear();
	}

	function stop() {
		tracked.forEach(function (_, row) { clearRow(row); });
		pending.clear();
		if (registered && typeof CSS !== 'undefined' && CSS.highlights != null) {
			Object.keys(NAMES).forEach(function (kind) {
				if (CSS.highlights.get(NAMES[kind]) === buckets[kind]) CSS.highlights.delete(NAMES[kind]);
			});
		}
		registered = false;
		buckets = {};
	}

	function configure() {
		if (getConfig().rowTint !== true || !available()) {
			stop();
			return;
		}
		if (!registered) {
			Object.keys(NAMES).forEach(function (kind) { buckets[kind] = new Highlight(); CSS.highlights.set(NAMES[kind], buckets[kind]); });
			registered = true;
		}
		queueTree(root);
		flush();
	}

	return {
		css: css,
		queueTree: queueTree,
		selector: ROW_SELECTOR,
		queueRow: queueRow,
		flush: flush,
		configure: configure,
		dispose: stop,
	};
}


		/**
 * 显示平滑：保留宿主回复组件，只缓冲可见 Text 的追加内容。
 * 字符按帧揭示，承载未揭示文字的块级结构随文字一起出现；历史消息与非运行态不排队。
 * 滚动只补齐宿主没有覆盖的帧间增长，不夺回宿主或用户已经确定的视口位置。
 */
// 思考区由 think-ink 负责刷入节奏：它用 StaticRange 引用原文偏移量着色，
// RC1 的正常回复根也带 data-streaming，只排除思考行和 compact 区，避免与 StaticRange 冲突。
var DSHCP_SMOOTH_SKIP = '[aria-hidden="true"], [aria-live], [contenteditable="true"], '
	+ '[data-variant="think"], [data-markdown-variant="compact"], script, style, textarea, input';
var DSHCP_SMOOTH_MAX_FRAME_MS = 32;
var DSHCP_SMOOTH_MAX_MOVE_PX = 8;
// 超过这个距离的底部变化不是逐字增长，而是宿主或阅读器一次性移动；跟随直接落位，不拖尾。
var DSHCP_SMOOTH_SNAP_PX = 24;
var DSHCP_SMOOTH_RETIRED_LIMIT = 32;
var DSHCP_SMOOTH_HOLD_ATTR = 'data-dshcp-smooth-hold';
var DSHCP_SMOOTH_FOLLOW_ATTR = 'data-chat-following-tail';
var DSHCP_SMOOTH_FOLLOW = '[' + DSHCP_SMOOTH_FOLLOW_ATTR + ']';

function dshcpSmoothChars(text) {
	return Array.from(text);
}

function dshcpSmoothPrefix(left, right) {
	var limit = Math.min(left.length, right.length);
	var index = 0;
	while (index < limit && left[index] === right[index]) index++;
	return index;
}

/**
 * haystack 的后缀与 head 的前缀最多重合多少字符。
 * 用于识别「宿主把同一段正文拆成新节点」：新节点的开头其实已经显示过。
 */
function dshcpSmoothOverlap(haystack, head) {
	var limit = Math.min(haystack.length, head.length);
	if (limit === 0) return 0;
	var pattern = head.slice(0, limit);
	var text = haystack.slice(haystack.length - limit);
	var table = [0];
	for (var i = 1; i < pattern.length; i++) {
		var k = table[i - 1];
		while (k > 0 && pattern[i] !== pattern[k]) k = table[k - 1];
		if (pattern[i] === pattern[k]) k++;
		table[i] = k;
	}
	var matched = 0;
	for (var j = 0; j < text.length; j++) {
		while (matched > 0 && text[j] !== pattern[matched]) matched = table[matched - 1];
		if (text[j] === pattern[matched]) matched++;
		// 完整命中后继续匹配，只有末位命中才代表「新文本的前缀已经整段显示过」。
		if (matched === pattern.length) {
			if (j === text.length - 1) return limit;
			matched = table[matched - 1];
		}
	}
	return matched;
}

/**
 * 新 Text 首次登记时能从退役文字里继承多少字符。
 * 宿主重排 Markdown（内联元素、块类型变化、增量拆分）会把旧 Text 换成内容相同的新节点；
 * 只按节点身份记账会让这些节点从 0 开始揭示，用户看到整段重播。
 */
function dshcpSmoothInherit(chars, retired, full) {
	if (retired.length === 0) return 0;
	var text = full !== undefined ? full : chars.join('');
	var best = 0;
	for (var i = retired.length - 1; i >= 0; i--) {
		var record = retired[i];
		if (text.length <= record.text.length && record.text.indexOf(text) !== -1) return chars.length;
		if (text.startsWith(record.text)) { if (record.shown > best) best = record.shown; continue; }
		var overlap = dshcpSmoothOverlap(record.visible, chars);
		if (overlap > best) best = overlap;
	}
	return best;
}

function dshcpSmoothRunning(node) {
	return !!(node && node.data && node.data.status === 'running');
}

/**
 * 承载待揭示文字的块级结构：代码块、引用、列表项、表格、标题等。
 * 这些容器在文字出现前先成形，会让用户先看到一整块空格式，再等到字。
 * 行内 <code> 不在此列：它的胶囊由行内内容撑开，本身不会提前占版面。
 */
var DSHCP_SMOOTH_BLOCKS = 'pre, blockquote, ul, ol, li, table, figure, h1, h2, h3, h4, h5, h6, hr';

/** One owner for text reveal and scroll follow, so both advance in the same frame. */
function createDshcpSmoothEngine(root, options) {
	var records = new WeakMap();
	var remaining = 0; // 所有待揭示码点数，按节点差额维护。
	var pending = new Set();
	var ownWrites = new WeakMap();
	var retired = [];
	var observer = null;
	var resize = null;
	var port = null;
	var active = false;
	var running = false;
	var rafId = 0;
	var lastFrame = null;
	var debt = 0;
	var following = false;
	var detachedByUser = false;
	var lastScrollTop = 0;
	var position = 0;
	var velocity = 0;
	var pointerDown = false;
	var disposed = false;
	var markerObserver = null;
	var markers = new Set();

	function playable(node, value) {
		if (value.trim() === '') return false;
		var parent = node.parentElement;
		return parent !== null && root.contains(parent) && parent.closest(DSHCP_SMOOTH_SKIP) === null;
	}
	function revealable(node) {
		return playable(node, node.nodeValue);
	}
	function forEachText(from, callback) {
		if (from.nodeType === 3) { callback(from); return; }
		if (from.nodeType !== 1) return;
		var walker = document.createTreeWalker(from, 4);
		for (var node = walker.nextNode(); node !== null; node = walker.nextNode()) callback(node);
	}
	function write(node, value) {
		var before = node.nodeValue;
		if (before === value) return;
		var queue = ownWrites.get(node);
		if (queue === undefined) { queue = []; ownWrites.set(node, queue); }
		queue.push({ before: before, after: value });
		node.nodeValue = value;
	}
	/**
	 * 判断某条 characterData 记录是否由本引擎写入造成。
	 * 只看实时 nodeValue 会在同一批多条记录时把宿主写入误判成自身写入，
	 * 提前消费标记后把截断值当成宿主完整文本，尾部内容会永久丢失。
	 * 因此按 (写入前值, 写入后值) 精确配对。
	 */
	function ownWrite(node, before, after) {
		var queue = ownWrites.get(node);
		if (queue === undefined) return false;
		for (var i = 0; i < queue.length; i++) {
			if (queue[i].before === before && queue[i].after === after) {
				queue.splice(i, 1);
				if (!queue.length) ownWrites.delete(node);
				return true;
			}
		}
		return false;
	}
	function drop(node) {
		var record = records.get(node);
		if (record && pending.has(node)) remaining -= record.chars.length - record.shown;
		release(node);
		records.delete(node);
		pending.delete(node);
		ownWrites.delete(node);
	}
	/**
	 * 块级结构保持：宿主先交出代码块、引用、列表这类结构，正文却还在逐字揭示时，
	 * 用户会先看到一个尚无一字的空格式，再等字追上来，观感割裂。
	 * 这里给「还没有任何可见文字」的块加标记，由 CSS 隐藏内容但保留挂载与布局：
	 * 宿主 DOM、React 与选择器都不受影响，一旦块内出现文字就立刻撤下。
	 */
	var held = new Set();
	function blockOf(node) {
		var parent = node.parentElement;
		if (parent === null) return null;
		var block = parent.closest(DSHCP_SMOOTH_BLOCKS);
		return block !== null && block !== root && root.contains(block) ? block : null;
	}
	function applyHold(block, wanted) {
		if (wanted) {
			if (held.has(block)) return;
			held.add(block);
			block.setAttribute(DSHCP_SMOOTH_HOLD_ATTR, '');
			return;
		}
		if (!held.has(block)) return;
		held.delete(block);
		block.removeAttribute(DSHCP_SMOOTH_HOLD_ATTR);
	}
	// 同批写完再检查新块，避免看见同一块内尚未截断的兄弟 Text。
	var dirtyBlocks = new Set();
	function hold(node) {
		var block = blockOf(node);
		if (block !== null && !held.has(block)) dirtyBlocks.add(block);
	}
	function release(node) {
		if (!held.size) return;
		var block = node.parentElement;
		while (block && block !== root && held.size) {
			if (held.has(block)) applyHold(block, false);
			block = block.parentElement;
		}
	}
	function refreshHolds() {
		dirtyBlocks.forEach(function (block) {
			applyHold(block, block.isConnected && root.contains(block) && block.textContent.trim() === '');
		});
		dirtyBlocks.clear();
	}
	function releaseAll() {
		held.forEach(function (block) {
			block.removeAttribute(DSHCP_SMOOTH_HOLD_ATTR);
		});
		held.clear();
		dirtyBlocks.clear();
	}
	/**
	 * 节点被宿主移除前，把它已显示的文字交给退役池，再丢弃本节点缓冲。
	 */
	function restoreText(node) {
		var record = records.get(node);
		if (record && record.visible !== record.full && node.nodeValue === record.visible) node.nodeValue = record.full;
	}
	function retire(node) {
		if (!records.has(node)) return;
		remember(records.get(node));
		restoreText(node);
		drop(node);
	}
	/**
	 * 记录一段已显示文字，供之后被宿主替换出的新节点继承进度。
	 * 只记已显示部分：尚未揭示的内容仍算新内容，之后照常逐帧展开。
	 */
	function remember(record) {
		if (record === undefined || record.shown <= 0) return;
		var visible = record.chars.slice(0, record.shown);
		retired.push({ visible: visible, shown: record.shown, text: record.visible });
		if (retired.length > DSHCP_SMOOTH_RETIRED_LIMIT) retired.shift();
	}
	function settle(node) {
		var chars = dshcpSmoothChars(node.nodeValue);
		records.set(node, { chars: chars, full: node.nodeValue, shown: chars.length, visible: node.nodeValue });
	}
	function enqueue(node, full) {
		if (!playable(node, full)) {
			// 宿主清空或改成空白：丢掉缓冲，不把旧文字写回去。
			drop(node);
			return;
		}
		var previous = records.get(node);
		if (previous && pending.has(node)) remaining -= previous.chars.length - previous.shown;
		var record;
		if (previous !== undefined && full === previous.full) {
			// React 可能重复提交同一完整值，保留当前进度与已拆分的码点。
			record = previous;
		} else if (previous !== undefined && full.length > previous.full.length && full.startsWith(previous.full)) {
			// 追加快路径：只拆分新增尾部，复用码点数组与已显示文字，开销随增量增长。
			// 不变量：visible 恒等于 chars 前 shown 个码点的拼接。
			var tail = dshcpSmoothChars(full.slice(previous.full.length));
			for (var i = 0; i < tail.length; i++) previous.chars.push(tail[i]);
			previous.full = full;
			record = previous;
		} else {
			var chars = dshcpSmoothChars(full);
			var shown = previous === undefined
				? dshcpSmoothInherit(chars, retired, full)
				: Math.min(previous.shown, dshcpSmoothPrefix(previous.chars, chars));
			record = { chars: chars, full: full, shown: shown, visible: chars.slice(0, shown).join('') };
			records.set(node, record);
		}
		remaining += record.chars.length - record.shown;
		if (record.shown < record.chars.length) pending.add(node);
		else pending.delete(node);
		write(node, record.visible);
		// 只有整段还一个字都没露出来时才让块不可见；一旦有字，格式和字同时可见。
		if (record.shown > 0) release(node);
		else if (record.shown < record.chars.length) hold(node);
	}
	function visit(from, reveal, touched) {
		forEachText(from, function (node) {
			if (touched && touched.has(node)) return;
			// 同一 Text 在回复内迁移时，其实时值可能只是插件已揭示的前缀。
			var record = records.get(node);
			if (record) {
				if (!playable(node, record.full)) retire(node);
				else if (!record.shown) hold(node);
				return;
			}
			if (reveal) enqueue(node, node.nodeValue);
			else if (revealable(node)) settle(node);
		});
	}
	function forget(from) {
		if (root.contains(from)) return;
		if (held.size && from.nodeType === 1) {
			applyHold(from, false);
			for (var block of from.querySelectorAll('[' + DSHCP_SMOOTH_HOLD_ATTR + ']')) applyHold(block, false);
		}
		forEachText(from, retire);
	}
	function reveal(dtMs) {
		var count = remaining;
		if (count === 0 || dtMs <= 0) return;
		// 运行时按积压自适应追赶；回合结束后用有界时间排空，不在结尾停住打字。
		var speed = running ? Math.min(600, 90 + Math.pow(count, 1.25) * 0.85)
			: Math.max(180, count / 0.42);
		var accumulated = debt + speed * dtMs / 1000;
		var amount = Math.min(count, Math.floor(accumulated));
		if (!running) amount = Math.min(amount, 400);
		debt = amount >= count ? 0 : accumulated - amount;
		if (amount <= 0) return;
		for (var node of pending) {
			if (amount <= 0) break;
			var record = records.get(node);
			if (!node.isConnected || !root.contains(node)) { retire(node); continue; }
			var take = Math.min(amount, record.chars.length - record.shown);
			var chunk = record.chars.slice(record.shown, record.shown + take).join('');
			// 只拼新码点。长行上 appendData 会把大量排版工作带进 Chromium 的 RAF。
			record.visible += chunk;
			write(node, record.visible);
			record.shown += take;
			remaining -= take;
			amount -= take;
			if (held.size && chunk.trim()) release(node);
			if (record.shown >= record.chars.length) pending.delete(node);
		}
	}
	function distanceToBottom() {
		return port === null ? 0 : port.scrollHeight - port.scrollTop - port.clientHeight;
	}
	/**
	 * 宿主是否正在自己跟随回复尾部。
	 * 宿主把跟随意图写在会话根本身（`data-chat-following-tail`），它有自己的
	 * ResizeObserver 与落位逻辑。本插件的逐字揭示本来就会让高度缓慢增长，
	 * 宿主据此跟随已经足够平滑；此时插件再写 scrollTop 只会和宿主互相打断。
	 */
	function hostFollowsTail() {
		if (port === null) return false;
		return markers.size > 0 || root.closest(DSHCP_SMOOTH_FOLLOW) !== null;
	}
	// Core 的 ChatView 标记在 chat-flow 祖先链上，直接读取即可。缺少该结构时
	// 兼容端口内的其它标记位置，只在挂载时查一次端口，此后只检查变化的子树。
	function watchMarkers() {
		if (!port || root.closest('[data-chat-flow]')) return;
		for (var el of port.querySelectorAll(DSHCP_SMOOTH_FOLLOW)) markers.add(el);
		markerObserver = new MutationObserver(function (changes) {
			if (!port) return;
			for (var change of changes) {
				if (change.type === 'attributes') {
					if (change.target.hasAttribute(DSHCP_SMOOTH_FOLLOW_ATTR)) markers.add(change.target);
					else markers.delete(change.target);
				} else for (var added of change.addedNodes) {
					if (added.nodeType !== 1) continue;
					if (added.hasAttribute(DSHCP_SMOOTH_FOLLOW_ATTR)) markers.add(added);
					if (added.firstElementChild) for (var marker of added.querySelectorAll(DSHCP_SMOOTH_FOLLOW)) markers.add(marker);
				}
			}
			markers.forEach(function (marker) { if (!port.contains(marker)) markers.delete(marker); });
		});
		markerObserver.observe(port, { childList: true, subtree: true, attributeFilter: [DSHCP_SMOOTH_FOLLOW_ATTR] });
	}
	/**
	 * 底部跟随：只补宿主没有负责的那部分增长。
	 * 宿主在跟随时所有权归宿主，本引擎不轮询位置，也不写 scrollTop；
	 * 宿主不跟随时（用户已离开底部，或宿主没有该机制）才用阻尼补齐，
	 * 且底部变化幅度超过逐字增长量时一律让位，不去夺回宿主或阅读器的落位结果。
	 */
	function follow(dtMs) {
		if (!following || port === null) return true;
		// 宿主即便暂未落底也不等待它。排空后不再挂空转帧或读布局。
		if (hostFollowsTail()) { velocity = 0; return true; }
		var target = Math.max(0, port.scrollHeight - port.clientHeight);
		position = port.scrollTop;
		var delta = target - position;
		if (Math.abs(delta) < 0.5) {
			position = target;
			velocity = 0;
			return true;
		}
		// 一次变化超过单帧逐字增长：宿主或阅读器已经整体移动过视口，交还给它，不抢。
		if (Math.abs(delta) > DSHCP_SMOOTH_SNAP_PX) {
			velocity = 0;
			following = false;
			return true;
		}
		if (dtMs <= 0) return false;
		var dt = dtMs / 1000;
		velocity += (delta * 130 - velocity * 24) * dt;
		var next = position + velocity * dt;
		// 浏览器会量化 scrollTop。尾差不足一个像素时也要能收敛，不能无限挂帧。
		if (Math.abs(next - position) < 1) next = position + Math.sign(delta);
		next = Math.max(position - DSHCP_SMOOTH_MAX_MOVE_PX, Math.min(position + DSHCP_SMOOTH_MAX_MOVE_PX, next));
		if (delta >= 0 ? next >= target : next <= target) {
			next = target;
			velocity = 0;
		}
		port.scrollTop = Math.max(0, next);
		var actual = port.scrollTop;
		return actual === position || Math.abs(target - actual) < 0.5;
	}
	function finish() {
		stop(false);
		options.onSettled();
	}
	function maybeFinish() {
		if (!active || running || pending.size > 0) return;
		if (!following || port === null || hostFollowsTail() || Math.abs(port.scrollHeight - port.clientHeight - port.scrollTop) < 0.5) finish();
	}
	function frame(now) {
		rafId = 0;
		if (!active || disposed) return;
		var elapsed = lastFrame === null ? 0 : Math.max(0, Math.min(DSHCP_SMOOTH_MAX_FRAME_MS, now - lastFrame));
		lastFrame = now;
		reveal(elapsed);
		var followed = follow(elapsed);
		if (!running && pending.size === 0 && followed) { finish(); return; }
		if (pending.size > 0 || !followed) schedule();
		else lastFrame = null;
	}
	function schedule() {
		if (!active || disposed || rafId !== 0) return;
		rafId = requestAnimationFrame(frame);
	}
	function onWheel(event) {
		if (port === null) return;
		if (event.deltaY < 0) {
			// 用户明确向上阅读：记录意图，近距离回弹的 scroll 不能立刻夺回。
			following = false;
			detachedByUser = true;
		} else if (hostFollowsTail() || distanceToBottom() <= 32) {
			following = true;
			detachedByUser = false;
			velocity = 0;
		}
	}
	function onPointerDown() { pointerDown = true; }
	function onPointerUp() { pointerDown = false; }
	function onScroll() {
		if (port === null) return;
		// 宿主每帧落位也会触发 scroll，不能在事件中反过来强制读取布局。
		if (hostFollowsTail()) {
			if (pointerDown) following = false;
			return;
		}
		var current = port.scrollTop;
		var distance = port.scrollHeight - current - port.clientHeight;
		var atBottom = distance <= 32;
		var movedUp = current < lastScrollTop - 1;
		if (!pointerDown && distance <= 1 && current > lastScrollTop) detachedByUser = false;
		lastScrollTop = current;
		if (pointerDown) { following = false; return; }
		if (atBottom && !detachedByUser) {
			following = true;
			return;
		}
		// 离开底部、拖动或用户手动上滚：停止跟随，直到真正回到底部。
		if (!atBottom || movedUp) {
			following = false;
			detachedByUser = true;
		}
	}
	function detachPort() {
		if (markerObserver) markerObserver.disconnect();
		markerObserver = null;
		markers.clear();
		if (port === null) return;
		port.removeEventListener('wheel', onWheel);
		port.removeEventListener('pointerdown', onPointerDown);
		port.removeEventListener('scroll', onScroll);
		window.removeEventListener('pointerup', onPointerUp);
		window.removeEventListener('pointercancel', onPointerUp);
		port = null;
	}
	function attachPort() {
		port = root.closest('[data-conversation-scroll]');
		watchMarkers();
		var ownedByHost = hostFollowsTail();
		following = port !== null && (ownedByHost || distanceToBottom() <= 80);
		detachedByUser = false;
		lastScrollTop = port === null || ownedByHost ? 0 : port.scrollTop;
		velocity = 0;
		if (port === null) return;
		port.addEventListener('wheel', onWheel, { passive: true });
		port.addEventListener('pointerdown', onPointerDown, { passive: true });
		port.addEventListener('scroll', onScroll, { passive: true });
		window.addEventListener('pointerup', onPointerUp, { passive: true });
		window.addEventListener('pointercancel', onPointerUp, { passive: true });
	}
	function hostChanges(mutations) {
		// 逆序用下一条 oldValue 还原每次写入的真实后值，再取每个节点最后一次宿主提交。
		var touched = new Map();
		var next = mutations.length > 1 ? new Map() : null;
		for (var i = mutations.length - 1; i >= 0; i--) {
			var mutation = mutations[i], node = mutation.target;
			if (mutation.type === 'characterData') {
				var after = next && next.has(node) ? next.get(node) : node.nodeValue;
				if (next) next.set(node, mutation.oldValue);
				if (!ownWrite(node, mutation.oldValue, after) && !touched.has(node)) touched.set(node, after);
			}
		}
		return touched;
	}
	function onMutations(mutations) {
		if (!active) return;
		// 最常见的批次是上个揭示帧自己的单次写入，直接消费配对标记。
		if (mutations.length === 1 && mutations[0].type === 'characterData') {
			var only = mutations[0];
			if (ownWrite(only.target, only.oldValue, only.target.nodeValue)) return;
		}
		var touched = hostChanges(mutations), added = [];
		// 以宿主提交顺序处理结构，让退役文字先于新节点进入继承池。
		for (var mutation of mutations) {
			if (mutation.type !== 'childList') continue;
			if (held.size && mutation.removedNodes.length) {
				var block = mutation.target.closest('[' + DSHCP_SMOOTH_HOLD_ATTR + ']');
				if (block && !block.firstChild) applyHold(block, false);
			}
			for (var removed of mutation.removedNodes) forget(removed);
			for (var grown of mutation.addedNodes) added.push(grown);
		}
		touched.forEach(function (value, node) {
			var previous = records.get(node);
			if (previous && !value.startsWith(previous.visible)) remember(previous);
		});
		for (var addedNode of added) if (root.contains(addedNode)) visit(addedNode, running, touched);
		// 保持多个 Text 同批到达时的原始揭示顺序。
		if (touched.size) for (var m of mutations) {
			if (m.type !== 'characterData' || !touched.has(m.target)) continue;
			var value = touched.get(m.target);
			touched.delete(m.target);
			if (root.contains(m.target)) enqueue(m.target, value);
		}
		if (dirtyBlocks.size) refreshHolds();
		if (pending.size > 0) schedule();
		else maybeFinish();
	}
	function begin(isRunning) {
		if (active || disposed) return;
		active = true;
		running = isRunning;
		debt = 0;
		lastFrame = null;
		// 进入会话时才挂载的运行中回复已经写好了一段：这是用户眼前的既有内容，
		// 不是刚到达的新分块。从整段已显示开始，只有之后真正到达的文字才揭示。
		visit(root, false);
		attachPort();
		observer = new MutationObserver(onMutations);
		observer.observe(root, { childList: true, characterData: true, characterDataOldValue: true, subtree: true });
		if (typeof ResizeObserver === 'function') {
			resize = new ResizeObserver(function () { if (active && following && !hostFollowsTail()) schedule(); });
			resize.observe(root);
		}
		if (pending.size > 0 || following) schedule();
		else maybeFinish();
	}
	function stop(restore) {
		if (rafId !== 0) cancelAnimationFrame(rafId);
		rafId = 0;
		lastFrame = null;
		if (observer !== null) {
			// 关闭与宿主清空可能发生在同一任务，尤其是可见前缀也恰好为空时。
			// 末次未送达的宿主写入优先，不能用上次缓存覆盖。
			if (restore && pending.size) hostChanges(observer.takeRecords()).forEach(function (_, node) { pending.delete(node); });
			observer.disconnect();
		}
		if (resize !== null) resize.disconnect();
		observer = null;
		resize = null;
		detachPort();
		// 保持标记一律在这里撤下：缓冲区的生命周期结束，格式必须和完整文字一起可见。
		if (restore) pending.forEach(restoreText);
		releaseAll();
		pending.clear();
		remaining = 0;
		records = new WeakMap();
		ownWrites = new WeakMap();
		retired.length = 0;
		active = false;
		running = false;
		debt = 0;
		velocity = 0;
		following = false;
		detachedByUser = false;
		pointerDown = false;
	}
	return {
		setState: function (enabled, isRunning) {
			if (disposed) return;
			if (!enabled) { stop(true); return; }
			// React 的结算布局效果可能早于最后一批 MutationObserver 通知。
			if (running && !isRunning && observer) {
				var finalBatch = observer.takeRecords();
				if (finalBatch.length) onMutations(finalBatch);
			}
			running = isRunning;
			if (!active) { begin(isRunning); return; }
			if (pending.size > 0 || following) schedule();
			else maybeFinish();
		},
		dispose: function () {
			if (disposed) return;
			disposed = true;
			stop(true);
		}
	};
}

function createDshcpSmoothComponent(React, Inner, patch) {
	function SmoothAssistantNodeView(props) {
		var rootRef = React.useRef(null);
		var engineRef = React.useRef(null);
		var running = dshcpSmoothRunning(props.node);
		var runningRef = React.useRef(running);
		runningRef.current = running;
		var engagedState = React.useState(running);
		var engaged = engagedState[0], setEngaged = engagedState[1];
		var active = running || engaged;
		var onSettled = React.useCallback(function () {
			if (!runningRef.current) setEngaged(false);
		}, []);
		React.useLayoutEffect(function () {
			if (running) setEngaged(true);
		}, [running]);
		React.useLayoutEffect(function () {
			if (!active || patch.retired) return;
			var engine = createDshcpSmoothEngine(rootRef.current, { onSettled: onSettled });
			engineRef.current = engine;
			patch.owners.add(engine);
			return function () { patch.owners.delete(engine); engine.dispose(); engineRef.current = null; };
		}, [active, onSettled]);
		React.useLayoutEffect(function () {
			if (engineRef.current !== null) engineRef.current.setState(active, running);
		}, [active, running]);
		return React.createElement('div', { ref: rootRef, 'data-dshcp-smooth-root': '', style: { minWidth: 0 } }, React.createElement(Inner, props));
	}
	SmoothAssistantNodeView.displayName = 'CodePillSmoothAssistant';
	return SmoothAssistantNodeView;
}

/** Swap only the built-in assistant row; disabling restores its exact component. */
function installDisplaySmoothing(ctx, store) {
	var slots = typeof ctx.get === 'function' ? ctx.get('slots') : ctx.slots;
	if (!slots) {
		if (typeof ctx.inject !== 'function') return function () {};
		var waiting = ctx.inject(['slots'], function (child) {
			child.effect(function () { return installDisplaySmoothing(child, store); }, 'dsh-code-pill: deferred display smoothing');
		});
		return function () { waiting.dispose(); };
	}
	if (typeof slots.inject !== 'function' || typeof slots.entries !== 'function') return function () {};
	var React;
	try { React = require('react'); } catch (err) { return function () {}; }
	if (!React || !['createElement', 'useRef', 'useState', 'useCallback', 'useLayoutEffect'].every(function (key) {
		return typeof React[key] === 'function';
	})) return function () {};
	var media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
	var registration = slots.inject('conversation.chat.node', function () {
		var enabled = false;
		var patched = new Map();
		var disposed = false;
		function unwrap(patch, entry) {
			patch.retired = true;
			if (entry.component === patch.wrapped) entry.component = patch.original;
			patch.owners.forEach(function (engine) { engine.dispose(); });
			patch.owners.clear();
			patched.delete(entry);
		}
		function wrappable(component) {
			return typeof component === 'function' || (component && typeof component === 'object' && '$$typeof' in component);
		}
		function wrapAll() {
			if (!enabled || disposed) return;
			var entries = new Set(slots.entries('conversation.chat.node'));
			// 热更新会撤销单个条目，不能等到整个插件卸载才释放旧引擎。
			patched.forEach(function (patch, entry) {
				if (!entries.has(entry) || entry.component !== patch.wrapped) unwrap(patch, entry);
			});
			for (var entry of entries) {
				if (!entry.options || entry.options.key !== 'assistant-step') continue;
				var current = entry.component;
				if (patched.has(entry) || !wrappable(current)) continue;
				// 每次启用都新建包装组件：复用上一次的组件类型会让 React 复用已挂载、
				// 但引擎已随关闭销毁的实例，平滑会静默失效。
				var patch = { original: current, owners: new Set(), retired: false };
				patch.wrapped = createDshcpSmoothComponent(React, current, patch);
				entry.component = patch.wrapped;
				patched.set(entry, patch);
			}
		}
		var offSlots = null;
		var watchingMedia = false;
		function sync() {
			if (disposed) return;
			var requested = !!store && typeof store.getSnapshot === 'function' && store.getSnapshot().displaySmooth === true;
			if (requested !== watchingMedia && media && typeof media.addEventListener === 'function') {
				if (requested) media.addEventListener('change', sync);
				else media.removeEventListener('change', sync);
				watchingMedia = requested;
			}
			var next = requested && !(media && media.matches);
			if (next === enabled) return;
			enabled = next;
			if (!enabled) {
				if (offSlots) offSlots();
				offSlots = null;
				patched.forEach(unwrap);
			} else {
				if (typeof ctx.on === 'function') offSlots = ctx.on('slots/changed', function (key) {
					if (key === 'conversation.chat.node') wrapAll();
				});
				wrapAll();
			}
		}
		var offStore = store && typeof store.subscribe === 'function' ? store.subscribe(sync) : function () {};
		sync();
		return function () {
			disposed = true;
			offStore();
			if (offSlots) offSlots();
			if (watchingMedia) media.removeEventListener('change', sync);
			patched.forEach(unwrap);
		};
	});
	return typeof registration === 'function' ? registration : function () {};
}


		var PLUGIN_ID = "dsh-code-pill";
		var HIGHLIGHT_KEYS = ["kwc", "kwd", "str", "com", "num", "fn", "typ", "cst", "prm"];
		// 配置文件类徽章使用独立图标形状（styles.css 的 [data-dshcp-icon="config"]）。
		var CONFIG_BADGES = new Set(["JSON", "YAML", "TOML", "INI", "ENV", "CFG", "PROPS"]);
		// 宿主把 read/write/edit 工具行的文件路径渲染成行摘要（按钮/文本），
		// 不是 <code>：只有行根同时带 data-tool 与 data-variant，才认作工具行。
		var TOOL_PATH_VARIANTS = new Set(["read", "write", "edit"]);

		/** 徽章 → 图标类别；渲染层与设置页预览共用，避免两处各写一份判断。 */
		function badgeIconKind(badge) {
			return badge !== null && CONFIG_BADGES.has(badge) ? "config" : "file";
		}

		function injectStyles() {
			var previous = document.querySelector('style[data-plugin-css="' + PLUGIN_ID + '"]');
			if (previous !== null) previous.remove();
			var tag = document.createElement("style");
			tag.dataset.pluginCss = PLUGIN_ID;
			(document.head || document.body).appendChild(tag);
			return tag;
		}

		function setDecoration(el, name, value) {
			if (value === null) {
				if (el.hasAttribute(name)) el.removeAttribute(name);
			} else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
		}

		function startRendering(store) {
			if (typeof document === "undefined" || document.body === null) return function () {};
			// 设置页与聊天分属不同子树，聊天切换也会替换 flow 根。
			var root = document.body;
			var registry = typeof Highlight === 'function' && typeof CSS !== 'undefined' ? CSS.highlights : null;
			var style = injectStyles();
			var pending = new Set();
			var decorated = new Map();
			var codeClasses = new WeakMap();
			// 工具行路径：待扫描的行根与已装饰的路径宿主。
			var paths = createPathRenderer(root, function () { return config; });
			var ink = createThinkInk(root, function () { return config; }, updateFeatures);
			var rows = createRowTint(root, function () { return config; });
			var scheduled = false;
			var rafId = 0;
			var config;
			var disposed = false;
			var off = function () {};

			var highlights = null;
			function configureSyntax(enabled) {
				if (!registry || enabled === (highlights !== null)) return;
				if (!enabled) {
					for (var key of HIGHLIGHT_KEYS) {
						if (registry.get('dshcp-' + key) === highlights[key]) registry.delete('dshcp-' + key);
					}
					highlights = null;
					return;
				}
				highlights = {};
				for (var k of HIGHLIGHT_KEYS) {
					var h = new Highlight();
					highlights[k] = h;
					registry.set("dshcp-" + k, h);
				}
			}

			function dropRanges(record) {
				if (record.ranges === null) return;
				for (var entry of record.ranges) highlights[entry[0]].delete(entry[1]);
				record.ranges = null;
			}

			function cleanupCode(code) {
				pending.delete(code);
				var record = decorated.get(code);
				// 设置预览也使用同一 class，但只撤销本 renderer 实际装饰的元素。
				if (record === undefined) return;
				dropRanges(record);
				decorated.delete(code);
				delete code.dataset.dshcpText;
				delete code.dataset.dshcpBadge;
				delete code.dataset.dshcpIcon;
				delete code.dataset.dshcpSentence;
				code.classList.remove("dshcp-pill");
				codeClasses.set(code, code.getAttribute("class"));
			}

			function process(code) {
				var node = code.firstChild;
				var leaf = node !== null && node.nodeType === 3 && node.nextSibling === null;
				if (!code.isConnected || !root.contains(code) || code.closest("pre, a, button, [data-dshcp-preview]") !== null
					|| (code.firstElementChild !== null && code.querySelector("button, a, svg") !== null)) {
					cleanupCode(code);
					return;
				}
				var text = leaf ? node.data : code.textContent;
				var record = decorated.get(code);
				var changed = record === undefined || record.text !== text;
				if (record === undefined) {
					record = { text: null, node: null, inline: null, sentence: false, checkSentence: null, syntax: false, ranges: null };
					decorated.set(code, record);
				}
				if (!code.classList.contains('dshcp-pill')) {
					code.classList.add('dshcp-pill');
					codeClasses.set(code, code.getAttribute('class'));
				}
				var checkSentence = config.sentenceFallback === true;
				if (changed || record.checkSentence !== checkSentence) {
					record.sentence = checkSentence && detectSentenceFallback(text);
					record.checkSentence = checkSentence;
				}
				if (changed) {
					record.text = text;
					record.inline = null;
					setDecoration(code, 'data-dshcp-text', text);
				}
				var syntax = config.syntax && highlights !== null && leaf && !record.sentence;
				var marker = config.marker;
				if (!record.sentence && (syntax || marker !== 'off') && record.inline === null) record.inline = detectInlineContext(text);
				var badge = !record.sentence && record.inline !== null ? record.inline.badge : null;
				setDecoration(code, 'data-dshcp-sentence', record.sentence ? '' : null);
				setDecoration(code, 'data-dshcp-badge', marker === 'label' || marker === 'both' ? badge : null);
				setDecoration(code, 'data-dshcp-icon', badge !== null && (marker === 'icon' || marker === 'both') ? badgeIconKind(badge) : null);
				// 同值的新 Text 要重新锚定。仅变更标记或色板时保留现有区间。
				var textNode = leaf ? node : null;
				if (!changed && record.syntax === syntax && record.node === textNode
					&& (record.ranges === null || (!record.ranges[0][1].collapsed && record.ranges[0][1].startContainer === node))) return;
				dropRanges(record);
				record.syntax = syntax;
				record.node = textNode;
				if (!syntax || record.inline.mode === 'plain' || text.length === 0) return;
				try {
					for (var t of tokenizeRanges(text, record.inline.mode === 'shell')) {
						var range = document.createRange();
						range.setStart(node, t.start);
						range.setEnd(node, t.end);
						if (record.ranges === null) record.ranges = [];
						record.ranges.push([t.cls, range]);
						highlights[t.cls].add(range);
					}
				} catch (err) {
					if (typeof console !== 'undefined' && console.warn) console.warn('dsh-code-pill: tokenize failed', err);
				}
			}

			function schedule() {
				if (disposed || scheduled || (pending.size === 0 && !paths.hasPending())) return;
				scheduled = true;
				rafId = requestAnimationFrame(function () {
					scheduled = false;
					rafId = 0;
					pending.forEach(process);
					pending.clear();
					paths.flush();
				});
			}

			function queueCodes(node) {
				if (node.tagName === 'CODE') pending.add(node);
				if (node.firstElementChild) for (var code of node.querySelectorAll('code')) pending.add(code);
			}
			// 四条管线共用一次候选查询。未命中时（例如侧栏文本）到此为止。
			var contentSelector, treeSelector;
			function queueCandidate(el) {
				if (el.tagName === 'CODE') pending.add(el);
				if (config.toolPath) paths.queueSelf(el);
				if (config.rowTint) rows.queueRow(el);
			}
			function queueContent(nodes, el) {
				for (var hit = el.closest(contentSelector); hit; hit = hit.parentElement && hit.parentElement.closest(contentSelector)) {
					queueCandidate(hit);
					if (nodes && hit.hasAttribute('data-dshcp-ink')) {
						for (var node of nodes) ink.queueText(node);
						nodes = null;
					}
				}
			}
			function queueTreeCandidate(el) {
				queueCandidate(el);
				if (config.thinkRainbow) ink.queueScope(el);
			}

			var ROW_ATTRS = new Set(['data-state', 'data-variant', 'data-tool', 'data-disclosure-row', 'data-disclosure-header']);
			var INK_ATTRS = ['data-state', 'data-variant', 'data-streaming', 'data-markdown-variant'];
			var PATH_TREE_ATTRS = new Set(['contenteditable', 'data-dshcp-preview', 'data-message-attachments', 'data-disclosure-row',
				'data-tool', 'data-variant', 'data-state', 'data-chat-flow', 'data-chat-flow-kind',
				'data-read', 'data-diff', 'data-terminal', 'data-search', 'data-code-block-banner']);
			function hostClass(value) { return (value || '').split(/\s+/).filter(function (c) { return c && c !== 'dshcp-pill' && c !== 'dshcp-tool-path'; }).join(' '); }
			var observer = new MutationObserver(function (mutations) {
				var text = new Set(), content = new Map(), trees = new Set();
				for (var m of mutations) {
					var el = m.target;
					if (m.type === 'attributes') {
						var name = m.attributeName;
						if (name === 'class') {
							var current = el.getAttribute('class');
							if (m.oldValue === current || ((codeClasses.get(el) === current || paths.isOwnClass(el, current))
								&& hostClass(m.oldValue) === hostClass(current))) continue;
							if (el.tagName === 'CODE' && decorated.has(el) && !el.classList.contains('dshcp-pill')) pending.add(el);
							paths.queueSelf(el);
							continue;
						}
						if (el.getAttribute(name) === m.oldValue) continue;
						// streaming 也标在整段答案上，只有元素自身的思考作用域会随此属性变化。
						if (name === 'data-streaming' || name === 'data-markdown-variant') ink.queueScope(el);
						else if (name === 'data-dshcp-preview' || (name === 'data-state' && el.dataset.variant === 'think')
							|| (name === 'data-variant' && (m.oldValue === 'think' || el.dataset.variant === 'think'))) ink.queueTree(el);
						if (ROW_ATTRS.has(name)) rows.queueTree(el);
						if (PATH_TREE_ATTRS.has(name) && (name !== 'data-state' || el.hasAttribute('data-tool'))) paths.queueTree(el, name === 'data-disclosure-row');
						else if (name === 'title' || name === 'data-path-label' || name === 'data-ref-chip') paths.queueSelf(el);
						if (name === 'data-dshcp-preview') queueCodes(el);
					} else if (m.type === 'characterData') {
						text.add(el);
					} else {
						content.set(el, null);
						if (m.removedNodes.length) ink.removed();
						var rowNodes = null;
						for (var removed of m.removedNodes) {
							if (removed.nodeType !== 1) continue;
							trees.add(removed);
							if (config.toolPath) { if (rowNodes === null) rowNodes = []; rowNodes.push(removed); }
						}
						for (var added of m.addedNodes) {
							if (added.nodeType === 3) text.add(added);
							if (added.nodeType !== 1) continue;
							trees.add(added);
							if (config.toolPath) { if (rowNodes === null) rowNodes = []; rowNodes.push(added); }
						}
						if (rowNodes !== null) paths.queueRowOrder(el, rowNodes);
					}
				}
				for (var tree of trees) {
					var parent = trees.size > 1 ? tree.parentElement : null;
					while (parent !== null && parent !== root && !trees.has(parent)) parent = parent.parentElement;
					if (parent !== null && trees.has(parent)) continue;
					queueTreeCandidate(tree);
					if (tree.firstElementChild) for (var hit of tree.querySelectorAll(treeSelector)) queueTreeCandidate(hit);
					if (config.thinkRainbow) ink.queueInside(tree);
				}
				for (var node of text) {
					var owner = node.parentElement;
					if (!owner) continue;
					if (!ink.active()) content.set(owner, null);
					else if (content.get(owner)) content.get(owner).push(node);
					else content.set(owner, [node]);
				}
				content.forEach(queueContent);
				// 新词在绘制前就能着色；行内与路径合并进下一帧。
				ink.flush();
				rows.flush();
				schedule();
			});

			function updateFeatures(previous) {
				if (disposed) return;
				var css = CSS_TEXT + '\n' + CP_SETTINGS.css(config)
					+ (ink.active() ? '\n' + ink.css() : '')
					+ (config.rowTint === true ? '\n' + rows.css() : '');
				if (style.textContent !== css) style.textContent = css;
				if (!previous || previous.toolPath !== config.toolPath || previous.rowTint !== config.rowTint || previous.thinkRainbow !== config.thinkRainbow) {
					var attrs = new Set(['class', 'data-dshcp-preview']);
					var selectors = ['code'];
					if (config.toolPath) selectors.push(paths.selector);
					if (config.rowTint) selectors.push(rows.selector);
					contentSelector = selectors.join(', ') + (ink.active() ? ', [data-dshcp-ink]' : '');
					treeSelector = selectors.join(', ') + (ink.active() ? ', ' + ink.selector : '');
					if (config.toolPath) for (var a of [...PATH_TREE_ATTRS, 'data-ref-chip', 'data-path-label', 'title']) attrs.add(a);
					if (config.rowTint) for (var b of ROW_ATTRS) attrs.add(b);
					if (ink.active()) for (var c of INK_ATTRS) attrs.add(c);
					observer.observe(root, { childList: true, characterData: true, subtree: true, attributes: true,
						attributeOldValue: true, attributeFilter: Array.from(attrs) });
				}
			}

			function configure() {
				if (disposed) return;
				var previous = config;
				config = store.getSnapshot(); // store 已完成校验与默认值补齐
				if (!previous) {
					for (var initial of root.querySelectorAll('code')) pending.add(initial);
				} else if (previous.syntax !== config.syntax || previous.marker !== config.marker
					|| previous.sentenceFallback !== config.sentenceFallback) {
					decorated.forEach(function (record, code) {
						if (!config.syntax) { dropRanges(record); record.syntax = false; }
						pending.add(code);
					});
				}
				configureSyntax(config.syntax);
				paths.configure(previous);
				if (!previous || previous.thinkRainbow !== config.thinkRainbow) ink.configure();
				if (!previous || previous.rowTint !== config.rowTint) rows.configure();
				updateFeatures(previous);
				schedule();
			}

			configure();
			if (store && typeof store.subscribe === "function") off = store.subscribe(configure);

			return function () {
				if (disposed) return;
				disposed = true;
				off();
				observer.disconnect();
				if (rafId) cancelAnimationFrame(rafId);
				pending.clear();
				paths.dispose();
				ink.dispose();
				rows.dispose();
				decorated.forEach(function (_, code) { cleanupCode(code); });
				style.remove();
				configureSyntax(false);
			};
		}

		function apply(ctx) {
			if (typeof document === "undefined" || document.body === null) {
				if (typeof ctx.effect === "function") ctx.effect(function () { return function () {}; }, "dsh-code-pill: inline code rendering");
				return;
			}
			var store = typeof createSettingsStore === "function" ? createSettingsStore() : null;
			var fontStore = CP_FONTS.createStore();
			function settings() {
				return typeof installSettings === "function" ? installSettings(ctx, store, fontStore) : function () {};
			}
			function fonts() { return CP_FONTS.start(fontStore); }
			function render() { return startRendering(store); }
			function smoothing() { return typeof installDisplaySmoothing === "function" ? installDisplaySmoothing(ctx, store) : function () {}; }
			if (typeof ctx.effect === "function") {
				ctx.effect(settings, "dsh-code-pill: settings UI");
				ctx.effect(fonts, "dsh-code-pill: typography");
				ctx.effect(smoothing, "dsh-code-pill: display smoothing");
				ctx.effect(render, "dsh-code-pill: inline code rendering");
			} else {
				var cleanupSettings = settings();
				var cleanupRender = render();
				var cleanupFonts = fonts();
				var cleanupSmoothing = smoothing();
				if (typeof ctx.on === "function") ctx.on("dispose", function () {
					cleanupSmoothing();
					cleanupFonts();
					cleanupRender();
					cleanupSettings();
				});
			}
		}

		exports.name = "code-pill";
		exports.apply = apply;
		return module.exports;
	}
});
