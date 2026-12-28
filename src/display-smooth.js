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
