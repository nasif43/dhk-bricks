import { env, SELF } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import schemaSql from "../migrations/0001_init.sql?raw";
import shopCatalogSql from "../migrations/0002_shop_catalog.sql?raw";
import { BRICK_CATALOG, evaluateSubmission, findBestMatchInSequence } from "../src/worker/game-rules.ts";

function splitSqlStatements(sql: string): string[] {
	const cleaned = sql
		.split("\n")
		.filter((line) => !line.trimStart().startsWith("--"))
		.join("\n");
	const statements: string[] = [];
	let current = "";
	let inSingleQuote = false;
	for (let i = 0; i < cleaned.length; i++) {
		const ch = cleaned[i];
		if (ch === "'") {
			current += ch;
			if (cleaned[i + 1] === "'") {
				current += "'";
				i++;
			} else {
				inSingleQuote = !inSingleQuote;
			}
		} else if (ch === ";" && !inSingleQuote) {
			const trimmed = current.trim();
			if (trimmed.length > 0) statements.push(trimmed);
			current = "";
		} else {
			current += ch;
		}
	}
	const tail = current.trim();
	if (tail.length > 0) statements.push(tail);
	return statements;
}

beforeAll(async () => {
	for (const stmt of splitSqlStatements(schemaSql)) {
		await env.DB.prepare(stmt).run();
	}
	for (const stmt of splitSqlStatements(shopCatalogSql)) {
		await env.DB.prepare(stmt).run();
	}
});

