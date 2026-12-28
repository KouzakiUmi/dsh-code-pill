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

		/* __TOKENIZER__ */

		/* __CSS__ */

		/* __SETTINGS_CORE__ */

		/* __FONT_CORE__ */

		/* __FONT_UI__ */

		/* __SETTINGS_UI__ */

		/* __PATH_RENDERER__ */

		/* __THINK_INK__ */

		/* __ROW_TINT__ */

		/* __DISPLAY_SMOOTH__ */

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
