import type {
	DiscountLookupResponse,
	GameCheckResponse,
	GameNewResponse,
	OrderReceipt,
	ProductRow,
} from "../worker/types.ts";

interface CartLine {
	productId: string;
	quantity: number;
	customPaintNote: string;
}

interface ActiveDiscount {
	code: string;
	discountPercent: 10 | 15 | 20;
	matchedPhrase?: string;
	expiresAt?: number;
}

interface BrickSlot {
	id: string;
	word: string;
	label: string;
	imageUrl: string;
	outlined: boolean;
	needsLabel?: boolean;
}

const STORAGE_CART_KEY = "dhakabrick_cart_v1";
const STORAGE_DISCOUNT_KEY = "dhakabrick_discount_v1";
const STORAGE_SESSION_KEY = "dhakabrick_game_session_v1";
const MAX_TRAY_WORDS = 5;

type ShopFilter = "all" | "metallic" | "painted-dhaka" | "painted-hero" | "merch";

const state = {
	products: [] as ProductRow[],
	shopFilter: "all" as ShopFilter,
	cart: loadJson<CartLine[]>(STORAGE_CART_KEY, []),
	discount: loadJson<ActiveDiscount | null>(STORAGE_DISCOUNT_KEY, null),
	sessionId: "",
	bricks: [] as BrickSlot[],
	trayIds: [] as string[],
	matchedWallIndices: new Set<number>(),
	matchedTrayIndices: new Set<number>(),
	wallPlayed: false,
	checking: false,
};

function loadJson<T>(key: string, fallback: T): T {
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return fallback;
		return JSON.parse(raw) as T;
	} catch {
		return fallback;
	}
}

function saveJson(key: string, value: unknown): void {
	try {
		if (value === null) {
			localStorage.removeItem(key);
		} else {
			localStorage.setItem(key, JSON.stringify(value));
		}
	} catch {
		// Ignore quota / privacy mode errors
	}
}

function formatExpiry(ms: number): string {
	return new Intl.DateTimeFormat(undefined, {
		year: "numeric",
		month: "short",
		day: "numeric",
	}).format(new Date(ms));
}

function formatBdt(amount: number): string {
	return `৳${new Intl.NumberFormat("en-BD").format(amount)}`;
}

function announce(text: string): void {
	const region = document.getElementById("game-announcer");
	if (!region) return;
	region.textContent = "";
	window.setTimeout(() => {
		region.textContent = text;
	}, 40);
}

function setGameStatus(text: string, tone: "neutral" | "success" | "error" = "neutral"): void {
	const el = document.getElementById("game-status");
	if (!el) return;
	el.textContent = text;
	el.classList.remove("is-success", "is-error");
	if (tone === "success") el.classList.add("is-success");
	if (tone === "error") el.classList.add("is-error");
}

function getRowsFromBricks(): string[][] {
	const rows: string[][] = [];
	for (let r = 0; r < 5; r++) {
		rows.push(state.bricks.slice(r * 3, r * 3 + 3).map((b) => b.word));
	}
	return rows;
}

function getTrayWords(): string[] {
	const map = new Map(state.bricks.map((b) => [b.id, b.word]));
	return state.trayIds.map((id) => map.get(id) ?? "").filter(Boolean);
}

/* ---------- Mobile menu & dialog progressive enhancement ---------- */

function setupNavigation(): void {
	const yearEl = document.getElementById("year");
	if (yearEl) yearEl.textContent = String(new Date().getFullYear());

	const toggle = document.getElementById("menu-toggle") as HTMLButtonElement | null;
	const mobileNav = document.getElementById("mobile-nav");
	if (!toggle || !mobileNav) return;

	const closeMenu = () => {
		toggle.setAttribute("aria-expanded", "false");
		toggle.setAttribute("aria-label", "Open menu");
		mobileNav.hidden = true;
	};

	toggle.addEventListener("click", () => {
		const expanded = toggle.getAttribute("aria-expanded") === "true";
		if (expanded) {
			closeMenu();
		} else {
			toggle.setAttribute("aria-expanded", "true");
			toggle.setAttribute("aria-label", "Close menu");
			mobileNav.hidden = false;
		}
	});

	for (const link of mobileNav.querySelectorAll("a")) {
		link.addEventListener("click", closeMenu);
	}
}

function setupDialogFallbacks(): void {
	const dialog = document.getElementById("cart-dialog") as HTMLDialogElement | null;
	if (!dialog) return;

	// Fallback for browsers without Invoker Commands (command="show-modal" / "close")
	if (!("commandForElement" in HTMLButtonElement.prototype)) {
		document.getElementById("cart-open-btn")?.addEventListener("click", () => {
			if (!dialog.open) dialog.showModal();
		});
		for (const btn of dialog.querySelectorAll<HTMLButtonElement>('[command="close"]')) {
			btn.addEventListener("click", () => dialog.close());
		}
	}

	// Fallback for browsers without <dialog closedby="any">
	if (!("closedBy" in HTMLDialogElement.prototype)) {
		const isOutside = (e: PointerEvent) => {
			const rect = dialog.getBoundingClientRect();
			return e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
		};
		let startedOutside = false;
		dialog.addEventListener("pointerdown", (e) => {
			startedOutside = isOutside(e);
		});
		dialog.addEventListener("pointerup", (e) => {
			if (startedOutside && isOutside(e)) dialog.close();
		});
	}

	dialog.addEventListener("close", () => {
		dialog.returnValue = "";
	});

	// Refresh cart view whenever dialog opens
	document.getElementById("cart-open-btn")?.addEventListener("click", () => {
		showCartView();
		renderCart();
	});
}

