const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomChars(length: number): string {
	const bytes = new Uint8Array(length);
	crypto.getRandomValues(bytes);
	let out = "";
	for (let i = 0; i < length; i++) {
		out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
	}
	return out;
}

export function generateDiscountCode(): string {
	return `BRK-${randomChars(4)}-${randomChars(4)}`;
}

export function generateOrderId(nowMs: number): string {
	const d = new Date(nowMs);
	const y = String(d.getUTCFullYear());
	const m = String(d.getUTCMonth() + 1).padStart(2, "0");
	const day = String(d.getUTCDate()).padStart(2, "0");
	return `DB-${y}${m}${day}-${randomChars(4)}`;
}

export async function hashClientIp(ip: string | null, dayBucket: string): Promise<string | null> {
	if (!ip) return null;
	const data = new TextEncoder().encode(`dhakabrick:${dayBucket}:${ip}`);
	const digest = await crypto.subtle.digest("SHA-256", data);
	const bytes = new Uint8Array(digest);
	let hex = "";
	for (let i = 0; i < 16; i++) {
		hex += bytes[i].toString(16).padStart(2, "0");
	}
	return hex;
}

export async function constantTimeSecretEquals(provided: string, expected: string): Promise<boolean> {
	const encoder = new TextEncoder();
	const [a, b] = await Promise.all([
		crypto.subtle.digest("SHA-256", encoder.encode(provided)),
		crypto.subtle.digest("SHA-256", encoder.encode(expected)),
	]);
	const bytesA = new Uint8Array(a);
	const bytesB = new Uint8Array(b);
	if (bytesA.length !== bytesB.length) return false;
	let diff = 0;
	for (let i = 0; i < bytesA.length; i++) {
		diff |= bytesA[i] ^ bytesB[i];
	}
	return diff === 0;
}

export function sanitizeText(value: unknown, maxLen: number): string {
	if (typeof value !== "string") return "";
	return value.replaceAll(/\s+/g, " ").trim().slice(0, maxLen);
}

export function isValidEmail(email: string): boolean {
	return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

export function normalizeCode(code: unknown): string {
	if (typeof code !== "string") return "";
	return code.trim().toUpperCase().slice(0, 32);
}

export async function readJsonWithLimit<T>(
	request: Request,
	maxBytes: number,
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
	const contentLength = request.headers.get("content-length");
	if (contentLength) {
		const len = Number(contentLength);
		if (Number.isFinite(len) && len > maxBytes) {
			return { ok: false, status: 413, error: "Request body too large." };
		}
	}

	const reader = request.body?.getReader();
	if (!reader) {
		return { ok: false, status: 400, error: "Missing request body." };
	}

	const chunks: Uint8Array[] = [];
	let total = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			if (!value) continue;
			total += value.byteLength;
			if (total > maxBytes) {
				await reader.cancel();
				return { ok: false, status: 413, error: "Request body too large." };
			}
			chunks.push(value);
		}
	} catch {
		return { ok: false, status: 400, error: "Could not read request body." };
	}

	const merged = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		merged.set(chunk, offset);
		offset += chunk.byteLength;
	}

	try {
		const text = new TextDecoder().decode(merged);
		const data = JSON.parse(text) as T;
		return { ok: true, data };
	} catch {
		return { ok: false, status: 400, error: "Invalid JSON payload." };
	}
}
