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