/* ---------- Game: 5x3 falling brick wall + pointer drag + keyboard ---------- */

function renderTray(): void {
	const tray = document.getElementById("sentence-tray");
	if (!tray) return;

	tray.innerHTML = "";
	if (state.trayIds.length === 0) {
		const empty = document.createElement("p");
		empty.className = "tray-empty";
		empty.id = "tray-empty";
		empty.textContent = "Tap or drag bricks here to build a phrase";
		tray.append(empty);
		return;
	}

	const byId = new Map(state.bricks.map((b) => [b.id, b]));
	state.trayIds.forEach((id, idx) => {
		const brick = byId.get(id);
		if (!brick) return;
		const chip = document.createElement("button");
		chip.type = "button";
		chip.className = "tray-chip";
		chip.setAttribute("role", "listitem");
		chip.setAttribute("aria-label", `Remove ${brick.label} from sentence tray`);
		if (state.matchedTrayIndices.has(idx)) {
			chip.classList.add("is-matched");
		}
		const img = document.createElement("img");
		img.src = brick.imageUrl;
		img.alt = "";
		img.draggable = false;
		img.className = "tray-chip-img";
		const tag = document.createElement("span");
		tag.className = "tray-chip-word";
		tag.textContent = `${brick.word} ×`;
		chip.append(img, tag);
		chip.addEventListener("click", () => {
			state.trayIds = state.trayIds.filter((item) => item !== id);
			state.matchedTrayIndices.clear();
			renderTray();
			renderWall(false);
			announce(`Removed ${brick.label} from sentence tray`);
		});
		tray.append(chip);
	});
}

function renderWall(animateDrop: boolean): void {
	const wall = document.getElementById("brick-wall");
	if (!wall) return;

	const traySet = new Set(state.trayIds);
	wall.innerHTML = "";

	state.bricks.forEach((brick, index) => {
		const tile = document.createElement("button");
		tile.type = "button";
		tile.className = "brick-tile";
		tile.dataset.index = String(index);
		tile.dataset.id = brick.id;
		tile.setAttribute("role", "gridcell");
		const rowNum = Math.floor(index / 3) + 1;
		const colNum = (index % 3) + 1;
		const inTray = traySet.has(brick.id);
		tile.setAttribute(
			"aria-label",
			`${brick.label}, row ${rowNum} column ${colNum}${inTray ? ", in sentence tray" : ""}`,
		);
		tile.title = brick.label;

		const img = document.createElement("img");
		img.src = brick.imageUrl;
		img.alt = "";
		img.draggable = false;
		img.decoding = "async";
		img.loading = "eager";
		img.className = "brick-sticker-img";
		tile.append(img);

		if (brick.needsLabel) {
			const pill = document.createElement("span");
			pill.className = "brick-tag";
			pill.setAttribute("aria-hidden", "true");
			pill.textContent = brick.word;
			tile.append(pill);
		}

		if (brick.outlined) tile.classList.add("is-outlined");
		if (inTray) tile.classList.add("is-in-tray");
		if (state.matchedWallIndices.has(index)) tile.classList.add("is-matched");

		if (animateDrop) {
			tile.classList.add("is-falling");
			const rowDelay = (4 - Math.floor(index / 3)) * 55;
			const colDelay = (index % 3) * 45;
			tile.style.setProperty("--drop-delay", `${rowDelay + colDelay}ms`);
			const tilts = ["-4deg", "3deg", "-2.5deg", "4deg", "-3deg"];
			tile.style.setProperty("--drop-tilt", tilts[index % tilts.length]);
		}

		attachBrickInteractions(tile, index, brick);
		wall.append(tile);
	});
}

