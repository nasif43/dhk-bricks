import { dealBoardWords, evaluateSubmission, toBrickItem } from "./game-rules.ts";
import {
	constantTimeSecretEquals,
	generateDiscountCode,
	generateOrderId,
	hashClientIp,
	isValidEmail,
	normalizeCode,
	readJsonWithLimit,
	sanitizeText,
} from "./security.ts";
import type {
	CreateOrderRequest,
	DiscountLookupResponse,
	GameCheckRequest,
	GameCheckResponse,
	GameNewResponse,
	OrderReceipt,
	ProductRow,
} from "./types.ts";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const MAX_NEW_GAMES_PER_HOUR = 40;
const MAX_JSON_BYTES = 32 * 1024;

const JSON_HEADERS: Record<string, string> = {
	"content-type": "application/json; charset=utf-8",
	"x-content-type-options": "nosniff",
	"cache-control": "no-store",
};

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { ...JSON_HEADERS, ...extraHeaders },
	});
}

function logEvent(event: string, fields: Record<string, unknown>): void {
	console.log(JSON.stringify({ event, ts: new Date().toISOString(), ...fields }));
}

function isSameOriginOrMissing(request: Request): boolean {
	const origin = request.headers.get("origin");
	if (!origin) return true;
	const requestUrl = new URL(request.url);
	return origin === requestUrl.origin;
}

async function handleGetProducts(env: Env): Promise<Response> {
	const { results } = await env.DB.prepare(
		`SELECT id, slug, category, finish, title, subtitle, description, weight_kg, price_bdt, image_url, alt_image_url, accent_hex, sort_order
		 FROM products
		 WHERE active = 1
		 ORDER BY sort_order ASC`,
	).all<ProductRow>();

	return json(
		{ products: results },
		200,
		{ "cache-control": "public, max-age=60, stale-while-revalidate=300" },
	);
}

async function handleNewGame(request: Request, env: Env): Promise<Response> {
	const now = Date.now();
	const dayBucket = new Date(now).toISOString().slice(0, 10);
	const clientIp = request.headers.get("cf-connecting-ip");
	const ipHash = await hashClientIp(clientIp, dayBucket);

	if (ipHash) {
		const row = await env.DB.prepare(
			`SELECT COUNT(*) as cnt
			 FROM game_sessions
			 WHERE client_ip_hash = ? AND board_created_at > ?`,
		)
			.bind(ipHash, now - ONE_HOUR_MS)
			.first<{ cnt: number }>();

		if ((row?.cnt ?? 0) >= MAX_NEW_GAMES_PER_HOUR) {
			return json(
				{ error: "Too many new brick boards created recently. Please play your current board or wait a moment." },
				429,
			);
		}
	}

	const sessionId = crypto.randomUUID();
	const words = dealBoardWords();
	const bricks = words.map((word, index) => toBrickItem(word, index));

	await env.DB.prepare(
		`INSERT INTO game_sessions (id, words_json, board_created_at, client_ip_hash)
		 VALUES (?, ?, ?, ?)`,
	)
		.bind(sessionId, JSON.stringify(words), now, ipHash)
		.run();

	logEvent("game_created", { sessionId, boardSize: words.length });

	const payload: GameNewResponse = {
		sessionId,
		bricks,
		expiresInDays: 7,
		tiers: [10, 15, 20],
	};

	return json(payload);
}

