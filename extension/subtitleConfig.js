/* AUTO-GENERATED FROM src/shared/subtitleConfig.ts — DO NOT EDIT DIRECTLY */
/* Run `npm run sync:ext-core` after modifying src/shared/ */
var ShysSubtitleConfig = (function(exports) {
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
	//#endregion
	//#region src/shared/subtitleRules.ts
	var EFFECT_PRIORITY = Object.freeze([
		"crack",
		"warp",
		"vib",
		"shake",
		"blur"
	]);
	var MAPPING_RULE_REGISTRY = Object.freeze([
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
	var COORDINATION_REGISTRY = Object.freeze([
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
	function mapRuleValue(v, r) {
		const inMin = r.inMin ?? 0;
		const inMax = r.inMax ?? 1;
		const outMin = r.outMin ?? 0;
		const outMax = r.outMax;
		return outMin + clampNum((v - inMin) / (inMax - inMin || 1), 0, 1, 0) * (outMax - outMin);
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
	* 共用特效優先順序與每字特效上限（coh.budget）篩選
	*/
	function selectCharEffectsByBudget(candidates, budget, overrides) {
		const ov = overrides || {};
		const ordered = candidates.slice().sort((a, b) => {
			const ovDiff = Number(ov[b] === 1) - Number(ov[a] === 1);
			if (ovDiff !== 0) return ovDiff;
			const ia = EFFECT_PRIORITY.indexOf(a);
			const ib = EFFECT_PRIORITY.indexOf(b);
			return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
		});
		const forcedCount = ordered.filter((x) => ov[x] === 1).length;
		return new Set(ordered.slice(0, Math.max(Math.max(1, budget), forcedCount)));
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
	//#endregion
	//#region src/shared/subtitleConfig.ts
	var SCHEMA_VERSION = 1;
	var EXPORT_FORMAT = "shys-subtitle-config";
	var STORAGE_KEYS = Object.freeze({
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
	function getBoundForPath(path) {
		return FIELD_BOUNDS[path] || null;
	}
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
	function computeSpikeTiming(durationMs) {
		const ratio = clampField(durationMs, "animation.durationMs", DEFAULT_SUBTITLE_CONFIG.animation.durationMs, 0) / 565;
		return {
			attackMs: Math.max(15, Math.round(65 * ratio)),
			holdMs: Math.max(30, Math.round(240 * ratio)),
			releaseMs: Math.max(30, Math.round(260 * ratio))
		};
	}
	function exportConfigJson(config, presetName) {
		return JSON.stringify({
			format: EXPORT_FORMAT,
			schemaVersion: 1,
			name: typeof presetName === "string" && presetName.trim() ? presetName.trim().slice(0, 48) : "自訂設定",
			exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
			config: sanitizeConfig(config)
		}, null, 2);
	}
	function importConfigJson(jsonText) {
		if (typeof jsonText !== "string" || !jsonText.trim()) return {
			ok: false,
			error: "匯入內容是空的，請貼上或選擇有效的 JSON 設定檔。"
		};
		let parsed;
		try {
			parsed = JSON.parse(jsonText);
		} catch {
			return {
				ok: false,
				error: "JSON 格式錯誤，請確認檔案未損毀或有漏括號。"
			};
		}
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {
			ok: false,
			error: "設定檔結構不正確，必須為 JSON 物件。"
		};
		const obj = parsed;
		const nestedCfg = obj.config && typeof obj.config === "object" ? obj.config : null;
		const version = typeof obj.schemaVersion === "number" ? obj.schemaVersion : typeof nestedCfg?.schemaVersion === "number" ? nestedCfg.schemaVersion : 1;
		if (!Number.isInteger(version) || version < 1 || version > 1) return {
			ok: false,
			error: `不支援的設定檔版本（v${String(version)}），目前外掛支援至 v1。`
		};
		if (obj.format && obj.format !== "shys-subtitle-config") return {
			ok: false,
			error: "這不是 SHYS 字幕設定檔（format 欄位不符）。"
		};
		const candidate = nestedCfg || obj;
		if (!candidate.typography && !candidate.stroke && !candidate.shadow && !candidate.animation && !candidate.rules && !candidate.coordination && !candidate.coh) return {
			ok: false,
			error: "找不到任何字幕設定欄位（typography / stroke / shadow / animation / rules / coordination）。"
		};
		return {
			ok: true,
			name: typeof obj.name === "string" && obj.name.trim() ? obj.name.trim().slice(0, 48) : "匯入的設定",
			config: sanitizeConfig(candidate)
		};
	}
	function sanitizePresets(rawList) {
		if (!Array.isArray(rawList)) return [];
		const seen = /* @__PURE__ */ new Set();
		const result = [];
		for (let i = 0; i < rawList.length && result.length < 30; i++) {
			const item = rawList[i];
			if (!item || typeof item !== "object") continue;
			const id = typeof item.id === "string" && item.id.trim() ? item.id.trim().slice(0, 64) : `preset-${i + 1}`;
			if (seen.has(id)) continue;
			seen.add(id);
			result.push({
				id,
				name: typeof item.name === "string" && item.name.trim() ? item.name.trim().slice(0, 48) : `預設組合 ${i + 1}`,
				updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : (/* @__PURE__ */ new Date()).toISOString(),
				config: sanitizeConfig(item.config)
			});
		}
		return result;
	}
	function upsertPreset(list, name, config) {
		const cleanName = typeof name === "string" ? name.trim().slice(0, 48) : "";
		if (!cleanName) return {
			ok: false,
			error: "請輸入預設組合名稱。",
			presets: sanitizePresets(list)
		};
		const existing = sanitizePresets(list);
		const safeConfig = sanitizeConfig(config);
		const nowIso = (/* @__PURE__ */ new Date()).toISOString();
		const matchIdx = existing.findIndex((p) => p.name === cleanName);
		if (matchIdx >= 0) {
			const updated = existing.slice();
			updated[matchIdx] = {
				...updated[matchIdx],
				updatedAt: nowIso,
				config: safeConfig
			};
			return {
				ok: true,
				preset: updated[matchIdx],
				presets: updated
			};
		}
		const newPreset = {
			id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
			name: cleanName,
			updatedAt: nowIso,
			config: safeConfig
		};
		return {
			ok: true,
			preset: newPreset,
			presets: [...existing, newPreset].slice(-30)
		};
	}
	function deletePreset(list, id) {
		return sanitizePresets(list).filter((p) => p.id !== id);
	}
	function getDefaultStorageArea() {
		return globalThis.chrome?.storage?.local || null;
	}
	function storageGet(storageArea, key, fallback) {
		const area = storageArea || getDefaultStorageArea();
		if (!area || typeof area.get !== "function") return Promise.resolve(fallback);
		return new Promise((resolve) => {
			try {
				area.get({ [key]: fallback }, (res) => resolve(res ? res[key] : fallback));
			} catch {
				resolve(fallback);
			}
		});
	}
	function storageSet(storageArea, key, value) {
		const area = storageArea || getDefaultStorageArea();
		if (!area || typeof area.set !== "function") return Promise.resolve(value);
		return new Promise((resolve) => {
			try {
				area.set({ [key]: value }, () => resolve(value));
			} catch {
				resolve(value);
			}
		});
	}
	function loadActiveConfig(storageArea) {
		return storageGet(storageArea, STORAGE_KEYS.activeConfig, null).then(sanitizeConfig);
	}
	function saveActiveConfig(storageArea, config) {
		return storageSet(storageArea, STORAGE_KEYS.activeConfig, sanitizeConfig(config));
	}
	function loadPresets(storageArea) {
		return storageGet(storageArea, STORAGE_KEYS.presets, []).then(sanitizePresets);
	}
	function savePresets(storageArea, list) {
		return storageSet(storageArea, STORAGE_KEYS.presets, sanitizePresets(list));
	}
	var ShysSubtitleConfigApi = {
		SCHEMA_VERSION: 1,
		EXPORT_FORMAT,
		STORAGE_KEYS,
		FONT_FAMILY_OPTIONS,
		FIELD_BOUNDS,
		DEFAULT_SUBTITLE_CONFIG,
		getBoundForPath,
		cloneDefaultConfig,
		sanitizeHexColor,
		hexToRgb,
		sanitizeConfig,
		computeSpikeTiming,
		exportConfigJson,
		importConfigJson,
		sanitizePresets,
		upsertPreset,
		deletePreset,
		loadActiveConfig,
		saveActiveConfig,
		loadPresets,
		savePresets,
		MAPPING_RULE_REGISTRY,
		COORDINATION_REGISTRY,
		EFFECT_PRIORITY,
		DEFAULT_RULES,
		DEFAULT_COHERENCE,
		cloneDefaultRules,
		cloneDefaultCoherence,
		findRuleById,
		mapRuleValue,
		sanitizeRules,
		sanitizeCoherence,
		selectCharEffectsByBudget,
		computeBaselineOffsetPx,
		computeNoOverlapAdvancePx
	};
	//#endregion
	exports.DEFAULT_SUBTITLE_CONFIG = DEFAULT_SUBTITLE_CONFIG;
	exports.EXPORT_FORMAT = EXPORT_FORMAT;
	exports.FIELD_BOUNDS = FIELD_BOUNDS;
	exports.FONT_FAMILY_OPTIONS = FONT_FAMILY_OPTIONS;
	exports.SCHEMA_VERSION = SCHEMA_VERSION;
	exports.STORAGE_KEYS = STORAGE_KEYS;
	exports.ShysSubtitleConfigApi = ShysSubtitleConfigApi;
	exports.default = ShysSubtitleConfigApi;
	exports.cloneDefaultConfig = cloneDefaultConfig;
	exports.computeSpikeTiming = computeSpikeTiming;
	exports.deletePreset = deletePreset;
	exports.exportConfigJson = exportConfigJson;
	exports.getBoundForPath = getBoundForPath;
	exports.hexToRgb = hexToRgb;
	exports.importConfigJson = importConfigJson;
	exports.loadActiveConfig = loadActiveConfig;
	exports.loadPresets = loadPresets;
	exports.sanitizeConfig = sanitizeConfig;
	exports.sanitizeHexColor = sanitizeHexColor;
	exports.sanitizePresets = sanitizePresets;
	exports.saveActiveConfig = saveActiveConfig;
	exports.savePresets = savePresets;
	exports.upsertPreset = upsertPreset;
	return exports;
})({});

(function (g) {
  if (typeof ShysSubtitleConfig !== 'undefined') {
    var api = ShysSubtitleConfig.default || ShysSubtitleConfig;
    g.ShysSubtitleConfig = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