function swapBrickPositions(fromIndex: number, toIndex: number): void {
	if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
	if (fromIndex >= state.bricks.length || toIndex >= state.bricks.length) return;

	const next = [...state.bricks];
	[next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
	state.bricks = next;
	state.matchedWallIndices.clear();
	renderWall(false);
	const moved = state.bricks[toIndex];
	announce(
		`Swapped ${moved.word} to row ${Math.floor(toIndex / 3) + 1}, column ${(toIndex % 3) + 1}`,
	);
	void checkGame(true);
}

function toggleBrickInTray(brick: BrickSlot): void {
	if (state.trayIds.includes(brick.id)) {
		state.trayIds = state.trayIds.filter((id) => id !== brick.id);
		state.matchedTrayIndices.clear();
		renderTray();
		renderWall(false);
		announce(`Removed ${brick.word} from tray`);
		return;
	}
	if (state.trayIds.length >= MAX_TRAY_WORDS) {
		setGameStatus("Tray holds up to 5 bricks. Remove one to add another.", "error");
		return;
	}
	state.trayIds.push(brick.id);
	state.matchedTrayIndices.clear();
	renderTray();
	renderWall(false);
	announce(`Added ${brick.word} to tray`);
	if (state.trayIds.length >= 2) {
		void checkGame(true);
	}
}

function attachBrickInteractions(tile: HTMLButtonElement, index: number, brick: BrickSlot): void {
	let activePointerId: number | null = null;
	let startX = 0;
	let startY = 0;
	let dragging = false;
	let hoveredTile: HTMLElement | null = null;

	const clearHoverHighlights = () => {
		hoveredTile?.classList.remove("is-drop-over");
		hoveredTile = null;
		document.getElementById("sentence-tray")?.classList.remove("is-drop-target");
	};

	const resetDrag = () => {
		tile.classList.remove("is-dragging");
		tile.style.transform = "";
		clearHoverHighlights();
		activePointerId = null;
	};

	tile.addEventListener("pointerdown", (e) => {
		if (!e.isPrimary || e.button !== 0 || activePointerId !== null) return;
		activePointerId = e.pointerId;
		startX = e.clientX;
		startY = e.clientY;
		dragging = false;
		try {
			tile.setPointerCapture(e.pointerId);
		} catch {
			// Ignore capture errors on synthetic or non-active pointers
		}
	});

	tile.addEventListener("pointermove", (e) => {
		if (activePointerId !== e.pointerId) return;
		const dx = e.clientX - startX;
		const dy = e.clientY - startY;

		if (!dragging && Math.hypot(dx, dy) > 8) {
			dragging = true;
			tile.classList.add("is-dragging");
		}
		if (!dragging) return;

		tile.style.transform = `translate(${dx}px, ${dy}px) scale(1.06)`;
		tile.style.pointerEvents = "none";
		const targetEl = document.elementFromPoint(e.clientX, e.clientY);
		tile.style.pointerEvents = "";

		clearHoverHighlights();
		const trayEl = targetEl?.closest("#sentence-tray");
		if (trayEl) {
			trayEl.classList.add("is-drop-target");
			return;
		}
		const targetBrick = targetEl?.closest(".brick-tile") as HTMLElement | null;
		if (targetBrick && targetBrick !== tile) {
			hoveredTile = targetBrick;
			targetBrick.classList.add("is-drop-over");
		}
	});

	tile.addEventListener("pointerup", (e) => {
		if (activePointerId !== e.pointerId) return;
		const wasDragging = dragging;
		try {
			if (tile.hasPointerCapture(e.pointerId)) {
				tile.releasePointerCapture(e.pointerId);
			}
		} catch {
			// Ignore release errors when pointer was never captured
		}
		resetDrag();

		if (!wasDragging) {
			toggleBrickInTray(brick);
			return;
		}

		tile.style.pointerEvents = "none";
		const dropEl = document.elementFromPoint(e.clientX, e.clientY);
		tile.style.pointerEvents = "";

		if (dropEl?.closest("#sentence-tray")) {
			if (!state.trayIds.includes(brick.id)) {
				toggleBrickInTray(brick);
			}
			return;
		}

		const targetTile = dropEl?.closest(".brick-tile") as HTMLElement | null;
		if (targetTile && targetTile.dataset.index !== undefined) {
			const toIndex = Number(targetTile.dataset.index);
			if (Number.isInteger(toIndex) && toIndex !== index) {
				swapBrickPositions(index, toIndex);
			}
		}
	});

	tile.addEventListener("pointercancel", () => {
		resetDrag();
	});

	// Keyboard activation (Enter / Space fires click with detail === 0)
	tile.addEventListener("click", (e) => {
		if (e.detail === 0) {
			toggleBrickInTray(brick);
		}
	});

	tile.addEventListener("keydown", (e) => {
		if (e.key === "Escape") {
			state.trayIds = [];
			renderTray();
			renderWall(false);
			return;
		}
		if (e.altKey) {
			let delta = 0;
			if (e.key === "ArrowLeft") delta = -1;
			if (e.key === "ArrowRight") delta = 1;
			if (e.key === "ArrowUp") delta = -3;
			if (e.key === "ArrowDown") delta = 3;
			if (delta !== 0) {
				e.preventDefault();
				const target = index + delta;
				if (target >= 0 && target < state.bricks.length) {
					swapBrickPositions(index, target);
					const refocus = document.querySelector<HTMLButtonElement>(
						`.brick-tile[data-index="${target}"]`,
					);
					refocus?.focus();
				}
			}
		}
	});
}

function renderRewardTicket(): void {
	const ticket = document.getElementById("unlocked-ticket");
	const banner = document.getElementById("shop-discount-banner");
	if (!ticket || !banner) return;

	if (!state.discount) {
		ticket.hidden = true;
		banner.hidden = true;
		return;
	}

	ticket.hidden = false;
	const pctEl = document.getElementById("ticket-pct");
	const phraseEl = document.getElementById("ticket-phrase");
	const codeEl = document.getElementById("ticket-code");
	const metaEl = document.getElementById("ticket-meta");

	if (pctEl) pctEl.textContent = `${state.discount.discountPercent}% OFF`;
	if (phraseEl) {
		phraseEl.textContent = state.discount.matchedPhrase
			? `Unlocked with “${state.discount.matchedPhrase}”`
			: "Active game discount";
	}
	if (codeEl) codeEl.textContent = state.discount.code;
	if (metaEl) {
		const expText = state.discount.expiresAt
			? `Valid until ${formatExpiry(state.discount.expiresAt)}`
			: "Valid for 7 days";
		metaEl.textContent = `Single-use · ${expText}`;
	}

	banner.hidden = false;
	banner.textContent = `${state.discount.discountPercent}% off active (${state.discount.code}) — applied in cart`;
}

async function startNewGame(animateDrop = true): Promise<void> {
	const wall = document.getElementById("brick-wall");
	if (wall) {
		wall.innerHTML = '<div class="wall-loading">Dropping 15 bricks…</div>';
	}
	setGameStatus("");
	state.trayIds = [];
	state.matchedWallIndices.clear();
	state.matchedTrayIndices.clear();
	renderTray();

	try {
		const res = await fetch("/api/game/new", { method: "POST" });
		const data = (await res.json()) as GameNewResponse & { error?: string };
		if (!res.ok) {
			throw new Error(data.error ?? "Could not deal bricks.");
		}
		state.sessionId = data.sessionId;
		state.bricks = data.bricks;
		saveJson(STORAGE_SESSION_KEY, data.sessionId);
		renderWall(animateDrop);
		announce("Dropped 15 new bricks. Drag to swap or tap to build a sentence.");
	} catch (err) {
		if (wall) {
			wall.innerHTML = '<div class="wall-loading">Could not load the brick board. Try dropping again.</div>';
		}
		setGameStatus(err instanceof Error ? err.message : "Could not load bricks.", "error");
	}
}

async function checkGame(silentWhenUnmatched = false): Promise<void> {
	if (!state.sessionId || state.checking) return;
	const tray = getTrayWords();
	const rows = getRowsFromBricks();
	state.checking = true;

	try {
		const res = await fetch("/api/game/check", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				sessionId: state.sessionId,
				tray,
				rows,
			}),
		});
		const data = (await res.json()) as GameCheckResponse & { error?: string };
		if (!res.ok) {
			if (!silentWhenUnmatched) {
				setGameStatus(data.error ?? "Could not check phrase.", "error");
			}
			return;
		}

		if (!data.matched) {
			if (!silentWhenUnmatched) {
				setGameStatus(data.message, "neutral");
				announce(data.message);
			}
			return;
		}

		state.matchedWallIndices.clear();
		state.matchedTrayIndices.clear();
		if (data.source === "tray" && data.matchedIndices) {
			for (const idx of data.matchedIndices) state.matchedTrayIndices.add(idx);
		} else if (data.source === "row" && data.matchedIndices) {
			for (const idx of data.matchedIndices) state.matchedWallIndices.add(idx);
		}

		renderTray();
		renderWall(false);
		setGameStatus(data.message, "success");
		announce(data.message);

		if (data.code && data.discountPercent) {
			state.discount = {
				code: data.code,
				discountPercent: data.discountPercent,
				matchedPhrase: data.phrase,
				expiresAt: data.expiresAt,
			};
			saveJson(STORAGE_DISCOUNT_KEY, state.discount);
			renderRewardTicket();
			renderCart();
		}
	} catch {
		if (!silentWhenUnmatched) {
			setGameStatus("Network hiccup while checking your sentence. Try again.", "error");
		}
	} finally {
		state.checking = false;
	}
}

