/* AUTO-GENERATED FROM src/shared/subtitleRenderer.ts — DO NOT EDIT DIRECTLY */
/* Run `npm run sync:ext-core` after modifying src/shared/ */
var ShysSubtitleRenderer = (function(exports) {
	Object.defineProperties(exports, {
		__esModule: { value: true },
		[Symbol.toStringTag]: { value: "Module" }
	});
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
			sensitivity: 1.15,
			triggerThreshold: 1.45,
			audioOffsetMs: -80
		})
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
		"animation.audioOffsetMs": {
			min: -500,
			max: 500,
			step: 10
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
			}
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
		const snappedWeight = Math.round(clampField(t.fontWeight, "typography.fontWeight", def.typography.fontWeight, 0) / 100) * 100;
		return {
			schemaVersion: 1,
			typography: {
				fontFamily: sanitizeFontFamily(t.fontFamily),
				fontScalePct: clampField(t.fontScalePct, "typography.fontScalePct", def.typography.fontScalePct, 0),
				fontWeight: clampNumber(snappedWeight, 400, 900, def.typography.fontWeight),
				color: sanitizeHexColor(t.color, def.typography.color),
				letterSpacingPx: clampField(t.letterSpacingPx, "typography.letterSpacingPx", def.typography.letterSpacingPx, 1),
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
				audioOffsetMs: clampField(a.audioOffsetMs, "animation.audioOffsetMs", def.animation.audioOffsetMs, 0)
			}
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
	//#endregion
	//#region src/shared/subtitleRenderer.ts
	var sharedFxCanvas = null;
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
		const baseSize = shysClamp(Math.round(W * .038 * fontScale), 18, 76);
		const isDemo = (dramaMode || "demo") === "demo";
		const maxLineW = W * .88;
		const letterGap = cfg.typography.letterSpacingPx;
		const globalOpacity = shysClamp(cfg.typography.opacityPct / 100, .2, 1);
		const animEnabled = cfg.animation.enabled;
		const speedMul = cfg.animation.speedPct / 100;
		const intensityMul = cfg.animation.intensityPct / 100;
		const rgb = hexToRgb(cfg.typography.color);
		const fontFamily = cfg.typography.fontFamily;
		const scratchCanvas = fxCanvas || sharedFxCanvas || (sharedFxCanvas = document.createElement("canvas"));
		const items = charStates.map((st) => {
			const effectiveSizeMul = animEnabled ? st.sizeMul : 1;
			const effectiveSx = animEnabled ? st.sx : 1;
			const effectiveFx = animEnabled ? st.fx : "none";
			const sz = shysClamp(Math.round(baseSize * effectiveSizeMul), 16, isDemo ? Math.round(74 * fontScale) : Math.round(58 * fontScale));
			return {
				st,
				sz,
				w: st.ch === " " ? sz * .35 : Math.max(8, sz * effectiveSx + (effectiveFx === "spiky" ? sz * .42 + Math.max(0, letterGap - 6) : letterGap)),
				effectiveSx,
				effectiveFx
			};
		});
		const totalW = items.reduce((acc, it) => acc + it.w, 0);
		const fitScale = totalW > maxLineW ? maxLineW / totalW : 1;
		let curX = (W - totalW * fitScale) / 2;
		const baseY = H * shysClamp(.68 - (cfg.typography.lineHeight - 1.25) * .08, .48, .78);
		const T = now / 1e3 * speedMul;
		for (let i = 0; i < items.length; i++) {
			const { st, sz, w, effectiveSx, effectiveFx } = items[i];
			const drawW = w * fitScale;
			const drawSz = Math.max(16, sz * fitScale);
			const cx = curX + drawW / 2;
			curX += drawW;
			if (!st.ch || !st.ch.trim()) continue;
			const age = (now - (st.bornAt || now)) / 1e3;
			const popDur = .14 / Math.max(.3, speedMul);
			const pop = animEnabled ? shysEase(age / popDur) : 1;
			const enterY = animEnabled ? (1 - pop) * 14 : 0;
			const cy = baseY + (animEnabled ? st.yOff * fitScale : 0) + enterY;
			ctx.save();
			ctx.translate(cx, cy);
			if (animEnabled && st.rot !== 0) ctx.rotate(st.rot * Math.PI / 180);
			const burstBoost = animEnabled && effectiveFx === "spiky" && spikeEnv && spikeEnv.active ? 1 + .12 * intensityMul * spikeEnv.amplitude : 1;
			ctx.scale(effectiveSx * burstBoost, burstBoost);
			ctx.globalAlpha = shysClamp(st.alpha * (.35 + .65 * pop) * globalOpacity, .15, 1);
			const drawWeight = st.fx !== "none" || st.weight >= 800 ? st.weight : cfg.typography.fontWeight;
			if (effectiveFx === "spiky") {
				const amt = shysClamp(st.fxAmt * intensityMul * (spikeEnv && spikeEnv.active ? .85 + .45 * spikeEnv.amplitude : .72), .2, 1.15);
				const dim = drawSpikyGlyph(scratchCanvas, st.ch, drawSz, drawWeight, amt, T, st.idx + 3, fontFamily, rgb, activeProfile);
				ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
			} else if (effectiveFx === "ripple") {
				const dim = drawRippleGlyph(scratchCanvas, st.ch, drawSz, drawWeight, shysClamp(st.fxAmt * intensityMul, .8, 6), T, fontFamily, rgb, activeProfile);
				ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
			} else if (effectiveFx === "bulge") {
				const dim = drawBulgeGlyph(scratchCanvas, st.ch, drawSz, drawWeight, shysClamp(st.fxAmt * intensityMul, .15, .85), fontFamily, rgb, activeProfile);
				ctx.drawImage(scratchCanvas, -dim.w / 2, -dim.h / 2);
			} else {
				if (st.blur > .2) ctx.filter = `blur(${st.blur.toFixed(1)}px)`;
				ctx.font = `${drawWeight} ${drawSz.toFixed(1)}px ${fontFamily}`;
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
	}
	var ShysSubtitleRendererApi = {
		shysRnd,
		shysEase,
		PERFORMANCE_PROFILES,
		EFFECT_REGISTRY,
		buildCanvasFilterCss,
		getGlyphMask,
		drawSpikyGlyph,
		drawRippleGlyph,
		drawBulgeGlyph,
		drawLiquifyGlyph,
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
