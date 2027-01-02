/* AUTO-GENERATED FROM src/shared/subtitleRenderer.ts — DO NOT EDIT DIRECTLY */
/* Run `npm run sync:ext-core` after modifying src/shared/ */
var ShysSubtitleRenderer = (function(exports) {
	Object.defineProperties(exports, {
		__esModule: { value: true },
		[Symbol.toStringTag]: { value: "Module" }
	});
	var shysParamsDefault_default = {
		version: 1,
		rules: [
			{
				"id": "size",
				"on": true,
				"inMin": -10,
				"inMax": 12,
				"outMin": 38,
				"outMax": 100
			},
			{
				"id": "y",
				"on": true,
				"inMin": -6,
				"inMax": 8,
				"outMin": -20,
				"outMax": 20
			},
			{
				"id": "crack",
				"on": true,
				"inMin": .15,
				"inMax": 1,
				"outMin": 0,
				"outMax": 1.6
			},
			{
				"id": "warp",
				"on": true,
				"inMin": 1.5,
				"inMax": 8,
				"outMin": 0,
				"outMax": 20
			},
			{
				"id": "sx",
				"on": true,
				"inMin": .6,
				"inMax": 2.5,
				"outMin": 76,
				"outMax": 220
			},
			{
				"id": "gap",
				"on": true,
				"inMin": 0,
				"inMax": .5,
				"outMin": 0,
				"outMax": 56
			},
			{
				"id": "blur",
				"on": true,
				"inMin": 0,
				"inMax": 1,
				"outMin": 0,
				"outMax": 3
			},
			{
				"id": "vib",
				"on": true,
				"inMin": 0,
				"inMax": 1,
				"outMin": 0,
				"outMax": 8
			},
			{
				"id": "shake",
				"on": false,
				"inMin": 0,
				"inMax": 1,
				"outMin": 0,
				"outMax": 5
			},
			{
				"id": "tone",
				"on": true,
				"outMax": 5
			},
			{
				"id": "weight",
				"on": true,
				"outMin": 500,
				"outMax": 900
			},
			{
				"id": "explode",
				"on": true,
				"outMax": 120
			},
			{
				"id": "wind",
				"on": true,
				"outMax": 24
			},
			{
				"id": "fisheye",
				"on": true,
				"outMax": .8
			},
			{
				"id": "zoom",
				"on": true,
				"outMax": 12
			},
			{
				"id": "snap",
				"on": true,
				"outMax": 28
			},
			{
				"id": "echo",
				"on": true,
				"outMax": 50
			},
			{
				"id": "drift",
				"on": true,
				"outMax": 18
			},
			{
				"id": "sway",
				"on": true,
				"outMax": 16
			},
			{
				"id": "clank",
				"on": true,
				"outMax": 6
			},
			{
				"id": "fadeout",
				"on": true,
				"outMax": 6
			},
			{
				"id": "tremble",
				"on": true,
				"outMax": 1.6
			},
			{
				"id": "kaiti",
				"on": true,
				"outMax": 1
			},
			{
				"id": "roar",
				"on": true,
				"outMax": 1.6
			},
			{
				"id": "surprise",
				"on": true,
				"outMax": 30
			}
		],
		coh: {
			"smooth": .55,
			"highlight": 2,
			"budget": 3,
			"curve": true,
			"tex": 1.3,
			"space": 6,
			"noOv": true,
			"off": 0,
			"base": true,
			"bm": .8,
			"upright": true,
			"seg": true,
			"segTh": .25,
			"lineWarp": true
		},
		chars: {
			"flat": [
				{
					"ev": "",
					"ov": {},
					"k": 1
				},
				{
					"ev": "",
					"ov": { "crack": 0 },
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				}
			],
			"loud": [
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				}
			],
			"fx": [
				{
					"ev": "explode",
					"ov": null,
					"k": 1
				},
				{
					"ev": "explode",
					"ov": null,
					"k": 1
				},
				{
					"ev": "explode",
					"ov": null,
					"k": 1
				},
				{
					"ev": "wind",
					"ov": null,
					"k": 1
				},
				{
					"ev": "fisheye",
					"ov": null,
					"k": 1
				},
				{
					"ev": "zoom",
					"ov": null,
					"k": 1
				},
				{
					"ev": "snap",
					"ov": null,
					"k": 1
				},
				{
					"ev": "snap",
					"ov": null,
					"k": 1
				},
				{
					"ev": "echo",
					"ov": null,
					"k": 1
				},
				{
					"ev": "echo",
					"ov": null,
					"k": 1
				},
				{
					"ev": "echo",
					"ov": null,
					"k": 1
				},
				{
					"ev": "echo",
					"ov": null,
					"k": 1
				},
				{
					"ev": "drift",
					"ov": null,
					"k": 1
				},
				{
					"ev": "drift",
					"ov": null,
					"k": 1
				},
				{
					"ev": "sway",
					"ov": null,
					"k": 1
				},
				{
					"ev": "clank",
					"ov": null,
					"k": 1
				},
				{
					"ev": "clank",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "tremble",
					"ov": null,
					"k": 1
				},
				{
					"ev": "tremble",
					"ov": null,
					"k": 1
				},
				{
					"ev": "kaiti",
					"ov": null,
					"k": 1
				},
				{
					"ev": "kaiti",
					"ov": null,
					"k": 1
				},
				{
					"ev": "roar",
					"ov": null,
					"k": 1
				},
				{
					"ev": "roar",
					"ov": null,
					"k": 1
				},
				{
					"ev": "roar",
					"ov": null,
					"k": 1
				},
				{
					"ev": "roar",
					"ov": null,
					"k": 1
				},
				{
					"ev": "roar",
					"ov": null,
					"k": 1
				},
				{
					"ev": "roar",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "",
					"ov": null,
					"k": 1
				},
				{
					"ev": "surprise",
					"ov": null,
					"k": 1
				}
			]
		}
	};
	Object.freeze([
		"crack",
		"warp",
		"vib",
		"shake",
		"blur"
	]);
	Object.freeze([
		{
			id: "size",
			label: "音量 → 字體大小",
			category: "acoustic",
			inUnit: "dB",
			outUnit: "px",
			realtimeSupport: "approx",
			note: "即時滑動相對 dB 近似"
		},
		{
			id: "y",
			label: "音高 → 語調曲線高度",
			category: "acoustic",
			inUnit: "半音",
			outUnit: "px",
			realtimeSupport: "step2",
			note: "Step 2：需即時基頻 f0 估算"
		},
		{
			id: "crack",
			label: "破音／爆麥 → 尖刺長度",
			category: "acoustic",
			inUnit: "",
			outUnit: "倍",
			realtimeSupport: "approx",
			note: "即時瞬態峰值近似"
		},
		{
			id: "warp",
			label: "字內語調起伏 → 液化推擠",
			category: "acoustic",
			inUnit: "半音",
			outUnit: "px",
			realtimeSupport: "offline-only",
			note: "需單字內基頻起伏，僅網頁離線支援"
		},
		{
			id: "sx",
			label: "音長 → 字體寬度",
			category: "acoustic",
			inUnit: "倍",
			outUnit: "%",
			realtimeSupport: "approx",
			note: "ASR 詞長／CC 持續有聲近似"
		},
		{
			id: "gap",
			label: "停頓 → 前方留白",
			category: "acoustic",
			inUnit: "秒",
			outUnit: "px",
			realtimeSupport: "step2",
			note: "Step 2：僅 ASR 詞間停頓有效"
		},
		{
			id: "blur",
			label: "氣音 → 模糊程度",
			category: "acoustic",
			inUnit: "",
			outUnit: "px",
			realtimeSupport: "step2",
			note: "Step 2：高頻＋低音量近似"
		},
		{
			id: "vib",
			label: "顫音 → 邊緣顫抖",
			category: "acoustic",
			inUnit: "",
			outUnit: "px",
			realtimeSupport: "offline-only",
			note: "需 4–8Hz 真顫音分析，僅網頁離線支援"
		},
		{
			id: "shake",
			label: "顫抖 → 位移震動",
			category: "acoustic",
			inUnit: "",
			outUnit: "px",
			realtimeSupport: "offline-only",
			note: "離線標記特徵，僅網頁離線支援"
		},
		{
			id: "tone",
			label: "聲調（一二三四聲）→ 旋轉",
			category: "acoustic",
			inUnit: "聲調",
			outUnit: "度",
			realtimeSupport: "offline-only",
			note: "無即時聲調模型，僅網頁離線支援"
		},
		{
			id: "weight",
			label: "強調字 → 字重",
			category: "acoustic",
			inUnit: "",
			outUnit: "",
			realtimeSupport: "approx",
			note: "相對 dB＋強調字數上限近似"
		},
		{
			id: "fadeout",
			label: "氣息漸弱（ΔdB ≤ -4）",
			category: "event",
			inUnit: "",
			outUnit: "",
			realtimeSupport: "step2",
			note: "Step 2：連續降 dB 自動觸發"
		},
		{
			id: "explode",
			label: "炸開",
			category: "event",
			inUnit: "",
			outUnit: "px",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		},
		{
			id: "wind",
			label: "風吹",
			category: "event",
			inUnit: "",
			outUnit: "px",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		},
		{
			id: "fisheye",
			label: "魚眼",
			category: "event",
			inUnit: "",
			outUnit: "",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		},
		{
			id: "zoom",
			label: "衝出來",
			category: "event",
			inUnit: "",
			outUnit: "px",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		},
		{
			id: "snap",
			label: "斷一半",
			category: "event",
			inUnit: "",
			outUnit: "px",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		},
		{
			id: "echo",
			label: "回音",
			category: "event",
			inUnit: "",
			outUnit: "px",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		},
		{
			id: "drift",
			label: "左右飄移",
			category: "event",
			inUnit: "",
			outUnit: "px",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		},
		{
			id: "sway",
			label: "晃啊晃",
			category: "event",
			inUnit: "",
			outUnit: "度",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		},
		{
			id: "clank",
			label: "碰撞",
			category: "event",
			inUnit: "",
			outUnit: "px",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		},
		{
			id: "tremble",
			label: "顫抖",
			category: "event",
			inUnit: "",
			outUnit: "",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		},
		{
			id: "kaiti",
			label: "標楷體",
			category: "event",
			inUnit: "",
			outUnit: "",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		},
		{
			id: "roar",
			label: "吼叫",
			category: "event",
			inUnit: "",
			outUnit: "",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		},
		{
			id: "surprise",
			label: "驚喜",
			category: "event",
			inUnit: "",
			outUnit: "px",
			realtimeSupport: "offline-only",
			note: "離線人工標記事件"
		}
	]);
	Object.freeze([
		{
			id: "smooth",
			label: "平滑化",
			type: "number",
			unit: "",
			min: 0,
			max: 1,
			step: .05,
			realtimeSupport: "approx",
			note: "即時 EMA 單向平滑"
		},
		{
			id: "highlight",
			label: "整句最多強調字數",
			type: "number",
			unit: "個",
			min: 0,
			max: 6,
			step: 1,
			realtimeSupport: "exact",
			note: "兩端直接共用"
		},
		{
			id: "budget",
			label: "每字最多特效數",
			type: "number",
			unit: "種",
			min: 1,
			max: 5,
			step: 1,
			realtimeSupport: "exact",
			note: "依優先順序裁切"
		},
		{
			id: "upright",
			label: "文字保持正向",
			type: "boolean",
			unit: "",
			realtimeSupport: "exact",
			note: "開啟時強制不旋轉"
		},
		{
			id: "base",
			label: "文字底部對齊",
			type: "boolean",
			unit: "",
			realtimeSupport: "exact",
			note: "兩端直接共用"
		},
		{
			id: "bm",
			label: "底部對齊程度",
			type: "number",
			unit: "",
			min: 0,
			max: 1,
			step: .05,
			realtimeSupport: "exact",
			note: "0=置中，1=完全貼底"
		},
		{
			id: "noOv",
			label: "自動避免重疊",
			type: "boolean",
			unit: "",
			realtimeSupport: "exact",
			note: "依展開字寬動態防撞"
		},
		{
			id: "space",
			label: "字距",
			type: "number",
			unit: "px",
			min: -4,
			max: 24,
			step: 1,
			realtimeSupport: "exact",
			note: "與文字字距共用單一欄位"
		},
		{
			id: "off",
			label: "字幕時間微調",
			type: "number",
			unit: "秒",
			min: -.5,
			max: .5,
			step: .01,
			realtimeSupport: "approx",
			note: "與音訊時間偏移共用單一欄位"
		},
		{
			id: "curve",
			label: "顯示語調曲線",
			type: "boolean",
			unit: "",
			realtimeSupport: "step2",
			note: "Step 2：需配合即時音高 y"
		},
		{
			id: "seg",
			label: "停頓直接換句",
			type: "boolean",
			unit: "",
			realtimeSupport: "step2",
			note: "Step 2：僅 ASR 有效"
		},
		{
			id: "segTh",
			label: "停頓換句門檻",
			type: "number",
			unit: "秒",
			min: .05,
			max: 1,
			step: .05,
			realtimeSupport: "step2",
			note: "Step 2：僅 ASR 有效"
		},
		{
			id: "lineWarp",
			label: "整句一起液化",
			type: "boolean",
			unit: "",
			realtimeSupport: "offline-only",
			note: "依賴 warp，僅網頁離線支援"
		},
		{
			id: "tex",
			label: "液化筆刷大小",
			type: "number",
			unit: "",
			min: .5,
			max: 2,
			step: .1,
			realtimeSupport: "offline-only",
			note: "隨 lineWarp 僅網頁離線支援"
		}
	]);
	var DEFAULT_RULES = Object.freeze(shysParamsDefault_default.rules.map((r) => Object.freeze({ ...r })));
	var DEFAULT_COHERENCE = Object.freeze({
		...shysParamsDefault_default.coh,
		curve: false
	});
	function clampNum(v, min, max, fallback) {
		const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
		if (typeof n !== "number" || !Number.isFinite(n)) return fallback;
		return Math.max(min, Math.min(max, n));
	}
	function cloneDefaultRules() {
		return DEFAULT_RULES.map((r) => ({ ...r }));
	}
	function cloneDefaultCoherence() {
		return { ...DEFAULT_COHERENCE };
	}
	function findRuleById(rules, id) {
		return rules.find((r) => r.id === id) || {
			id,
			on: false,
			outMax: 0
		};
	}
	function sanitizeRules(raw) {
		const inputList = Array.isArray(raw) ? raw : [];
		const byId = /* @__PURE__ */ new Map();
		for (const item of inputList) if (item && typeof item === "object" && typeof item.id === "string") byId.set(item.id, item);
		return DEFAULT_RULES.map((def) => {
			const incoming = byId.get(def.id);
			if (!incoming) return { ...def };
			const out = {
				id: def.id,
				on: typeof incoming.on === "boolean" ? incoming.on : def.on,
				outMax: clampNum(incoming.outMax, -200, 1e3, def.outMax)
			};
			if (def.inMin !== void 0) out.inMin = clampNum(incoming.inMin, -100, 100, def.inMin);
			if (def.inMax !== void 0) out.inMax = clampNum(incoming.inMax, -100, 100, def.inMax);
			if (def.outMin !== void 0) out.outMin = clampNum(incoming.outMin, -200, 1e3, def.outMin);
			return out;
		});
	}
	function sanitizeCoherence(raw) {
		const def = DEFAULT_COHERENCE;
		if (!raw || typeof raw !== "object" || Array.isArray(raw)) return cloneDefaultCoherence();
		const c = raw;
		return {
			smooth: Math.round(clampNum(c.smooth, 0, 1, def.smooth) * 100) / 100,
			highlight: Math.round(clampNum(c.highlight, 0, 6, def.highlight)),
			budget: Math.round(clampNum(c.budget, 1, 5, def.budget)),
			curve: typeof c.curve === "boolean" ? c.curve : def.curve,
			tex: Math.round(clampNum(c.tex, .5, 2, def.tex) * 10) / 10,
			space: Math.round(clampNum(c.space, -4, 24, def.space) * 10) / 10,
			noOv: typeof c.noOv === "boolean" ? c.noOv : def.noOv,
			off: Math.round(clampNum(c.off, -.5, .5, def.off) * 1e3) / 1e3,
			base: typeof c.base === "boolean" ? c.base : def.base,
			bm: Math.round(clampNum(c.bm, 0, 1, def.bm) * 100) / 100,
			upright: typeof c.upright === "boolean" ? c.upright : def.upright,
			seg: typeof c.seg === "boolean" ? c.seg : def.seg,
			segTh: Math.round(clampNum(c.segTh, .05, 1, def.segTh) * 100) / 100,
			lineWarp: typeof c.lineWarp === "boolean" ? c.lineWarp : def.lineWarp
		};
	}
	/**
	* 共用底部對齊（coh.base + coh.bm）垂直偏移補償
	*/
	function computeBaselineOffsetPx(maxFontSizePx, charFontSizePx, baseEnabled, bm) {
		if (!baseEnabled || bm <= 0 || maxFontSizePx <= charFontSizePx) return 0;
		return (maxFontSizePx - charFontSizePx) * .5 * clampNum(bm, 0, 1, .8);
	}
	/**
	* 共用防重疊字寬計算（coh.noOv + coh.space）— 全形字元基準
	*/
	function computeNoOverlapAdvancePx(sizePx, scaleX, fx, letterSpacingPx, noOv) {
		const baseWidth = sizePx * scaleX;
		if (!noOv) return Math.max(8, baseWidth + letterSpacingPx);
		const fxPadding = fx === "spiky" ? sizePx * .42 : fx === "bulge" ? sizePx * .14 : 0;
		return Math.max(8, baseWidth + fxPadding + Math.max(0, letterSpacingPx));
	}
	var NARROW_LATIN_RE = /^[ilI1|.,!':;()[\]{}/\\`-]$/;
	var WIDE_LATIN_RE = /^[mwMW@%&#]$/;
	function isLatinOrAsciiChar(ch) {
		return typeof ch === "string" && ch.length === 1 && /^[\u0020-\u007E]$/.test(ch);
	}
	/**
	* 統一字元視覺寬度單位（分頁與渲染共用同一套中英文比例）：
	* - 空白 = 0.46；窄拉丁 = 0.34；寬拉丁 = 0.72；一般拉丁 = 0.56；全形中文 = 1.0
	*/
	function measureCharVisualUnits(ch) {
		if (!ch) return 0;
		if (/\s/.test(ch)) return .46;
		if (isLatinOrAsciiChar(ch)) {
			if (NARROW_LATIN_RE.test(ch)) return .34;
			if (WIDE_LATIN_RE.test(ch)) return .72;
			return .56;
		}
		return 1;
	}
	function measureTextVisualUnits(text) {
		if (typeof text !== "string" || !text) return 0;
		let units = 0;
		for (const ch of Array.from(text)) units += measureCharVisualUnits(ch);
		return Math.round(units * 100) / 100;
	}
	/**
	* 中英文差異化實際字形前進寬度：
	* - 中文（非 ASCII）：100% 維持既有 computeNoOverlapAdvancePx 行為，不影響既有 39 項規則
	* - 空白字元：固定明確字間距（sizePx * 0.46），確保明顯寬於英文詞內字距
	* - 拉丁／英數字元：優先採用 Canvas 實測字寬（fallback 為比例字寬），搭配緊密字內 kerning，
	*   僅在該字母觸發 spiky/bulge 時局部補償防重疊空間
	*/
	function computeCharAdvancePx(ch, sizePx, scaleX, fx, letterSpacingPx, noOv, measuredGlyphWidthPx) {
		if (/\s/.test(ch)) return Math.max(6, sizePx * .46);
		if (!isLatinOrAsciiChar(ch)) return computeNoOverlapAdvancePx(sizePx, scaleX, fx, letterSpacingPx, noOv);
		const baseWidth = (typeof measuredGlyphWidthPx === "number" && Number.isFinite(measuredGlyphWidthPx) && measuredGlyphWidthPx > 2 ? clampNum(measuredGlyphWidthPx, sizePx * .24, sizePx * 1.15, sizePx * measureCharVisualUnits(ch)) : sizePx * measureCharVisualUnits(ch)) * scaleX;
		const latinGap = letterSpacingPx < 0 ? Math.max(-2, letterSpacingPx * .25) : Math.min(1.5, letterSpacingPx * .2);
		if (!noOv) return Math.max(5, baseWidth + latinGap);
		const fxPadding = fx === "spiky" ? sizePx * .34 : fx === "bulge" ? sizePx * .12 : 0;
		return Math.max(5, baseWidth + fxPadding + Math.max(0, latinGap));
	}
	Object.freeze({
		activeConfig: "shysSubtitleConfig",
		presets: "shysSubtitlePresets"
	});
	var FONT_FAMILY_OPTIONS = Object.freeze([
		{
			label: "預設黑體（Noto Sans TC）",
			value: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", sans-serif"
		},
		{
			label: "微軟正黑體（Microsoft JhengHei）",
			value: "\"Microsoft JhengHei\", \"Noto Sans TC\", sans-serif"
		},
		{
			label: "蘋方繁體（PingFang TC）",
			value: "\"PingFang TC\", \"Noto Sans TC\", sans-serif"
		},
		{
			label: "圓體風格（Yuan / Rounded）",
			value: "\"GenJyuuGothic\", \"PingFang TC\", \"Microsoft JhengHei\", ui-rounded, sans-serif"
		},
		{
			label: "明體 / 襯線（Noto Serif TC）",
			value: "\"Noto Serif TC\", \"PMingLiU\", \"Songti TC\", serif"
		},
		{
			label: "等寬科技感（Monospace）",
			value: "\"JetBrains Mono\", \"Consolas\", \"Noto Sans TC\", monospace"
		}
	]);
	var PRIMARY_EFFECT_VALUES = [
		"auto",
		"spiky",
		"ripple",
		"bulge"
	];
	var PLAYBACK_MODE_VALUES = ["hold", "continuous"];
	var DEFAULT_SUBTITLE_CONFIG = Object.freeze({
		schemaVersion: 1,
		typography: Object.freeze({
			fontFamily: FONT_FAMILY_OPTIONS[0].value,
			fontScalePct: 100,
			fontWeight: 600,
			color: "#FFFFFF",
			letterSpacingPx: 6,
			lineHeight: 1.25,
			positionBottomPct: 9,
			opacityPct: 100
		}),
		stroke: Object.freeze({
			enabled: true,
			color: "#000000",
			widthScalePct: 100
		}),
		shadow: Object.freeze({
			enabled: true,
			color: "#000000",
			intensityPct: 85,
			blurPx: 6,
			offsetXPx: 0,
			offsetYPx: 3
		}),
		animation: Object.freeze({
			enabled: true,
			playbackMode: "hold",
			primaryEffect: "auto",
			effects: Object.freeze({
				spiky: true,
				ripple: true,
				bulge: true
			}),
			speedPct: 100,
			durationMs: 565,
			intensityPct: 100,
			scalePct: 135,
			sensitivity: 1,
			triggerThreshold: 1.85,
			minBurstRms: .16,
			audioOffsetMs: -80
		}),
		rules: DEFAULT_RULES,
		coordination: DEFAULT_COHERENCE
	});
	var FIELD_BOUNDS = Object.freeze({
		"typography.fontScalePct": {
			min: 60,
			max: 180,
			step: 5
		},
		"typography.fontWeight": {
			min: 400,
			max: 900,
			step: 100
		},
		"typography.letterSpacingPx": {
			min: -4,
			max: 24,
			step: 1
		},
		"typography.lineHeight": {
			min: 1,
			max: 2,
			step: .05
		},
		"typography.positionBottomPct": {
			min: 4,
			max: 45,
			step: 1
		},
		"typography.opacityPct": {
			min: 20,
			max: 100,
			step: 5
		},
		"stroke.widthScalePct": {
			min: 0,
			max: 200,
			step: 5
		},
		"shadow.intensityPct": {
			min: 0,
			max: 100,
			step: 5
		},
		"shadow.blurPx": {
			min: 0,
			max: 24,
			step: 1
		},
		"shadow.offsetXPx": {
			min: -16,
			max: 16,
			step: 1
		},
		"shadow.offsetYPx": {
			min: -16,
			max: 16,
			step: 1
		},
		"animation.speedPct": {
			min: 30,
			max: 200,
			step: 5
		},
		"animation.durationMs": {
			min: 150,
			max: 1200,
			step: 15
		},
		"animation.intensityPct": {
			min: 20,
			max: 200,
			step: 5
		},
		"animation.scalePct": {
			min: 100,
			max: 200,
			step: 5
		},
		"animation.sensitivity": {
			min: .5,
			max: 2.2,
			step: .05
		},
		"animation.triggerThreshold": {
			min: 1.05,
			max: 2.2,
			step: .05
		},
		"animation.minBurstRms": {
			min: .04,
			max: .45,
			step: .01
		},
		"animation.audioOffsetMs": {
			min: -500,
			max: 500,
			step: 10
		},
		"coordination.smooth": {
			min: 0,
			max: 1,
			step: .05
		},
		"coordination.highlight": {
			min: 0,
			max: 6,
			step: 1
		},
		"coordination.budget": {
			min: 1,
			max: 5,
			step: 1
		},
		"coordination.bm": {
			min: 0,
			max: 1,
			step: .05
		}
	});
	function clampNumber(val, min, max, fallback) {
		const num = typeof val === "string" && val.trim() !== "" ? Number(val) : val;
		if (typeof num !== "number" || !Number.isFinite(num)) return fallback;
		return Math.max(min, Math.min(max, num));
	}
	function clampField(val, path, fallback, decimals) {
		const b = FIELD_BOUNDS[path];
		if (!b) return fallback;
		const clamped = clampNumber(val, b.min, b.max, fallback);
		if (decimals === 0) return Math.round(clamped);
		const factor = Math.pow(10, decimals);
		return Math.round(clamped * factor) / factor;
	}
	function sanitizeHexColor(val, fallback) {
		if (typeof val !== "string") return fallback;
		const trimmed = val.trim();
		if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
		if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`.toUpperCase();
		return fallback;
	}
	function hexToRgb(hex) {
		const safe = sanitizeHexColor(hex, "#FFFFFF");
		return {
			r: parseInt(safe.slice(1, 3), 16),
			g: parseInt(safe.slice(3, 5), 16),
			b: parseInt(safe.slice(5, 7), 16)
		};
	}
	function sanitizeFontFamily(val) {
		if (typeof val !== "string") return DEFAULT_SUBTITLE_CONFIG.typography.fontFamily;
		const cleaned = val.replace(/[;{}<>]/g, "").trim();
		return cleaned && cleaned.length <= 160 ? cleaned : DEFAULT_SUBTITLE_CONFIG.typography.fontFamily;
	}
	function cloneDefaultConfig() {
		return {
			schemaVersion: 1,
			typography: { ...DEFAULT_SUBTITLE_CONFIG.typography },
			stroke: { ...DEFAULT_SUBTITLE_CONFIG.stroke },
			shadow: { ...DEFAULT_SUBTITLE_CONFIG.shadow },
			animation: {
				...DEFAULT_SUBTITLE_CONFIG.animation,
				effects: { ...DEFAULT_SUBTITLE_CONFIG.animation.effects }
			},
			rules: cloneDefaultRules(),
			coordination: cloneDefaultCoherence()
		};
	}
	function sanitizeConfig(raw) {
		const def = DEFAULT_SUBTITLE_CONFIG;
		if (!raw || typeof raw !== "object" || Array.isArray(raw)) return cloneDefaultConfig();
		const obj = raw;
		const t = obj.typography && typeof obj.typography === "object" ? obj.typography : {};
		const s = obj.stroke && typeof obj.stroke === "object" ? obj.stroke : {};
		const sh = obj.shadow && typeof obj.shadow === "object" ? obj.shadow : {};
		const a = obj.animation && typeof obj.animation === "object" ? obj.animation : {};
		const fx = a.effects && typeof a.effects === "object" ? a.effects : {};
		const rawCoh = obj.coordination ?? obj.coh;
		const sanitizedRules = sanitizeRules(obj.rules);
		const sanitizedCoh = sanitizeCoherence(rawCoh);
		const letterSpacingPx = clampField(t.letterSpacingPx ?? (rawCoh && typeof rawCoh === "object" ? rawCoh.space : void 0), "typography.letterSpacingPx", def.typography.letterSpacingPx, 1);
		sanitizedCoh.space = letterSpacingPx;
		const audioOffsetMs = clampField(a.audioOffsetMs, "animation.audioOffsetMs", def.animation.audioOffsetMs, 0);
		sanitizedCoh.off = Math.round(audioOffsetMs / 1e3 * 1e3) / 1e3;
		const snappedWeight = Math.round(clampField(t.fontWeight, "typography.fontWeight", def.typography.fontWeight, 0) / 100) * 100;
		return {
			schemaVersion: 1,
			typography: {
				fontFamily: sanitizeFontFamily(t.fontFamily),
				fontScalePct: clampField(t.fontScalePct, "typography.fontScalePct", def.typography.fontScalePct, 0),
				fontWeight: clampNumber(snappedWeight, 400, 900, def.typography.fontWeight),
				color: sanitizeHexColor(t.color, def.typography.color),
				letterSpacingPx,
				lineHeight: clampField(t.lineHeight, "typography.lineHeight", def.typography.lineHeight, 2),
				positionBottomPct: clampField(t.positionBottomPct, "typography.positionBottomPct", def.typography.positionBottomPct, 1),
				opacityPct: clampField(t.opacityPct, "typography.opacityPct", def.typography.opacityPct, 0)
			},
			stroke: {
				enabled: typeof s.enabled === "boolean" ? s.enabled : def.stroke.enabled,
				color: sanitizeHexColor(s.color, def.stroke.color),
				widthScalePct: clampField(s.widthScalePct, "stroke.widthScalePct", def.stroke.widthScalePct, 0)
			},
			shadow: {
				enabled: typeof sh.enabled === "boolean" ? sh.enabled : def.shadow.enabled,
				color: sanitizeHexColor(sh.color, def.shadow.color),
				intensityPct: clampField(sh.intensityPct, "shadow.intensityPct", def.shadow.intensityPct, 0),
				blurPx: clampField(sh.blurPx, "shadow.blurPx", def.shadow.blurPx, 1),
				offsetXPx: clampField(sh.offsetXPx, "shadow.offsetXPx", def.shadow.offsetXPx, 1),
				offsetYPx: clampField(sh.offsetYPx, "shadow.offsetYPx", def.shadow.offsetYPx, 1)
			},
			animation: {
				enabled: typeof a.enabled === "boolean" ? a.enabled : def.animation.enabled,
				playbackMode: PLAYBACK_MODE_VALUES.includes(a.playbackMode) ? a.playbackMode : def.animation.playbackMode,
				primaryEffect: PRIMARY_EFFECT_VALUES.includes(a.primaryEffect) ? a.primaryEffect : def.animation.primaryEffect,
				effects: {
					spiky: typeof fx.spiky === "boolean" ? fx.spiky : def.animation.effects.spiky,
					ripple: typeof fx.ripple === "boolean" ? fx.ripple : def.animation.effects.ripple,
					bulge: typeof fx.bulge === "boolean" ? fx.bulge : def.animation.effects.bulge
				},
				speedPct: clampField(a.speedPct, "animation.speedPct", def.animation.speedPct, 0),
				durationMs: clampField(a.durationMs, "animation.durationMs", def.animation.durationMs, 0),
				intensityPct: clampField(a.intensityPct, "animation.intensityPct", def.animation.intensityPct, 0),
				scalePct: clampField(a.scalePct, "animation.scalePct", def.animation.scalePct, 0),
				sensitivity: clampField(a.sensitivity, "animation.sensitivity", def.animation.sensitivity, 2),
				triggerThreshold: clampField(a.triggerThreshold, "animation.triggerThreshold", def.animation.triggerThreshold, 2),
				minBurstRms: clampField(a.minBurstRms, "animation.minBurstRms", def.animation.minBurstRms, 2),
				audioOffsetMs
			},
			rules: sanitizedRules,
			coordination: sanitizedCoh
		};
	}
	//#endregion
	//#region src/shared/glyphFxCore.ts
	var WEB_QUALITY_PROFILE = Object.freeze({
		id: "web-quality",
		spikyRays: 30,
		spikyBaseHeight: .3,
		spikyVarHeight: .7,
		fxFps: 24,
		spikyCanvasScale: 3.1,
		minSpikyCanvasPx: 8,
		quantizeSizeStep: .1,
		maxAngleCache: 16,
		baselineYOffsetRatio: .06
	});
	var EXTENSION_REALTIME_PROFILE = Object.freeze({
		id: "extension-realtime",
		spikyRays: 28,
		spikyBaseHeight: .32,
		spikyVarHeight: .68,
		fxFps: 20,
		spikyCanvasScale: 2.9,
		minSpikyCanvasPx: 12,
		quantizeSizeStep: 2,
		maxAngleCache: 12,
		baselineYOffsetRatio: .05
	});
	var PERFORMANCE_PROFILES = Object.freeze({
		web: WEB_QUALITY_PROFILE,
		extension: EXTENSION_REALTIME_PROFILE
	});
	var EFFECT_REGISTRY = Object.freeze([
		{
			id: "spiky",
			label: "爆裂尖刺（Spiky）",
			defaultAmt: .64
		},
		{
			id: "ripple",
			label: "高頻抖動波紋（Ripple）",
			defaultAmt: 2
		},
		{
			id: "bulge",
			label: "持續膨脹（Bulge）",
			defaultAmt: .38
		},
		{
			id: "liquify",
			label: "液化流體扭曲（Liquify）",
			defaultAmt: 8
		}
	]);
	var MAX_GLYPH_CACHE = 48;
	var glyphCache = /* @__PURE__ */ new Map();
	var angCache = /* @__PURE__ */ new Map();
	var DEFAULT_FONT_FAMILY = "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", sans-serif";
	var WHITE_RGB = {
		r: 255,
		g: 255,
		b: 255
	};
	function shysRnd(n) {
		const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
		return x - Math.floor(x);
	}
	function shysEase(p) {
		return 1 - Math.pow(1 - Math.max(0, Math.min(1, p)), 3);
	}
	function shysClamp(v, a, b) {
		if (typeof v !== "number" || !Number.isFinite(v)) return a;
		return Math.min(b, Math.max(a, v));
	}
	function getGlyphMask(ch, size, weight, fontFamily = DEFAULT_FONT_FAMILY, profile = EXTENSION_REALTIME_PROFILE) {
		const qSize = profile.quantizeSizeStep >= 1 ? Math.round(size / profile.quantizeSizeStep) * profile.quantizeSizeStep : Number(size.toFixed(1));
		const fam = fontFamily || DEFAULT_FONT_FAMILY;
		const key = `${ch}|${qSize}|${weight}|${fam}|${profile.id}`;
		const existing = glyphCache.get(key);
		if (existing) {
			glyphCache.delete(key);
			glyphCache.set(key, existing);
			return existing;
		}
		const w = Math.max(profile.id === "web-quality" ? 4 : 8, Math.ceil(qSize * 2));
		const h = w;
		const c = document.createElement("canvas");
		c.width = w;
		c.height = h;
		const x = c.getContext("2d", { willReadFrequently: true });
		const a = new Uint8ClampedArray(w * h);
		if (x) {
			x.font = `${weight} ${qSize}px ${fam}`;
			x.textAlign = "center";
			x.textBaseline = "middle";
			x.fillStyle = "#FFFFFF";
			x.fillText(ch, w / 2, h / 2 + qSize * profile.baselineYOffsetRatio);
			const img = x.getImageData(0, 0, w, h);
			if (img && img.data) {
				const d = img.data;
				for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3];
			}
		}
		const mask = {
			w,
			h,
			a
		};
		glyphCache.set(key, mask);
		while (glyphCache.size > MAX_GLYPH_CACHE) {
			const oldest = glyphCache.keys().next().value;
			if (oldest !== void 0) glyphCache.delete(oldest);
			else break;
		}
		return mask;
	}
	function getAngleTable(W, maxCache) {
		const cached = angCache.get(W);
		if (cached) return cached;
		const cx = W / 2;
		const t = new Int16Array(W * W);
		for (let y = 0; y < W; y++) for (let X = 0; X < W; X++) {
			const dx = X - cx;
			const dy = y - cx;
			t[y * W + X] = (Math.atan2(dy, dx) / (2 * Math.PI) * 360 + 360) % 360 | 0;
		}
		angCache.set(W, t);
		if (angCache.size > maxCache) {
			const oldest = angCache.keys().next().value;
			if (oldest !== void 0) angCache.delete(oldest);
		}
		return t;
	}
	function drawSpikyGlyph(cv, ch, size, weight, amt, T, seed, fontFamily = DEFAULT_FONT_FAMILY, rgb = WHITE_RGB, profile = EXTENSION_REALTIME_PROFILE) {
		const { w: gw, h: gh, a } = getGlyphMask(ch, size, weight, fontFamily, profile);
		const W = Math.max(profile.minSpikyCanvasPx, Math.ceil(size * profile.spikyCanvasScale));
		const cx = W / 2;
		if (cv.width !== W || cv.height !== W) {
			cv.width = W;
			cv.height = W;
		}
		const x = cv.getContext("2d");
		if (!x) return {
			w: W,
			h: W
		};
		const ang = getAngleTable(W, profile.maxAngleCache);
		const N = 360;
		const tab = new Float32Array(N);
		const fr = Math.floor(T * profile.fxFps);
		for (let j = 0; j < profile.spikyRays; j++) {
			const c0 = Math.round(shysRnd(seed * 31 + j) * N);
			const h = profile.spikyBaseHeight + profile.spikyVarHeight * shysRnd(seed * 17 + j * 5 + fr * 3);
			const wd = 2 + shysRnd(seed + j * 9) * 3.5;
			for (let o = -Math.ceil(wd); o <= Math.ceil(wd); o++) {
				const v = h * Math.pow(Math.max(0, 1 - Math.abs(o) / wd), 1.4);
				const k = (c0 + o + N * 2) % N;
				if (v > tab[k]) tab[k] = v;
			}
		}
		const out = x.createImageData(W, W);
		const o = out.data;
		const hx = gw / 2;
		const hy = gh / 2;
		for (let y = 0; y < W; y++) for (let X = 0; X < W; X++) {
			const s = 1 + amt * tab[ang[y * W + X]];
			const ix = Math.round(hx + (X - cx) / s);
			const iy = Math.round(hy + (y - cx) / s);
			let al = 0;
			if (ix >= 0 && iy >= 0 && ix < gw && iy < gh) al = a[iy * gw + ix];
			const k = (y * W + X) * 4;
			o[k] = rgb.r;
			o[k + 1] = rgb.g;
			o[k + 2] = rgb.b;
			o[k + 3] = al;
		}
		x.putImageData(out, 0, 0);
		return {
			w: W,
			h: W
		};
	}
	function drawRippleGlyph(cv, ch, size, weight, amt, T, fontFamily = DEFAULT_FONT_FAMILY, rgb = WHITE_RGB, profile = EXTENSION_REALTIME_PROFILE) {
		const { w, h, a } = getGlyphMask(ch, size, weight, fontFamily, profile);
		if (cv.width !== w || cv.height !== h) {
			cv.width = w;
			cv.height = h;
		}
		const x = cv.getContext("2d");
		if (!x) return {
			w,
			h
		};
		const out = x.createImageData(w, h);
		const o = out.data;
		const fr = Math.floor(T * profile.fxFps);
		const dxr = new Float32Array(h);
		for (let y = 0; y < h; y++) dxr[y] = amt * (Math.sin(y * .45 + fr * 1.9) * .6 + (shysRnd(y * 3.1 + fr) - .5) * .9);
		for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) {
			const sx = Math.round(X + dxr[y]);
			const sy = Math.round(y + amt * .7 * Math.sin(X * .5 + fr * 1.5));
			let al = 0;
			if (sx >= 0 && sy >= 0 && sx < w && sy < h) al = a[sy * w + sx];
			const k = (y * w + X) * 4;
			o[k] = rgb.r;
			o[k + 1] = rgb.g;
			o[k + 2] = rgb.b;
			o[k + 3] = al;
		}
		x.putImageData(out, 0, 0);
		return {
			w,
			h
		};
	}
	function drawBulgeGlyph(cv, ch, size, weight, amt, fontFamily = DEFAULT_FONT_FAMILY, rgb = WHITE_RGB, profile = EXTENSION_REALTIME_PROFILE) {
		const { w, h, a } = getGlyphMask(ch, size, weight, fontFamily, profile);
		if (cv.width !== w || cv.height !== h) {
			cv.width = w;
			cv.height = h;
		}
		const x = cv.getContext("2d");
		if (!x) return {
			w,
			h
		};
		const out = x.createImageData(w, h);
		const o = out.data;
		const cx = w / 2;
		const cy = h / 2 + size * .04;
		const R0 = size * .62;
		for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) {
			const dx = X - cx;
			const dy = y - cy;
			const r = Math.sqrt(dx * dx + dy * dy) / R0;
			const f = r < 1 ? 1 - amt * (1 - r * r) : 1;
			const sx = cx + dx * f;
			const sy = cy + dy * f;
			const x0 = Math.floor(sx);
			const y0 = Math.floor(sy);
			const fx = sx - x0;
			const fy = sy - y0;
			let al = 0;
			if (x0 >= 0 && y0 >= 0 && x0 < w - 1 && y0 < h - 1) {
				const i0 = y0 * w + x0;
				al = (a[i0] * (1 - fx) + a[i0 + 1] * fx) * (1 - fy) + (a[i0 + w] * (1 - fx) + a[i0 + w + 1] * fx) * fy;
			}
			const k = (y * w + X) * 4;
			o[k] = rgb.r;
			o[k + 1] = rgb.g;
			o[k + 2] = rgb.b;
			o[k + 3] = al;
		}
		x.putImageData(out, 0, 0);
		return {
			w,
			h
		};
	}
	function drawLiquifyGlyph(cv, ch, size, weight, amt, flow, seed, tex = 1.3, fontFamily = DEFAULT_FONT_FAMILY, rgb = WHITE_RGB, profile = WEB_QUALITY_PROFILE) {
		const { w, h, a } = getGlyphMask(ch, size, weight, fontFamily, profile);
		if (cv.width !== w || cv.height !== h) {
			cv.width = w;
			cv.height = h;
		}
		const x = cv.getContext("2d");
		if (!x) return {
			w,
			h
		};
		const out = x.createImageData(w, h);
		const o = out.data;
		const B = [];
		for (let j = 0; j < 3; j++) {
			const an = shysRnd(seed * 3 + j * 11) * Math.PI * 2 + flow * (j % 2 ? 1.3 : -1.1);
			B.push({
				cx: w / 2 + (shysRnd(seed * 13 + j) - .5) * size * .6,
				cy: h / 2 + (shysRnd(seed * 17 + j) - .5) * size * .6,
				r2: Math.pow(size * tex * (.35 + shysRnd(seed * 7 + j * 3) * .35), 2),
				dx: Math.cos(an),
				dy: Math.sin(an),
				tw: (shysRnd(seed + j * 5) - .5) * 1.6
			});
		}
		for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) {
			let Dx = 0;
			let Dy = 0;
			for (const b of B) {
				const ex = X - b.cx;
				const ey = y - b.cy;
				const q = Math.exp(-(ex * ex + ey * ey) / b.r2);
				const r = Math.sqrt(b.r2);
				Dx += q * (b.dx - b.tw * ey / r);
				Dy += q * (b.dy + b.tw * ex / r);
			}
			const sx = X - Dx * amt;
			const sy = y - Dy * amt;
			const x0 = Math.floor(sx);
			const y0 = Math.floor(sy);
			const fx = sx - x0;
			const fy = sy - y0;
			let al = 0;
			if (x0 >= 0 && y0 >= 0 && x0 < w - 1 && y0 < h - 1) {
				const i0 = y0 * w + x0;
				al = (a[i0] * (1 - fx) + a[i0 + 1] * fx) * (1 - fy) + (a[i0 + w] * (1 - fx) + a[i0 + w + 1] * fx) * fy;
			}
			const k = (y * w + X) * 4;
			o[k] = rgb.r;
			o[k + 1] = rgb.g;
			o[k + 2] = rgb.b;
			o[k + 3] = al;
		}
		x.putImageData(out, 0, 0);
		return {
			w,
			h
		};
	}
	var WHOLE_LINE_LIQUIFY_DEFAULTS = Object.freeze({
		brushRadiusFactor: 1.3,
		slopeGain: .45,
		gridStepPx: 6,
		cutoffMultiplier: 2.4,
		minActiveDisplacementPx: .15
	});
	/**
	* 完整移植自《SHYS語調液化規格.json》之整句高斯筆刷計算（lineDraw 核心）：
	* - 依前後字相對音高斜率（slope）產生整句連貫推力 ct = clamp(slope,-4,4)/4 * warpOutMax * slopeGain * ap
	* - 疊加字內音高起伏推力 a = warpStrengthPx * ease(p) 與中文二聲/四聲偏置 toneBias (-0.6 / +0.6)
	* - 筆刷半徑 r = fontSize * (0.7 + 0.6 * tex) + 8，字與字之間筆刷重疊形成連續語調曲線
	*/
	function buildWholeLineLiquifyBrushes(chars, options) {
		if (!chars || chars.length === 0) return [];
		const warpOutMax = typeof options?.warpOutMax === "number" && Number.isFinite(options.warpOutMax) ? options.warpOutMax : 20;
		const tex = typeof options?.tex === "number" && Number.isFinite(options.tex) ? options.tex : WHOLE_LINE_LIQUIFY_DEFAULTS.brushRadiusFactor;
		const slopeGain = typeof options?.slopeGain === "number" && Number.isFinite(options.slopeGain) ? options.slopeGain : WHOLE_LINE_LIQUIFY_DEFAULTS.slopeGain;
		const seedOffset = typeof options?.seedOffset === "number" && Number.isFinite(options.seedOffset) ? options.seedOffset : 0;
		const minActive = typeof options?.minActiveDisplacementPx === "number" && Number.isFinite(options.minActiveDisplacementPx) ? options.minActiveDisplacementPx : WHOLE_LINE_LIQUIFY_DEFAULTS.minActiveDisplacementPx;
		const includeInactive = Boolean(options?.includeInactive);
		const sv = chars.map((c) => Number.isFinite(c.stRel) ? c.stRel : 0);
		const result = [];
		for (let j = 0; j < chars.length; j++) {
			const c = chars[j];
			const p = typeof c.progress === "number" && Number.isFinite(c.progress) ? c.progress : 1;
			const ap = typeof c.appearAlpha === "number" && Number.isFinite(c.appearAlpha) ? c.appearAlpha : 1;
			const a = c.warpStrengthPx > 0 ? c.warpStrengthPx * shysEase(p) : 0;
			const j0 = Math.max(0, j - 1);
			const j1 = Math.min(chars.length - 1, j + 1);
			const slope = (sv[j1] - sv[j0]) / (j1 - j0 || 1);
			const slopePushPx = -(shysClamp(slope, -4, 4) / 4 * warpOutMax * slopeGain * ap);
			const phaseRad = shysRnd(j * 7 + 3 + seedOffset) * 6.283 + c.flowSec * (j % 2 ? 1.3 : -1.1);
			const tb = c.tone === 2 ? -.6 : c.tone === 4 ? .6 : 0;
			const dx = a * Math.cos(phaseRad) * .8;
			const dy = slopePushPx + a * (tb + Math.sin(phaseRad) * .8);
			const r = c.fontSizePx * (.7 + .6 * tex) + 8;
			const active = Math.abs(dx) + Math.abs(dy) > minActive;
			if (active || includeInactive) result.push({
				cx: c.cx,
				cy: c.cy,
				r,
				dx,
				dy,
				slope,
				slopePushPx,
				phaseRad,
				active
			});
		}
		return result;
	}
	/**
	* 完整移植自《SHYS語調液化規格.json》之整句高斯位移場變形（bilinear 雙線性取樣）：
	* - 嚴格保留來源像素 RGB 與黑色描邊（alpha 加權平均），不覆寫為純白
	* - 格點步距預設 6px，筆刷截斷半徑 2.4 * r
	*/
	function applyWholeLineLiquify(srcCanvas, outCanvas, brushes, left, top, width, q, gridStep = WHOLE_LINE_LIQUIFY_DEFAULTS.gridStepPx) {
		const cw = srcCanvas.width;
		const chh = srcCanvas.height;
		outCanvas.width = cw;
		outCanvas.height = chh;
		const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
		const outCtx = outCanvas.getContext("2d");
		if (!srcCtx || !outCtx) return;
		if (!brushes.length) {
			outCtx.clearRect(0, 0, cw, chh);
			outCtx.drawImage(srcCanvas, 0, 0);
			return;
		}
		const gx = Math.ceil(width / gridStep) + 2;
		const gy = Math.ceil(chh / q / gridStep) + 2;
		const DX = new Float32Array(gx * gy);
		const DY = new Float32Array(gx * gy);
		for (const b of brushes) {
			const r2 = b.r * b.r;
			const e = b.r * WHOLE_LINE_LIQUIFY_DEFAULTS.cutoffMultiplier;
			const i0 = Math.max(0, Math.floor((b.cx - left - e) / gridStep));
			const i1 = Math.min(gx - 1, Math.ceil((b.cx - left + e) / gridStep));
			const j0 = Math.max(0, Math.floor((b.cy - top - e) / gridStep));
			const j1 = Math.min(gy - 1, Math.ceil((b.cy - top + e) / gridStep));
			for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
				const X = left + i * gridStep - b.cx;
				const Y = top + j * gridStep - b.cy;
				const f = Math.exp(-(X * X + Y * Y) / r2);
				DX[j * gx + i] += f * b.dx;
				DY[j * gx + i] += f * b.dy;
			}
		}
		const sdData = srcCtx.getImageData(0, 0, cw, chh).data;
		const im = outCtx.createImageData(cw, chh);
		const o = im.data;
		for (let py = 0; py < chh; py++) {
			const ly = py / q;
			const v = ly / gridStep;
			const j = Math.floor(v);
			const fv0 = v - j;
			for (let px = 0; px < cw; px++) {
				const lx = px / q;
				const u = lx / gridStep;
				const i = Math.floor(u);
				const fu0 = u - i;
				const k0 = j * gx + i;
				if (k0 + gx + 1 >= DX.length) continue;
				const dx = (DX[k0] * (1 - fu0) + DX[k0 + 1] * fu0) * (1 - fv0) + (DX[k0 + gx] * (1 - fu0) + DX[k0 + gx + 1] * fu0) * fv0;
				const dy = (DY[k0] * (1 - fu0) + DY[k0 + 1] * fu0) * (1 - fv0) + (DY[k0 + gx] * (1 - fu0) + DY[k0 + gx + 1] * fu0) * fv0;
				const sx = (lx - dx) * q;
				const sy = (ly - dy) * q;
				const x0 = Math.floor(sx);
				const y0 = Math.floor(sy);
				const ax = sx - x0;
				const ay = sy - y0;
				if (x0 < 0 || y0 < 0 || x0 >= cw - 1 || y0 >= chh - 1) continue;
				const p0 = (y0 * cw + x0) * 4;
				const p1 = p0 + 4;
				const p2 = p0 + cw * 4;
				const p3 = p2 + 4;
				const w0 = (1 - ax) * (1 - ay);
				const w1 = ax * (1 - ay);
				const w2 = (1 - ax) * ay;
				const w3 = ax * ay;
				const a0 = sdData[p0 + 3] * w0;
				const a1 = sdData[p1 + 3] * w1;
				const a2 = sdData[p2 + 3] * w2;
				const a3 = sdData[p3 + 3] * w3;
				const A = a0 + a1 + a2 + a3;
				if (A < .5) continue;
				const q4 = (py * cw + px) * 4;
				o[q4] = (sdData[p0] * a0 + sdData[p1] * a1 + sdData[p2] * a2 + sdData[p3] * a3) / A;
				o[q4 + 1] = (sdData[p0 + 1] * a0 + sdData[p1 + 1] * a1 + sdData[p2 + 1] * a2 + sdData[p3 + 1] * a3) / A;
				o[q4 + 2] = (sdData[p0 + 2] * a0 + sdData[p1 + 2] * a1 + sdData[p2 + 2] * a2 + sdData[p3 + 2] * a3) / A;
				o[q4 + 3] = A;
			}
		}
		outCtx.putImageData(im, 0, 0);
	}
	//#endregion
	//#region src/shared/subtitleRenderer.ts
	var sharedFxCanvas = null;
	var sharedLineWarpCanvas = null;
	function buildCanvasFilterCss(config) {
		const cfg = sanitizeConfig(config);
		const parts = [];
		if (cfg.stroke.enabled && cfg.stroke.widthScalePct > 0) {
			const outlinePx = Math.max(.5, Number((1.5 * cfg.stroke.widthScalePct / 100).toFixed(2)));
			const c = cfg.stroke.color;
			parts.push(`drop-shadow(${outlinePx}px 0 0 ${c})`, `drop-shadow(-${outlinePx}px 0 0 ${c})`, `drop-shadow(0 ${outlinePx}px 0 ${c})`, `drop-shadow(0 -${outlinePx}px 0 ${c})`);
		}
		if (cfg.shadow.enabled && cfg.shadow.intensityPct > 0) {
			const rgb = hexToRgb(cfg.shadow.color);
			const alpha = shysClamp(cfg.shadow.intensityPct / 100, 0, 1).toFixed(2);
			parts.push(`drop-shadow(${cfg.shadow.offsetXPx}px ${cfg.shadow.offsetYPx}px ${cfg.shadow.blurPx}px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha}))`);
		}
		return parts.length > 0 ? parts.join(" ") : "none";
	}
	function renderSubtitleFrame(params) {
		const { ctx, width, height, dpr, charStates, now, spikeEnv, dramaMode, config, fxCanvas, profile } = params;
		if (!ctx) return;
		const safeDpr = typeof dpr === "number" && Number.isFinite(dpr) ? dpr : 1;
		const W = width;
		const H = height;
		const cfg = sanitizeConfig(config);
		const activeProfile = profile || EXTENSION_REALTIME_PROFILE;
		ctx.save();
		ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
		ctx.clearRect(0, 0, W, H);
		if (!Array.isArray(charStates) || charStates.length === 0) {
			ctx.restore();
			return;
		}
		const fontScale = cfg.typography.fontScalePct / 100;
		const coh = cfg.coordination;
		const sizeRule = findRuleById(cfg.rules, "size");
		const crackRule = findRuleById(cfg.rules, "crack");
		const warpRule = findRuleById(cfg.rules, "warp");
		const minFontPx = sizeRule.on ? Math.max(16, Math.round((sizeRule.outMin ?? 38) * .55 * fontScale)) : 18;
		const maxFontPx = sizeRule.on ? Math.max(minFontPx + 8, Math.round((sizeRule.outMax ?? 100) * .74 * fontScale)) : Math.round(74 * fontScale);
		const baseSize = shysClamp(Math.round(W * .038 * fontScale), minFontPx, Math.min(maxFontPx, 76));
		const isDemo = (dramaMode || "demo") === "demo";
		const maxLineW = W * .88;
		const letterGap = cfg.typography.letterSpacingPx;
		const globalOpacity = shysClamp(cfg.typography.opacityPct / 100, .2, 1);
		const animEnabled = cfg.animation.enabled;
		const useWholeLineLiquify = animEnabled && coh.lineWarp && warpRule.on && charStates.some((st) => typeof st.stRel === "number" || (st.warpStrength || 0) > 0);
		const speedMul = cfg.animation.speedPct / 100;
		const intensityMul = cfg.animation.intensityPct / 100;
		const crackScale = crackRule.on ? shysClamp((crackRule.outMax || 1.6) / 1.6, .2, 2) : 0;
		const rgb = hexToRgb(cfg.typography.color);
		const fontFamily = cfg.typography.fontFamily;
		const scratchCanvas = fxCanvas || sharedFxCanvas || (sharedFxCanvas = document.createElement("canvas"));
		const items = charStates.map((st) => {
			const effectiveSizeMul = animEnabled && sizeRule.on ? st.sizeMul : 1;
			const effectiveSx = animEnabled ? st.sx : 1;
			const effectiveFx = animEnabled ? st.fx === "spiky" && !crackRule.on ? "none" : st.fx : "none";
			const sz = shysClamp(Math.round(baseSize * effectiveSizeMul), minFontPx, isDemo ? maxFontPx : Math.min(maxFontPx, Math.round(58 * fontScale)));
			const ml = animEnabled ? Math.max(0, st.ml || 0) : 0;
			let measuredW = null;
			if (st.ch !== " " && isLatinOrAsciiChar(st.ch) && typeof ctx.measureText === "function") {
				ctx.font = `${st.weight} ${sz}px ${fontFamily}`;
				const metrics = ctx.measureText(st.ch);
				if (metrics && typeof metrics.width === "number" && metrics.width > 2) measuredW = metrics.width;
			}
			return {
				st,
				sz,
				w: computeCharAdvancePx(st.ch, sz, effectiveSx, effectiveFx, letterGap, coh.noOv, measuredW),
				ml,
				effectiveSx,
				effectiveFx
			};
		});
		const totalW = items.reduce((acc, it) => acc + it.ml + it.w, 0);
		const fitScale = totalW > maxLineW ? maxLineW / totalW : 1;
		const renderedW = totalW * fitScale;
		const refFixedW = Math.min(maxLineW, (baseSize + Math.max(0, letterGap)) * 10);
		let curX = params.anchorMode === "fixed-left" && totalW <= maxLineW ? Math.max((W - maxLineW) / 2, (W - refFixedW) / 2) : (W - renderedW) / 2;
		const baseY = H * shysClamp(.68 - (cfg.typography.lineHeight - 1.25) * .08, .48, .78);
		const maxDrawSz = items.reduce((m, it) => Math.max(m, Math.max(16, it.sz * fitScale)), 16);
		const T = now / 1e3 * speedMul;
		const isHoldMode = cfg.animation.playbackMode === "hold";
		const holdDurSec = Math.max(.14, cfg.animation.durationMs / 1e3 / Math.max(.3, speedMul));
		const positions = items.map((it) => {
			const drawMl = it.ml * fitScale;
			const drawW = it.w * fitScale;
			const drawSz = Math.max(16, it.sz * fitScale);
			const cx = curX + drawMl + drawW / 2;
			curX += drawMl + drawW;
			const yOff = animEnabled ? it.st.yOff * fitScale : 0;
			const baseAlignOff = computeBaselineOffsetPx(maxDrawSz, drawSz, coh.base, coh.bm);
			return {
				...it,
				drawW,
				drawSz,
				cx,
				yOff,
				baseAlignOff
			};
		});
		if (coh.curve && positions.length >= 2 && typeof ctx.beginPath === "function") {
			const pts = positions.filter((p) => p.st.ch && p.st.ch.trim());
			if (pts.length >= 2 && pts.some((p) => Math.abs(p.yOff) > 1)) {
				ctx.save();
				ctx.beginPath();
				ctx.moveTo(pts[0].cx, baseY + pts[0].yOff + pts[0].baseAlignOff);
				for (let i = 1; i < pts.length; i++) {
					const prev = pts[i - 1];
					const curr = pts[i];
					const midX = (prev.cx + curr.cx) / 2;
					const midY = (baseY + prev.yOff + prev.baseAlignOff + baseY + curr.yOff + curr.baseAlignOff) / 2;
					ctx.quadraticCurveTo(prev.cx, baseY + prev.yOff + prev.baseAlignOff, midX, midY);
				}
				const last = pts[pts.length - 1];
				ctx.lineTo(last.cx, baseY + last.yOff + last.baseAlignOff);
				ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(.28 * globalOpacity).toFixed(2)})`;
				ctx.lineWidth = 2;
				if (typeof ctx.setLineDash === "function") ctx.setLineDash([4, 4]);
				ctx.stroke();
				ctx.restore();
			}
		}
		for (let i = 0; i < positions.length; i++) {
			const { st, drawSz, cx, yOff, baseAlignOff, effectiveSx, effectiveFx } = positions[i];
			if (!st.ch || !st.ch.trim()) continue;
			const age = Math.max(0, (now - (st.bornAt || now)) / 1e3);
			const popDur = .14 / Math.max(.3, speedMul);
			const pop = animEnabled ? shysEase(age / popDur) : 1;
			const enterY = 0;
			const holdProgress = isHoldMode && !st.keepMotion ? shysClamp(age / holdDurSec, 0, 1) : 1;
			const holdEase = isHoldMode && !st.keepMotion ? shysEase(holdProgress) : 1;
			const isFrozen = isHoldMode && !st.keepMotion && holdProgress >= 1;
			const charT = isHoldMode && !st.keepMotion ? holdEase * holdDurSec : T;
			const morphMul = isHoldMode && !st.keepMotion ? .25 + .75 * holdEase : 1;
			const shakeAmp = animEnabled && !isFrozen ? (st.shakePx || 0) * fitScale : 0;
			const vibAmp = animEnabled && !isFrozen ? (st.vibPx || 0) * fitScale : 0;
			const jitterX = (shakeAmp ? Math.sin(charT * 42 + st.idx * 2.1) * shakeAmp : 0) + (vibAmp ? Math.sin(charT * 58 + st.idx * 3.7) * vibAmp * .45 : 0);
			const jitterY = (shakeAmp ? Math.cos(charT * 37 + st.idx * 1.9) * shakeAmp * .7 : 0) + (vibAmp ? Math.cos(charT * 64 + st.idx * 2.9) * vibAmp * .45 : 0);
			const txOff = animEnabled ? (st.txOff || 0) * fitScale * (isHoldMode ? holdEase : 1) : 0;
			const cy = baseY + yOff + enterY + baseAlignOff + jitterY;
			ctx.save();
			ctx.translate(cx + txOff + jitterX, cy);
			if (animEnabled && typeof st.swayDeg === "number" && Math.abs(st.swayDeg) > .1) {
				const swayRad = Math.sin(charT * 11 + st.idx * .8) * st.swayDeg * Math.PI / 180;
				ctx.rotate(swayRad);
			} else if (animEnabled && !coh.upright && st.rot !== 0) ctx.rotate(st.rot * (isHoldMode ? holdEase : 1) * Math.PI / 180);
			if (animEnabled && typeof st.skewDeg === "number" && Math.abs(st.skewDeg) > .1) ctx.transform(1, 0, Math.tan(st.skewDeg * Math.PI / 180), 1, 0, 0);
			const burstBoost = animEnabled && !isHoldMode && effectiveFx === "spiky" && spikeEnv && spikeEnv.active ? 1 + .12 * intensityMul * spikeEnv.amplitude : 1;
			const effectiveSy = animEnabled && typeof st.sy === "number" ? st.sy : 1;
			ctx.scale(effectiveSx * burstBoost, effectiveSy * burstBoost);
			const fadeAlpha = animEnabled ? pop : 1;
			ctx.globalAlpha = shysClamp(st.alpha * fadeAlpha * globalOpacity, 0, 1);
			const activeFontFamily = st.fontOverride || fontFamily;
			const drawWeight = st.fx !== "none" || st.weight >= 800 ? st.weight : cfg.typography.fontWeight;
			if (animEnabled && st.echoPx && st.echoPx > .5) {
				ctx.save();
				ctx.globalAlpha = shysClamp(ctx.globalAlpha * .35, .08, .45);
				ctx.font = `${drawWeight} ${drawSz.toFixed(1)}px ${activeFontFamily}`;
				ctx.textAlign = "center";
				ctx.textBaseline = "middle";
				ctx.fillStyle = cfg.typography.color;
				ctx.fillText(st.ch, st.echoPx * fitScale, drawSz * .04);
				ctx.restore();
			}
			if (effectiveFx === "spiky") {
				const spikeMul = isHoldMode ? .95 * morphMul : spikeEnv && spikeEnv.active ? .85 + .45 * spikeEnv.amplitude : .72;
				const amt = shysClamp(st.fxAmt * intensityMul * crackScale * spikeMul, .2, 1.45);
				const dim = drawSpikyGlyph(scratchCanvas, st.ch, drawSz, drawWeight, amt, charT, st.idx + 3, activeFontFamily, rgb, activeProfile);
				ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
				if (animEnabled && st.explodeSpread && st.explodeSpread > .5) {
					const spread = st.explodeSpread * fitScale * shysClamp(age / .22, .35, 1.15);
					ctx.save();
					ctx.fillStyle = cfg.typography.color;
					for (let f = 0; f < 6; f++) {
						const ang = shysRnd(st.idx * 19 + f * 7) * Math.PI * 2;
						const dist = spread * (.65 + shysRnd(st.idx * 11 + f * 13) * .85);
						const fragSz = Math.max(2, drawSz * (.06 + shysRnd(f * 17 + st.idx) * .06));
						ctx.globalAlpha = shysClamp(.85 * globalOpacity, .2, .9);
						ctx.fillRect(Math.cos(ang) * dist - fragSz / 2, Math.sin(ang) * dist - fragSz / 2, fragSz, fragSz * .65);
					}
					ctx.restore();
				}
			} else if (effectiveFx === "liquify" && !useWholeLineLiquify) {
				const dim = drawLiquifyGlyph(scratchCanvas, st.ch, drawSz, drawWeight, shysClamp(st.fxAmt * intensityMul * morphMul, .5, 24), charT, st.idx + 7, shysClamp(coh.tex, .5, 2.5), activeFontFamily, rgb, activeProfile);
				ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
			} else if (effectiveFx === "ripple") {
				const dim = drawRippleGlyph(scratchCanvas, st.ch, drawSz, drawWeight, shysClamp(st.fxAmt * intensityMul * morphMul, .8, 6), charT, activeFontFamily, rgb, activeProfile);
				ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
			} else if (effectiveFx === "bulge") {
				const dim = drawBulgeGlyph(scratchCanvas, st.ch, drawSz, drawWeight, shysClamp(st.fxAmt * intensityMul * morphMul, .15, .85), activeFontFamily, rgb, activeProfile);
				ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
			} else if (animEnabled && st.splitOffsetPx && st.splitOffsetPx > .5 && typeof ctx.clip === "function") {
				const splitPx = st.splitOffsetPx * fitScale;
				const box = drawSz * 1.1;
				const drawHalf = (isTop, dx, dy) => {
					ctx.save();
					ctx.beginPath();
					if (isTop) ctx.rect(-box, -box, box * 2, box);
					else ctx.rect(-box, 0, box * 2, box);
					ctx.clip();
					ctx.font = `${drawWeight} ${drawSz.toFixed(1)}px ${activeFontFamily}`;
					ctx.textAlign = "center";
					ctx.textBaseline = "middle";
					if (cfg.stroke.enabled && cfg.stroke.widthScalePct > 0) {
						ctx.lineJoin = "round";
						ctx.miterLimit = 2;
						ctx.strokeStyle = cfg.stroke.color;
						const baseStroke = Math.max(3, drawSz * .16);
						ctx.lineWidth = Math.max(.5, baseStroke * cfg.stroke.widthScalePct / 100);
						ctx.strokeText(st.ch, dx, drawSz * .04 + dy);
					}
					ctx.fillStyle = cfg.typography.color;
					ctx.fillText(st.ch, dx, drawSz * .04 + dy);
					ctx.restore();
				};
				drawHalf(true, -splitPx * .65, -splitPx * .35);
				drawHalf(false, splitPx * .65, splitPx * .35);
			} else {
				if (st.blur > .2) ctx.filter = `blur(${st.blur.toFixed(1)}px)`;
				ctx.font = `${drawWeight} ${drawSz.toFixed(1)}px ${activeFontFamily}`;
				ctx.textAlign = "center";
				ctx.textBaseline = "middle";
				if (cfg.stroke.enabled && cfg.stroke.widthScalePct > 0) {
					ctx.lineJoin = "round";
					ctx.miterLimit = 2;
					ctx.strokeStyle = cfg.stroke.color;
					const baseStroke = Math.max(3, drawSz * .16);
					ctx.lineWidth = Math.max(.5, baseStroke * cfg.stroke.widthScalePct / 100);
					ctx.strokeText(st.ch, 0, drawSz * .04);
				}
				ctx.fillStyle = cfg.typography.color;
				ctx.fillText(st.ch, 0, drawSz * .04);
			}
			ctx.restore();
		}
		ctx.restore();
		if (useWholeLineLiquify && ctx.canvas) {
			const brushes = buildWholeLineLiquifyBrushes(positions.filter((p) => p.st.ch && p.st.ch.trim()).map((p) => {
				const age = Math.max(0, (now - (p.st.bornAt || now)) / 1e3);
				const holdProgress = isHoldMode ? shysClamp(age / holdDurSec, 0, 1) : 1;
				const flowSec = typeof p.st.endSec === "number" && Number.isFinite(p.st.endSec) ? p.st.endSec : isHoldMode ? holdDurSec : T;
				return {
					cx: p.cx,
					cy: baseY + p.yOff + p.baseAlignOff,
					fontSizePx: p.drawSz,
					stRel: typeof p.st.stRel === "number" ? p.st.stRel : 0,
					warpStrengthPx: (p.st.warpStrength || 0) * fitScale * intensityMul,
					tone: p.st.tone,
					flowSec,
					progress: holdProgress,
					appearAlpha: shysClamp(p.st.alpha, 0, 1)
				};
			}), {
				warpOutMax: warpRule.outMax,
				tex: coh.tex
			});
			if (brushes.length > 0) {
				const warpCanvas = sharedLineWarpCanvas || (sharedLineWarpCanvas = document.createElement("canvas"));
				applyWholeLineLiquify(ctx.canvas, warpCanvas, brushes, 0, 0, W, dpr || 1, WHOLE_LINE_LIQUIFY_DEFAULTS.gridStepPx);
				ctx.save();
				ctx.setTransform(1, 0, 0, 1, 0, 0);
				ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
				ctx.drawImage(warpCanvas, 0, 0);
				ctx.restore();
			}
		}
	}
	var ShysSubtitleRendererApi = {
		shysRnd,
		shysEase,
		PERFORMANCE_PROFILES,
		EFFECT_REGISTRY,
		WHOLE_LINE_LIQUIFY_DEFAULTS,
		buildCanvasFilterCss,
		getGlyphMask,
		drawSpikyGlyph,
		drawRippleGlyph,
		drawBulgeGlyph,
		drawLiquifyGlyph,
		buildWholeLineLiquifyBrushes,
		applyWholeLineLiquify,
		computeCharAdvancePx,
		measureCharVisualUnits,
		measureTextVisualUnits,
		renderSubtitleFrame
	};
	//#endregion
	exports.ShysSubtitleRendererApi = ShysSubtitleRendererApi;
	exports.default = ShysSubtitleRendererApi;
	exports.buildCanvasFilterCss = buildCanvasFilterCss;
	exports.renderSubtitleFrame = renderSubtitleFrame;
	return exports;
})({});

(function (g) {
  if (typeof ShysSubtitleRenderer !== 'undefined') {
    var api = ShysSubtitleRenderer.default || ShysSubtitleRenderer;
    g.ShysSubtitleRenderer = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