function setupGameControls(): void {
	document.getElementById("check-phrase-btn")?.addEventListener("click", () => {
		void checkGame(false);
	});
	document.getElementById("clear-tray-btn")?.addEventListener("click", () => {
		state.trayIds = [];
		state.matchedTrayIndices.clear();
		renderTray();
		renderWall(false);
		setGameStatus("");
	});
	document.getElementById("shuffle-board-btn")?.addEventListener("click", () => {
		void startNewGame(true);
	});
	document.getElementById("copy-code-btn")?.addEventListener("click", async () => {
		if (!state.discount) return;
		const btn = document.getElementById("copy-code-btn");
		try {
			await navigator.clipboard.writeText(state.discount.code);
			if (btn) btn.textContent = "Copied";
			window.setTimeout(() => {
				if (btn) btn.textContent = "Copy";
			}, 1600);
		} catch {
			if (btn) btn.textContent = "Select code";
		}
	});

	// Play gravity drop once when user reaches Section 2
	const playSection = document.getElementById("play");
	if (playSection && "IntersectionObserver" in window) {
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting) && !state.wallPlayed) {
					state.wallPlayed = true;
					observer.disconnect();
					if (state.bricks.length > 0) renderWall(true);
				}
			},
			{ threshold: 0.15 },
		);
		observer.observe(playSection);
	}
}