describe("Dhaka Brick Worker API", () => {
	it("returns health and seeded catalog", async () => {
		const healthRes = await SELF.fetch("https://dhakabrick.com/api/health");
		expect(healthRes.status).toBe(200);
		const health = (await healthRes.json()) as { ok: boolean; db: boolean };
		expect(health.ok).toBe(true);
		expect(health.db).toBe(true);

		const productsRes = await SELF.fetch("https://dhakabrick.com/api/products");
		expect(productsRes.status).toBe(200);
		const body = (await productsRes.json()) as {
			products: Array<{ id: string; weight_kg: number; alt_image_url: string | null }>;
		};
		expect(body.products.length).toBe(14);
		expect(body.products.find((p) => p.id === "metallic-gold-resin")?.weight_kg).toBe(3);
		expect(body.products.find((p) => p.id === "hero-frida-kahlo")?.alt_image_url).toBe(
			"/assets/shop/hero-frida-top.webp",
		);
		expect(body.products.find((p) => p.id === "stickers-vol-1")?.weight_kg).toBe(0.1);
	});

	it("deals 15 real photographed brick stickers and rejects fabricated words", async () => {
		const newRes = await SELF.fetch("https://dhakabrick.com/api/game/new", { method: "POST" });
		expect(newRes.status).toBe(200);
		const game = (await newRes.json()) as {
			sessionId: string;
			bricks: Array<{ word: string; imageUrl: string; label: string }>;
		};
		expect(game.bricks.length).toBe(15);
		expect(game.bricks.every((b) => b.imageUrl.startsWith("/assets/bricks/") && b.imageUrl.endsWith(".webp"))).toBe(true);
		expect(BRICK_CATALOG.length).toBeGreaterThanOrEqual(40);

		const cheatRes = await SELF.fetch("https://dhakabrick.com/api/game/check", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				sessionId: game.sessionId,
				tray: ["XYZZY", "NONEXISTENT"],
			}),
		});
		expect(cheatRes.status).toBe(200);
		const cheatBody = (await cheatRes.json()) as { matched: boolean };
		expect(cheatBody.matched).toBe(false);
	});

	it("unlocks a single-use 7-day code and prevents double redemption", async () => {
		const sessionId = crypto.randomUUID();
		const boardWords = [
			"DHAKA", "HERO", "ARC",
			"PURE", "GOLD", "CITY",
			"SUN", "MOON", "STAR",
			"DAWN", "ROSE", "SKY",
			"LUCID", "SILVER", "STONE",
		];
		await env.DB.prepare(
			"INSERT INTO game_sessions (id, words_json, board_created_at, client_ip_hash) VALUES (?, ?, ?, NULL)",
		)
			.bind(sessionId, JSON.stringify(boardWords), Date.now())
			.run();

		// First unlock a 10% pair
		const res10 = await SELF.fetch("https://dhakabrick.com/api/game/check", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ sessionId, tray: ["DHAKA", "HERO"] }),
		});
		const data10 = (await res10.json()) as {
			matched: boolean;
			discountPercent: number;
			code: string;
			expiresAt: number;
		};
		expect(data10.matched).toBe(true);
		expect(data10.discountPercent).toBe(10);
		expect(data10.code).toMatch(/^BRK-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

		// Upgrade to 20% 4-word phrase on same session
		const res20 = await SELF.fetch("https://dhakabrick.com/api/game/check", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ sessionId, tray: ["PURE", "GOLD", "DHAKA", "HERO"] }),
		});
		const data20 = (await res20.json()) as {
			matched: boolean;
			upgraded: boolean;
			discountPercent: number;
			code: string;
		};
		expect(data20.matched).toBe(true);
		expect(data20.upgraded).toBe(true);
		expect(data20.discountPercent).toBe(20);
		expect(data20.code).not.toBe(data10.code);

		// Old superseded code is rejected
		const oldLookup = await SELF.fetch(`https://dhakabrick.com/api/discounts/${data10.code}`);
		const oldStatus = (await oldLookup.json()) as { valid: boolean; status: string };
		expect(oldStatus.valid).toBe(false);
		expect(oldStatus.status).toBe("superseded");

		// Place first COD order using the 20% code
		const orderPayload = {
			customerName: "Test Buyer",
			customerEmail: "buyer@example.com",
			customerPhone: "+8801000000000",
			shippingCountry: "Bangladesh",
			shippingCity: "Dhaka",
			shippingAddress: "Dhanmondi",
			discountCode: data20.code,
			items: [{ productId: "metallic-gold-resin", quantity: 2 }],
		};

		const orderRes1 = await SELF.fetch("https://dhakabrick.com/api/orders", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(orderPayload),
		});
		expect(orderRes1.status).toBe(201);
		const orderBody = (await orderRes1.json()) as {
			order: { totalWeightKg: number; discountPercent: number; pricingStatus: string };
		};
		expect(orderBody.order.totalWeightKg).toBe(6);
		expect(orderBody.order.discountPercent).toBe(20);
		expect(orderBody.order.pricingStatus).toBe("confirm_on_delivery");

		// Second order trying to reuse same single-use code MUST fail with 409
		const orderRes2 = await SELF.fetch("https://dhakabrick.com/api/orders", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(orderPayload),
		});
		expect(orderRes2.status).toBe(409);
	});

	it("fails closed on admin orders when ADMIN_TOKEN is unset", async () => {
		const res = await SELF.fetch("https://dhakabrick.com/api/admin/orders");
		expect(res.status).toBe(503);
	});

	it("evaluates row matches and tray matches accurately", () => {
		expect(findBestMatchInSequence(["DHAKA", "HERO", "ARC"])?.tier).toBe(15);
		const result = evaluateSubmission(
			[],
			[
				["CITY", "DAWN", "ROSE"],
				["SUN", "MOON", "STAR"],
			],
			["CITY", "DAWN", "ROSE", "SUN", "MOON", "STAR"],
		);
		expect(result?.tier).toBe(15);
		expect(result?.source).toBe("row");
		expect(result?.rowIndex).toBe(1);
	});

	it("handles malformed codes, missing codes, and priced discount math cleanly", async () => {
		const badUri = await SELF.fetch("https://dhakabrick.com/api/discounts/%E0%A4%A");
		expect(badUri.status).toBe(400);

		const unknown = await SELF.fetch("https://dhakabrick.com/api/discounts/BRK-ZZZZ-ZZZZ");
		expect(unknown.status).toBe(200);
		const unknownBody = (await unknown.json()) as { valid: boolean; status: string };
		expect(unknownBody.valid).toBe(false);
		expect(unknownBody.status).toBe("not_found");

		const badOrder = await SELF.fetch("https://dhakabrick.com/api/orders", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ customerName: "A", customerEmail: "invalid", items: [] }),
		});
		expect(badOrder.status).toBe(400);

		// Verify exact server-side subtotal/discount math when price_bdt is populated
		await env.DB.prepare("UPDATE products SET price_bdt = 2000 WHERE id = 'metallic-gold-resin'").run();
		const sessionId = crypto.randomUUID();
		await env.DB.prepare(
			"INSERT INTO game_sessions (id, words_json, board_created_at, client_ip_hash) VALUES (?, ?, ?, NULL)",
		)
			.bind(sessionId, JSON.stringify(["SUN", "MOON", "STAR"]), Date.now())
			.run();
		const checkRes = await SELF.fetch("https://dhakabrick.com/api/game/check", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ sessionId, tray: ["SUN", "MOON", "STAR"] }),
		});
		const codeData = (await checkRes.json()) as { code: string; discountPercent: number };
		expect(codeData.discountPercent).toBe(15);

		const orderRes = await SELF.fetch("https://dhakabrick.com/api/orders", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				customerName: "Priced Buyer",
				customerEmail: "priced@example.com",
				customerPhone: "+8801000000001",
				shippingCountry: "Bangladesh",
				shippingCity: "Dhaka",
				shippingAddress: "Gulshan",
				discountCode: codeData.code,
				items: [{ productId: "metallic-gold-resin", quantity: 2 }],
			}),
		});
		expect(orderRes.status).toBe(201);
		const orderData = (await orderRes.json()) as {
			order: {
				pricingStatus: string;
				subtotalBdt: number;
				discountBdt: number;
				totalBdt: number;
				totalWeightKg: number;
			};
		};
		expect(orderData.order.pricingStatus).toBe("priced");
		expect(orderData.order.subtotalBdt).toBe(4000);
		expect(orderData.order.discountBdt).toBe(600);
		expect(orderData.order.totalBdt).toBe(3400);
		expect(orderData.order.totalWeightKg).toBe(6);

		// Restore NULL price in local test DB
		await env.DB.prepare("UPDATE products SET price_bdt = NULL WHERE id = 'metallic-gold-resin'").run();
	});
});