async function insertUniqueDiscountCode(
	env: Env,
	sessionId: string,
	phrase: string,
	tier: 10 | 15 | 20,
	now: number,
): Promise<{ code: string; expiresAt: number }> {
	const expiresAt = now + SEVEN_DAYS_MS;
	for (let attempt = 0; attempt < 5; attempt++) {
		const id = crypto.randomUUID();
		const code = generateDiscountCode();
		try {
			await env.DB.prepare(
				`INSERT INTO discount_codes (id, code, session_id, matched_phrase, discount_percent, status, created_at, expires_at)
				 VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
			)
				.bind(id, code, sessionId, phrase, tier, now, expiresAt)
				.run();
			return { code, expiresAt };
		} catch (err) {
			const msg = err instanceof Error ? err.message : "";
			if (!msg.includes("UNIQUE")) throw err;
		}
	}
	throw new Error("Could not generate a unique discount code.");
}

async function handleCheckGame(request: Request, env: Env): Promise<Response> {
	if (!isSameOriginOrMissing(request)) {
		return json({ error: "Cross-origin request rejected." }, 403);
	}

	const parsed = await readJsonWithLimit<GameCheckRequest>(request, MAX_JSON_BYTES);
	if (!parsed.ok) return json({ error: parsed.error }, parsed.status);

	const sessionId = sanitizeText(parsed.data.sessionId, 80);
	if (!sessionId) {
		return json({ error: "Missing game sessionId." }, 400);
	}

	const session = await env.DB.prepare(
		`SELECT id, words_json FROM game_sessions WHERE id = ?`,
	)
		.bind(sessionId)
		.first<{ id: string; words_json: string }>();

	if (!session) {
		return json({ error: "Game session not found. Please drop new bricks." }, 404);
	}

	const boardWords = JSON.parse(session.words_json) as string[];
	const tray = Array.isArray(parsed.data.tray)
		? parsed.data.tray.slice(0, 5).map((w) => sanitizeText(w, 24))
		: [];
	const rows = Array.isArray(parsed.data.rows)
		? parsed.data.rows
				.slice(0, 5)
				.map((r) => (Array.isArray(r) ? r.slice(0, 3).map((w) => sanitizeText(w, 24)) : []))
		: [];

	const match = evaluateSubmission(tray, rows, boardWords);
	if (!match) {
		const res: GameCheckResponse = {
			matched: false,
			message: "Not a coded brick sentence yet. Shift another word and try again.",
		};
		return json(res);
	}

	const now = Date.now();
	const existing = await env.DB.prepare(
		`SELECT id, code, discount_percent, status, expires_at, matched_phrase
		 FROM discount_codes
		 WHERE session_id = ? AND status IN ('active', 'redeemed')
		 ORDER BY discount_percent DESC, created_at DESC
		 LIMIT 1`,
	)
		.bind(sessionId)
		.first<{
			id: string;
			code: string;
			discount_percent: 10 | 15 | 20;
			status: "active" | "redeemed";
			expires_at: number;
			matched_phrase: string;
		}>();

	if (existing?.status === "redeemed") {
		const res: GameCheckResponse = {
			matched: true,
			phrase: match.phrase,
			source: match.source,
			rowIndex: match.rowIndex,
			matchedIndices: match.matchedIndices,
			discountPercent: match.tier,
			alreadyRedeemed: true,
			message: `"${match.phrase}" matches! Your discount for this board has already been redeemed.`,
		};
		return json(res);
	}

	if (existing?.status === "active" && existing.expires_at > now) {
		if (match.tier <= existing.discount_percent) {
			const res: GameCheckResponse = {
				matched: true,
				phrase: match.phrase,
				source: match.source,
				rowIndex: match.rowIndex,
				matchedIndices: match.matchedIndices,
				discountPercent: existing.discount_percent,
				code: existing.code,
				expiresAt: existing.expires_at,
				upgraded: false,
				message:
					existing.discount_percent === 20
						? `You already unlocked the top ${existing.discount_percent}% reward on this board.`
						: `"${match.phrase}" matches! Your ${existing.discount_percent}% code ${existing.code} is active in your cart.`,
			};
			return json(res);
		}

		// Player upgraded their unused reward to a higher tier (e.g., 10% -> 15% or 15% -> 20%)
		await env.DB.prepare(`UPDATE discount_codes SET status = 'superseded' WHERE id = ?`)
			.bind(existing.id)
			.run();
		const upgraded = await insertUniqueDiscountCode(env, sessionId, match.phrase, match.tier, now);

		logEvent("discount_upgraded", {
			sessionId,
			fromTier: existing.discount_percent,
			toTier: match.tier,
			phrase: match.phrase,
		});

		const res: GameCheckResponse = {
			matched: true,
			phrase: match.phrase,
			source: match.source,
			rowIndex: match.rowIndex,
			matchedIndices: match.matchedIndices,
			discountPercent: match.tier,
			code: upgraded.code,
			expiresAt: upgraded.expiresAt,
			upgraded: true,
			message: `Upgraded to ${match.tier}% off! "${match.phrase}" replaced your earlier unused code.`,
		};
		return json(res);
	}

	const created = await insertUniqueDiscountCode(env, sessionId, match.phrase, match.tier, now);

	logEvent("discount_unlocked", {
		sessionId,
		tier: match.tier,
		phrase: match.phrase,
	});

	const res: GameCheckResponse = {
		matched: true,
		phrase: match.phrase,
		source: match.source,
		rowIndex: match.rowIndex,
		matchedIndices: match.matchedIndices,
		discountPercent: match.tier,
		code: created.code,
		expiresAt: created.expiresAt,
		upgraded: false,
		message: `"${match.phrase}" unlocked ${match.tier}% off. Applied to your cart for 7 days.`,
	};
	return json(res);
}

async function handleLookupDiscount(rawCode: string, env: Env): Promise<Response> {
	let decoded: string;
	try {
		decoded = decodeURIComponent(rawCode);
	} catch {
		return json({ valid: false, code: "", status: "not_found", message: "Invalid discount code format." }, 400);
	}
	const code = normalizeCode(decoded);
	if (!code) {
		return json({ valid: false, code: "", status: "not_found", message: "Enter a discount code." }, 400);
	}

	const row = await env.DB.prepare(
		`SELECT code, discount_percent, matched_phrase, status, expires_at
		 FROM discount_codes
		 WHERE code = ?`,
	)
		.bind(code)
		.first<{
			code: string;
			discount_percent: 10 | 15 | 20;
			matched_phrase: string;
			status: "active" | "redeemed" | "expired" | "superseded";
			expires_at: number;
		}>();

	if (!row) {
		const res: DiscountLookupResponse = {
			valid: false,
			code,
			status: "not_found",
			message: "Code not found.",
		};
		// Return 200 on read lookups so stale saved codes / typos don't log 404 console errors
		return json(res, 200);
	}

	const now = Date.now();
	if (row.status === "active" && row.expires_at <= now) {
		await env.DB.prepare(`UPDATE discount_codes SET status = 'expired' WHERE code = ? AND status = 'active'`)
			.bind(code)
			.run();
		const res: DiscountLookupResponse = {
			valid: false,
			code: row.code,
			status: "expired",
			message: "This discount code has expired (codes stay valid for 7 days).",
		};
		return json(res);
	}

	if (row.status !== "active") {
		const messages: Record<string, string> = {
			redeemed: "This single-use code has already been redeemed.",
			expired: "This discount code has expired.",
			superseded: "This code was replaced when you unlocked a higher-tier reward.",
		};
		const res: DiscountLookupResponse = {
			valid: false,
			code: row.code,
			status: row.status,
			message: messages[row.status] ?? "This code is no longer active.",
		};
		return json(res);
	}

	const res: DiscountLookupResponse = {
		valid: true,
		code: row.code,
		status: "active",
		discountPercent: row.discount_percent,
		matchedPhrase: row.matched_phrase,
		expiresAt: row.expires_at,
		message: `${row.discount_percent}% off active (single-use).`,
	};
	return json(res);
}

async function handleCreateOrder(request: Request, env: Env): Promise<Response> {
	if (!isSameOriginOrMissing(request)) {
		return json({ error: "Cross-origin request rejected." }, 403);
	}

	const parsed = await readJsonWithLimit<CreateOrderRequest>(request, MAX_JSON_BYTES);
	if (!parsed.ok) return json({ error: parsed.error }, parsed.status);

	const body = parsed.data;
	const customerName = sanitizeText(body.customerName, 120);
	const customerEmail = sanitizeText(body.customerEmail, 254).toLowerCase();
	const customerPhone = sanitizeText(body.customerPhone, 40);
	const shippingCountry = sanitizeText(body.shippingCountry, 80);
	const shippingCity = sanitizeText(body.shippingCity, 80);
	const shippingAddress = sanitizeText(body.shippingAddress, 400);
	const customNotes = sanitizeText(body.customNotes, 800) || null;
	const discountCode = normalizeCode(body.discountCode) || null;

	if (!customerName || customerName.length < 2) {
		return json({ error: "Please enter your full name.", field: "customerName" }, 400);
	}
	if (!isValidEmail(customerEmail)) {
		return json({ error: "Please enter a valid email address.", field: "customerEmail" }, 400);
	}
	if (!customerPhone || customerPhone.length < 6) {
		return json({ error: "Please enter a phone or WhatsApp number.", field: "customerPhone" }, 400);
	}
	if (!shippingCountry || !shippingCity || !shippingAddress) {
		return json({ error: "Please complete your country, city, and delivery address.", field: "shippingAddress" }, 400);
	}
	if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 20) {
		return json({ error: "Your cart is empty.", field: "items" }, 400);
	}

	const requestedItems = body.items.map((item) => ({
		productId: sanitizeText(item.productId, 64),
		quantity: Number.isInteger(item.quantity) ? item.quantity : 0,
		customPaintNote: sanitizeText(item.customPaintNote, 240) || null,
	}));

	if (requestedItems.some((i) => !i.productId || i.quantity < 1 || i.quantity > 50)) {
		return json({ error: "Invalid item quantity in cart.", field: "items" }, 400);
	}

	// Merge duplicate product IDs only if notes match; otherwise keep separate lines
	const uniqueIds = [...new Set(requestedItems.map((i) => i.productId))];
	const placeholders = uniqueIds.map(() => "?").join(", ");
	const { results: dbProducts } = await env.DB.prepare(
		`SELECT id, slug, category, finish, title, subtitle, description, weight_kg, price_bdt, image_url, alt_image_url, accent_hex, sort_order
		 FROM products
		 WHERE active = 1 AND id IN (${placeholders})`,
	)
		.bind(...uniqueIds)
		.all<ProductRow>();

	const productMap = new Map(dbProducts.map((p) => [p.id, p]));
	let totalWeightKg = 0;
	let allPriced = true;
	let subtotalBdt = 0;

	const lineItems = [];
	for (const reqItem of requestedItems) {
		const product = productMap.get(reqItem.productId);
		if (!product) {
			return json({ error: `Product not available: ${reqItem.productId}`, field: "items" }, 400);
		}
		totalWeightKg += product.weight_kg * reqItem.quantity;
		if (product.price_bdt === null) {
			allPriced = false;
		} else {
			subtotalBdt += product.price_bdt * reqItem.quantity;
		}
		lineItems.push({
			productId: product.id,
			title: product.title,
			finish: product.finish,
			quantity: reqItem.quantity,
			weightKg: product.weight_kg,
			unitPriceBdt: product.price_bdt,
			customPaintNote: reqItem.customPaintNote,
		});
	}

	totalWeightKg = Math.round(totalWeightKg * 100) / 100;
	const now = Date.now();
	const orderId = generateOrderId(now);
	const pricingStatus: "priced" | "confirm_on_delivery" = allPriced ? "priced" : "confirm_on_delivery";
	const itemsJson = JSON.stringify(lineItems);

	let appliedDiscountPercent = 0;
	let appliedDiscountCode: string | null = null;
	let discountBdt: number | null = null;
	let totalBdt: number | null = null;

	if (discountCode) {
		const codeRow = await env.DB.prepare(
			`SELECT code, discount_percent, status, expires_at
			 FROM discount_codes
			 WHERE code = ?`,
		)
			.bind(discountCode)
			.first<{
				code: string;
				discount_percent: 10 | 15 | 20;
				status: "active" | "redeemed" | "expired" | "superseded";
				expires_at: number;
			}>();

		if (!codeRow) {
			return json({ error: "That discount code was not found.", field: "discountCode" }, 409);
		}
		if (codeRow.status !== "active") {
			const msg =
				codeRow.status === "redeemed"
					? "That single-use discount code has already been redeemed."
					: "That discount code is no longer active.";
			return json({ error: msg, field: "discountCode" }, 409);
		}
		if (codeRow.expires_at <= now) {
			await env.DB.prepare(`UPDATE discount_codes SET status = 'expired' WHERE code = ? AND status = 'active'`)
				.bind(discountCode)
				.run();
			return json({ error: "That discount code has expired.", field: "discountCode" }, 409);
		}

		appliedDiscountPercent = codeRow.discount_percent;
		appliedDiscountCode = codeRow.code;
		if (allPriced) {
			discountBdt = Math.round((subtotalBdt * appliedDiscountPercent) / 100);
			totalBdt = subtotalBdt - discountBdt;
		}

		// Atomic batch: insert order ONLY if discount code is still active & unexpired,
		// then mark code redeemed ONLY if the order row was inserted.
		const statements = [
			env.DB.prepare(
				`INSERT INTO orders (
					id, customer_name, customer_email, customer_phone,
					shipping_country, shipping_city, shipping_address, custom_notes,
					payment_method, pricing_status, currency, items_json, total_weight_kg,
					subtotal_bdt, discount_code, discount_percent, discount_bdt, total_bdt,
					status, created_at
				)
				SELECT
					?, ?, ?, ?,
					?, ?, ?, ?,
					'payment_on_delivery', ?, 'BDT', ?, ?,
					?, ?, ?, ?, ?,
					'pending_confirmation', ?
				WHERE EXISTS (
					SELECT 1 FROM discount_codes
					WHERE code = ? AND status = 'active' AND expires_at > ?
				)`,
			).bind(
				orderId,
				customerName,
				customerEmail,
				customerPhone,
				shippingCountry,
				shippingCity,
				shippingAddress,
				customNotes,
				pricingStatus,
				itemsJson,
				totalWeightKg,
				allPriced ? subtotalBdt : null,
				appliedDiscountCode,
				appliedDiscountPercent,
				discountBdt,
				totalBdt,
				now,
				appliedDiscountCode,
				now,
			),
			env.DB.prepare(
				`UPDATE discount_codes
				 SET status = 'redeemed', redeemed_at = ?, redeemed_order_id = ?
				 WHERE code = ? AND status = 'active' AND expires_at > ?
				   AND EXISTS (SELECT 1 FROM orders WHERE id = ?)`,
			).bind(now, orderId, appliedDiscountCode, now, orderId),
			...lineItems.map((item) =>
				env.DB.prepare(
					`INSERT INTO order_items (order_id, product_id, product_title, finish, quantity, unit_price_bdt, custom_paint_note)
					 SELECT ?, ?, ?, ?, ?, ?, ?
					 WHERE EXISTS (SELECT 1 FROM orders WHERE id = ?)`,
				).bind(
					orderId,
					item.productId,
					item.title,
					item.finish,
					item.quantity,
					item.unitPriceBdt,
					item.customPaintNote,
					orderId,
				),
			),
		];

		const batchResults = await env.DB.batch(statements);
		if ((batchResults[0]?.meta.changes ?? 0) !== 1 || (batchResults[1]?.meta.changes ?? 0) !== 1) {
			return json(
				{ error: "That single-use discount code was just redeemed or expired. Please try again.", field: "discountCode" },
				409,
			);
		}
	} else {
		if (allPriced) {
			discountBdt = 0;
			totalBdt = subtotalBdt;
		}
		const statements = [
			env.DB.prepare(
				`INSERT INTO orders (
					id, customer_name, customer_email, customer_phone,
					shipping_country, shipping_city, shipping_address, custom_notes,
					payment_method, pricing_status, currency, items_json, total_weight_kg,
					subtotal_bdt, discount_code, discount_percent, discount_bdt, total_bdt,
					status, created_at
				) VALUES (
					?, ?, ?, ?,
					?, ?, ?, ?,
					'payment_on_delivery', ?, 'BDT', ?, ?,
					?, NULL, 0, ?, ?,
					'pending_confirmation', ?
				)`,
			).bind(
				orderId,
				customerName,
				customerEmail,
				customerPhone,
				shippingCountry,
				shippingCity,
				shippingAddress,
				customNotes,
				pricingStatus,
				itemsJson,
				totalWeightKg,
				allPriced ? subtotalBdt : null,
				discountBdt,
				totalBdt,
				now,
			),
			...lineItems.map((item) =>
				env.DB.prepare(
					`INSERT INTO order_items (order_id, product_id, product_title, finish, quantity, unit_price_bdt, custom_paint_note)
					 VALUES (?, ?, ?, ?, ?, ?, ?)`,
				).bind(
					orderId,
					item.productId,
					item.title,
					item.finish,
					item.quantity,
					item.unitPriceBdt,
					item.customPaintNote,
				),
			),
		];
		await env.DB.batch(statements);
	}

	logEvent("order_created", {
		orderId,
		itemCount: lineItems.reduce((sum, i) => sum + i.quantity, 0),
		totalWeightKg,
		discountPercent: appliedDiscountPercent,
		hasDiscountCode: Boolean(appliedDiscountCode),
		shippingCountry,
	});

	const receipt: OrderReceipt = {
		orderId,
		status: "pending_confirmation",
		paymentMethod: "payment_on_delivery",
		pricingStatus,
		currency: "BDT",
		totalWeightKg,
		subtotalBdt: allPriced ? subtotalBdt : null,
		discountCode: appliedDiscountCode,
		discountPercent: appliedDiscountPercent,
		discountBdt,
		totalBdt,
		items: lineItems,
		createdAt: now,
	};

	return json({ order: receipt }, 201);
}

async function handleAdminListOrders(request: Request, env: Env): Promise<Response> {
	const configuredToken = (env as unknown as { ADMIN_TOKEN?: string }).ADMIN_TOKEN;
	if (!configuredToken) {
		return json({ error: "Admin endpoint is not configured (set ADMIN_TOKEN secret)." }, 503);
	}
	const authHeader = request.headers.get("authorization") ?? "";
	const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
	if (!token || !(await constantTimeSecretEquals(token, configuredToken))) {
		return json({ error: "Unauthorized." }, 401);
	}

	const { results } = await env.DB.prepare(
		`SELECT id, customer_name, customer_email, customer_phone, shipping_country, shipping_city,
		        shipping_address, custom_notes, payment_method, pricing_status, items_json,
		        total_weight_kg, subtotal_bdt, discount_code, discount_percent, discount_bdt,
		        total_bdt, status, created_at
		 FROM orders
		 ORDER BY created_at DESC
		 LIMIT 100`,
	).all();

	return json({ orders: results });
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const path = url.pathname;

		try {
			if (path === "/api/health" && (request.method === "GET" || request.method === "HEAD")) {
				return json({ ok: true, service: "dhk-bricks", db: Boolean(env.DB) });
			}
			if (path === "/api/products" && (request.method === "GET" || request.method === "HEAD")) {
				return await handleGetProducts(env);
			}
			if (path === "/api/game/new" && (request.method === "GET" || request.method === "POST")) {
				return await handleNewGame(request, env);
			}
			if (path === "/api/game/check" && request.method === "POST") {
				return await handleCheckGame(request, env);
			}
			if (path.startsWith("/api/discounts/") && request.method === "GET") {
				const code = path.slice("/api/discounts/".length);
				return await handleLookupDiscount(code, env);
			}
			if (path === "/api/orders" && request.method === "POST") {
				return await handleCreateOrder(request, env);
			}
			if (path === "/api/admin/orders" && request.method === "GET") {
				return await handleAdminListOrders(request, env);
			}
			if (path.startsWith("/api/")) {
				return json({ error: "Not found." }, 404);
			}
			return new Response("Not found", { status: 404 });
		} catch (err) {
			logEvent("api_error", {
				path,
				method: request.method,
				message: err instanceof Error ? err.message : "unknown_error",
			});
			return json({ error: "Something went wrong. Please try again." }, 500);
		}
	},
} satisfies ExportedHandler<Env>;