/* ---------- Shop & D1 Catalog ---------- */

function createProductVisual(product: ProductRow): HTMLElement {
	const wrap = document.createElement("div");
	wrap.className = "product-visual";
	if (product.finish === "merch") {
		wrap.classList.add("product-visual-merch");
	}

	if (product.image_url) {
		const img = document.createElement("img");
		img.src = product.image_url;
		img.alt = product.alt_image_url ? `${product.title} — front view` : product.title;
		img.width = product.finish === "merch" ? 510 : 900;
		img.height = product.finish === "merch" ? 720 : 600;
		img.loading = "lazy";
		img.decoding = "async";
		wrap.append(img);

		if (product.alt_image_url) {
			const altUrl = product.alt_image_url;
			const frontUrl = product.image_url;
			let showingTop = false;
			const toggle = document.createElement("button");
			toggle.type = "button";
			toggle.className = "angle-toggle";
			toggle.setAttribute("aria-pressed", "false");
			toggle.setAttribute("aria-label", `Show top view of ${product.title}`);
			toggle.textContent = "Top view";
			toggle.addEventListener("click", () => {
				showingTop = !showingTop;
				img.src = showingTop ? altUrl : frontUrl;
				img.alt = showingTop
					? `${product.title} — top view`
					: `${product.title} — front view`;
				toggle.setAttribute("aria-pressed", String(showingTop));
				toggle.setAttribute(
					"aria-label",
					showingTop
						? `Show front view of ${product.title}`
						: `Show top view of ${product.title}`,
				);
				toggle.textContent = showingTop ? "Front view" : "Top view";
			});
			wrap.append(toggle);
		}

		return wrap;
	}

	const swatch = document.createElement("div");
	swatch.className = "finish-swatch finish-swatch-merch";
	swatch.textContent = product.title;
	swatch.setAttribute("role", "img");
	swatch.setAttribute("aria-label", `${product.title} preview`);
	wrap.append(swatch);
	return wrap;
}

function setupShopFilters(): void {
	const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>(".filter-pill"));
	for (const btn of buttons) {
		btn.addEventListener("click", () => {
			const filter = (btn.dataset.filter ?? "all") as ShopFilter;
			state.shopFilter = filter;
			for (const b of buttons) {
				const active = b === btn;
				b.classList.toggle("is-active", active);
				b.setAttribute("aria-pressed", String(active));
			}
			renderProducts();
		});
	}
}

function createCommissionCard(): HTMLElement {
	const card = document.createElement("article");
	card.className = "commission-card";

	const visual = document.createElement("div");
	visual.className = "commission-card-visual";
	const stamp = document.createElement("div");
	stamp.className = "commission-stamp";
	stamp.setAttribute("aria-hidden", "true");
	stamp.textContent = "Custom";
	visual.append(stamp);

	const body = document.createElement("div");
	body.className = "commission-card-body";

	const title = document.createElement("h3");
	title.textContent = "Custom Paint Job";

	const sub = document.createElement("p");
	sub.className = "commission-card-sub";
	sub.textContent = "Dhaka or Hero brick · 3 kg";

	const desc = document.createElement("p");
	desc.className = "commission-card-desc";
	desc.textContent =
		"Commission a gradient finish, custom palette, or exhibition brief painted on a kiln-fired brick.";

	const footer = document.createElement("div");
	footer.className = "commission-card-footer";

	const note = document.createElement("span");
	note.className = "commission-card-note";
	note.textContent = "Made to order";

	const cta = document.createElement("a");
	cta.className = "btn btn-sm btn-commission";
	cta.href = "mailto:dhakabrick@gmail.com?subject=Custom%20Dhaka%20Brick%20Commission";
	cta.textContent = "Email studio";

	footer.append(note, cta);
	body.append(title, sub, desc, footer);
	card.append(visual, body);
	return card;
}

function renderProducts(): void {
	const grid = document.getElementById("product-grid");
	const band = document.querySelector<HTMLElement>(".commission-band");
	if (!grid) return;

	const visibleProducts =
		state.shopFilter === "all"
			? state.products
			: state.products.filter((p) => p.finish === state.shopFilter);

	grid.innerHTML = "";
	for (const product of visibleProducts) {
		const card = document.createElement("article");
		card.className = "product-card";

		card.append(createProductVisual(product));

		const body = document.createElement("div");
		body.className = "product-body";

		const title = document.createElement("h3");
		title.textContent = product.title;

		const subtitle = document.createElement("p");
		subtitle.className = "product-subtitle";
		subtitle.textContent = product.subtitle;

		const desc = document.createElement("p");
		desc.className = "product-desc";
		desc.textContent = product.description;

		const footer = document.createElement("div");
		footer.className = "product-footer";

		const price = document.createElement("span");
		price.className = "product-price";
		price.textContent =
			product.price_bdt !== null ? formatBdt(product.price_bdt) : "Price confirmed on order";

		const addBtn = document.createElement("button");
		addBtn.type = "button";
		addBtn.className = "btn btn-primary btn-sm";
		addBtn.textContent = "Add to cart";
		addBtn.addEventListener("click", () => {
			addToCart(product.id);
			addBtn.textContent = "Added";
			window.setTimeout(() => {
				addBtn.textContent = "Add to cart";
			}, 1100);
		});

		footer.append(price, addBtn);
		body.append(title, subtitle, desc, footer);
		card.append(body);
		grid.append(card);
	}

	// Keep the 5x3 desktop grid complete on "All", and show the band on filtered views
	if (state.shopFilter === "all" && visibleProducts.length > 0) {
		grid.append(createCommissionCard());
		if (band) band.hidden = true;
	} else if (band) {
		band.hidden = false;
	}
}

async function loadProducts(): Promise<void> {
	const grid = document.getElementById("product-grid");
	try {
		const res = await fetch("/api/products");
		const data = (await res.json()) as { products?: ProductRow[] };
		if (!res.ok || !Array.isArray(data.products)) throw new Error("Failed to load products.");
		state.products = data.products;
		// Prune any discontinued product IDs saved in a visitor's older localStorage cart
		const validIds = new Set(data.products.map((p) => p.id));
		const filteredCart = state.cart.filter((line) => validIds.has(line.productId));
		if (filteredCart.length !== state.cart.length) {
			state.cart = filteredCart;
			saveJson(STORAGE_CART_KEY, state.cart);
		}
		renderProducts();
		renderCart();
	} catch {
		if (grid) {
			grid.innerHTML =
				'<p class="checkout-note">Could not load the shop right now. Email dhakabrick@gmail.com to place an order directly.</p>';
		}
	}
}

/* ---------- Cart & Discount validation ---------- */

function addToCart(productId: string): void {
	const existing = state.cart.find((item) => item.productId === productId);
	if (existing) {
		existing.quantity = Math.min(50, existing.quantity + 1);
	} else {
		state.cart.push({ productId, quantity: 1, customPaintNote: "" });
	}
	saveJson(STORAGE_CART_KEY, state.cart);
	renderCart();
}

function updateCartBadge(): void {
	const badge = document.getElementById("cart-count");
	if (!badge) return;
	const count = state.cart.reduce((sum, i) => sum + i.quantity, 0);
	badge.textContent = String(count);
	badge.hidden = count === 0;
}

function showCartView(): void {
	const cartView = document.getElementById("cart-view");
	const receiptView = document.getElementById("receipt-view");
	const title = document.getElementById("cart-title");
	if (cartView) cartView.hidden = false;
	if (receiptView) receiptView.hidden = true;
	if (title) title.textContent = "Your cart";
}

function renderCart(): void {
	updateCartBadge();

	const itemsEl = document.getElementById("cart-items");
	const summaryEl = document.getElementById("cart-summary");
	const formEl = document.getElementById("order-form");
	const weightEl = document.getElementById("cart-weight");
	const totalEl = document.getElementById("cart-total-label");
	const discountInput = document.getElementById("discount-input") as HTMLInputElement | null;
	const discountFeedback = document.getElementById("discount-feedback");

	if (!itemsEl || !summaryEl || !formEl) return;
	itemsEl.innerHTML = "";

	if (state.cart.length === 0) {
		const empty = document.createElement("p");
		empty.className = "cart-empty";
		empty.textContent = "Your cart is empty. Add a brick or merchandise from the shop.";
		itemsEl.append(empty);
		summaryEl.hidden = true;
		formEl.hidden = true;
		return;
	}

	const productMap = new Map(state.products.map((p) => [p.id, p]));
	let totalWeight = 0;
	let allPriced = true;
	let subtotal = 0;

	for (const line of state.cart) {
		const product = productMap.get(line.productId);
		const titleText = product?.title ?? line.productId;
		const weightKg = product?.weight_kg ?? 3;
		totalWeight += weightKg * line.quantity;
		if (!product || product.price_bdt === null) {
			allPriced = false;
		} else {
			subtotal += product.price_bdt * line.quantity;
		}

		const row = document.createElement("div");
		row.className = "cart-item";

		const top = document.createElement("div");
		top.className = "cart-item-top";

		const info = document.createElement("div");
		const h = document.createElement("p");
		h.className = "cart-item-title";
		h.textContent = titleText;
		const meta = document.createElement("p");
		meta.className = "cart-item-meta";
		meta.textContent = `${(weightKg * line.quantity).toFixed(1)} kg · ${
			product?.price_bdt !== null && product?.price_bdt !== undefined
				? formatBdt(product.price_bdt * line.quantity)
				: "Confirm on delivery"
		}`;
		info.append(h, meta);

		const controls = document.createElement("div");
		controls.className = "qty-controls";

		const minus = document.createElement("button");
		minus.type = "button";
		minus.className = "qty-btn";
		minus.setAttribute("aria-label", `Decrease quantity of ${titleText}`);
		minus.textContent = "−";
		minus.addEventListener("click", () => {
			if (line.quantity <= 1) {
				state.cart = state.cart.filter((i) => i !== line);
			} else {
				line.quantity--;
			}
			saveJson(STORAGE_CART_KEY, state.cart);
			renderCart();
		});

		const val = document.createElement("span");
		val.className = "qty-val";
		val.textContent = String(line.quantity);

		const plus = document.createElement("button");
		plus.type = "button";
		plus.className = "qty-btn";
		plus.setAttribute("aria-label", `Increase quantity of ${titleText}`);
		plus.textContent = "+";
		plus.addEventListener("click", () => {
			line.quantity = Math.min(50, line.quantity + 1);
			saveJson(STORAGE_CART_KEY, state.cart);
			renderCart();
		});

		controls.append(minus, val, plus);
		top.append(info, controls);

		const noteInput = document.createElement("input");
		noteInput.type = "text";
		noteInput.id = `cart-note-${line.productId}`;
		noteInput.name = `cartNote-${line.productId}`;
		noteInput.className = "cart-item-note";
		const noteLabel =
			product?.finish === "merch"
				? `Merch item or size note for ${titleText} (optional)`
				: `Custom paint note for ${titleText} (optional)`;
		noteInput.setAttribute("aria-label", noteLabel);
		noteInput.placeholder =
			product?.finish === "merch"
				? "Merch item or size note (optional)"
				: "Custom paint note for this brick (optional)";
		noteInput.value = line.customPaintNote;
		noteInput.addEventListener("input", () => {
			line.customPaintNote = noteInput.value.slice(0, 240);
			saveJson(STORAGE_CART_KEY, state.cart);
		});

		row.append(top, noteInput);
		itemsEl.append(row);
	}

	summaryEl.hidden = false;
	formEl.hidden = false;
	if (weightEl) weightEl.textContent = `${(Math.round(totalWeight * 100) / 100).toFixed(1)} kg`;

	if (totalEl) {
		if (allPriced) {
			const pct = state.discount?.discountPercent ?? 0;
			const finalTotal = subtotal - Math.round((subtotal * pct) / 100);
			totalEl.textContent =
				pct > 0 ? `${formatBdt(finalTotal)} (${pct}% off applied)` : formatBdt(finalTotal);
		} else {
			totalEl.textContent = state.discount
				? `${state.discount.discountPercent}% off applied · Final quote on confirmation`
				: "Confirmed on delivery";
		}
	}

	if (discountInput && state.discount && !discountInput.value) {
		discountInput.value = state.discount.code;
	}
	if (discountFeedback) {
		discountFeedback.classList.remove("is-valid", "is-error");
		if (state.discount) {
			discountFeedback.classList.add("is-valid");
			discountFeedback.textContent = `${state.discount.discountPercent}% off active${
				state.discount.expiresAt ? ` until ${formatExpiry(state.discount.expiresAt)}` : ""
			} (single-use).`;
		} else {
			discountFeedback.textContent = "";
		}
	}
}

async function validateDiscountCode(codeRaw: string, silentIfMissing = false): Promise<boolean> {
	const code = codeRaw.trim().toUpperCase();
	const feedback = document.getElementById("discount-feedback");
	if (!code) {
		state.discount = null;
		saveJson(STORAGE_DISCOUNT_KEY, null);
		renderRewardTicket();
		renderCart();
		return false;
	}

	try {
		const res = await fetch(`/api/discounts/${encodeURIComponent(code)}`);
		const data = (await res.json()) as DiscountLookupResponse;
		if (!data.valid || !data.discountPercent) {
			state.discount = null;
			saveJson(STORAGE_DISCOUNT_KEY, null);
			renderRewardTicket();
			if (feedback && !silentIfMissing) {
				feedback.classList.remove("is-valid");
				feedback.classList.add("is-error");
				feedback.textContent = data.message;
			}
			renderCart();
			return false;
		}
		state.discount = {
			code: data.code,
			discountPercent: data.discountPercent,
			matchedPhrase: data.matchedPhrase,
			expiresAt: data.expiresAt,
		};
		saveJson(STORAGE_DISCOUNT_KEY, state.discount);
		renderRewardTicket();
		renderCart();
		return true;
	} catch {
		if (feedback && !silentIfMissing) {
			feedback.classList.add("is-error");
			feedback.textContent = "Could not verify code right now.";
		}
		return false;
	}
}

function renderReceipt(order: OrderReceipt, email: string): void {
	const cartView = document.getElementById("cart-view");
	const receiptView = document.getElementById("receipt-view");
	const title = document.getElementById("cart-title");
	const receiptEmail = document.getElementById("receipt-email");
	const details = document.getElementById("receipt-details");

	if (cartView) cartView.hidden = true;
	if (receiptView) receiptView.hidden = false;
	if (title) title.textContent = "Order confirmation";
	if (receiptEmail) receiptEmail.textContent = email;

	if (!details) return;
	details.innerHTML = "";
	const rows: Array<[string, string]> = [
		["Order reference", order.orderId],
		["Payment", "Payment on delivery"],
		["Parcel weight", `${order.totalWeightKg.toFixed(1)} kg`],
		[
			"Discount",
			order.discountCode
				? `${order.discountPercent}% off (${order.discountCode})`
				: "None",
		],
		[
			"Total",
			order.totalBdt !== null ? formatBdt(order.totalBdt) : "Confirmed with shipping quote",
		],
	];

	for (const [k, v] of rows) {
		const row = document.createElement("div");
		const dt = document.createElement("dt");
		dt.textContent = k;
		const dd = document.createElement("dd");
		dd.textContent = v;
		row.append(dt, dd);
		details.append(row);
	}
}

function setupCheckoutAndContact(): void {
	const applyBtn = document.getElementById("apply-discount-btn");
	const discountInput = document.getElementById("discount-input") as HTMLInputElement | null;
	applyBtn?.addEventListener("click", () => {
		if (!discountInput) return;
		void validateDiscountCode(discountInput.value);
	});

	const form = document.getElementById("order-form") as HTMLFormElement | null;
	const errorEl = document.getElementById("order-error");
	const submitBtn = document.getElementById("submit-order-btn") as HTMLButtonElement | null;

	form?.addEventListener("submit", async (e) => {
		e.preventDefault();
		if (!errorEl || !submitBtn) return;
		errorEl.hidden = true;
		errorEl.textContent = "";

		const fd = new FormData(form);
		const customerEmail = String(fd.get("customerEmail") ?? "").trim();

		const payload = {
			customerName: String(fd.get("customerName") ?? "").trim(),
			customerEmail,
			customerPhone: String(fd.get("customerPhone") ?? "").trim(),
			shippingCountry: String(fd.get("shippingCountry") ?? "").trim(),
			shippingCity: String(fd.get("shippingCity") ?? "").trim(),
			shippingAddress: String(fd.get("shippingAddress") ?? "").trim(),
			customNotes: String(fd.get("customNotes") ?? "").trim(),
			discountCode: state.discount?.code ?? (discountInput?.value.trim() || undefined),
			items: state.cart.map((line) => ({
				productId: line.productId,
				quantity: line.quantity,
				customPaintNote: line.customPaintNote || undefined,
			})),
		};

		submitBtn.disabled = true;
		submitBtn.textContent = "Placing order…";

		try {
			const res = await fetch("/api/orders", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(payload),
			});
			const data = (await res.json()) as { order?: OrderReceipt; error?: string; field?: string };
			if (!res.ok || !data.order) {
				errorEl.textContent = data.error ?? "Could not place your order. Please check your details.";
				errorEl.hidden = false;
				if (data.field === "discountCode") {
					state.discount = null;
					saveJson(STORAGE_DISCOUNT_KEY, null);
					renderRewardTicket();
				}
				return;
			}

			state.cart = [];
			state.discount = null;
			saveJson(STORAGE_CART_KEY, []);
			saveJson(STORAGE_DISCOUNT_KEY, null);
			if (discountInput) discountInput.value = "";
			renderRewardTicket();
			updateCartBadge();
			renderReceipt(data.order, customerEmail);
			form.reset();
		} catch {
			errorEl.textContent = "Network error placing order. Please try again.";
			errorEl.hidden = false;
		} finally {
			submitBtn.disabled = false;
			submitBtn.textContent = "Place order · Pay on delivery";
		}
	});

	document.getElementById("receipt-done-btn")?.addEventListener("click", () => {
		(document.getElementById("cart-dialog") as HTMLDialogElement | null)?.close();
		showCartView();
		renderCart();
	});

	document.getElementById("copy-email-btn")?.addEventListener("click", async () => {
		const btn = document.getElementById("copy-email-btn");
		try {
			await navigator.clipboard.writeText("dhakabrick@gmail.com");
			if (btn) btn.textContent = "Copied";
			window.setTimeout(() => {
				if (btn) btn.textContent = "Copy";
			}, 1600);
		} catch {
			if (btn) btn.textContent = "dhakabrick@gmail.com";
		}
	});
}

/* ---------- Boot ---------- */

async function init(): Promise<void> {
	setupNavigation();
	setupDialogFallbacks();
	setupGameControls();
	setupShopFilters();
	setupCheckoutAndContact();

	// Re-validate any saved discount code live against D1
	if (state.discount?.code) {
		renderRewardTicket();
		void validateDiscountCode(state.discount.code, true);
	}

	await Promise.all([loadProducts(), startNewGame(false)]);
}

void init();
