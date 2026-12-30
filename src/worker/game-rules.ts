// Server-only real brick sticker catalog, precoded sentence combinations,
// and 5x3 board dealer. Never imported by frontend code so discount rules stay server-side.

import type { BrickItem } from "./types.ts";

export type DiscountTier = 10 | 15 | 20;

export interface BrickCatalogEntry {
	slug: string;
	word: string;
	label: string;
	outlined: boolean;
	needsLabel?: boolean;
}

// 42 curated real photographed Dhaka brick stickers (duplicates & sensitive stamps excluded)
export const BRICK_CATALOG: readonly BrickCatalogEntry[] = [
	// Outlined sticker hero bricks
	{ slug: "dhaka", word: "DHAKA", label: "DHAKA", outlined: true },
	{ slug: "city", word: "CITY", label: "CITY", outlined: true },
	{ slug: "dawn", word: "DAWN", label: "DAWN", outlined: true },
	{ slug: "gold", word: "GOLD", label: "GOLD", outlined: true },
	{ slug: "lucid", word: "LUCID", label: "LUCID", outlined: true },
	{ slug: "moon", word: "MOON", label: "MOON", outlined: true },
	{ slug: "rose", word: "ROSE", label: "ROSE", outlined: true },
	{ slug: "sky", word: "SKY", label: "SKY", outlined: true },
	{ slug: "star", word: "STAR", label: "STAR", outlined: true },
	{ slug: "sun", word: "SUN", label: "SUN", outlined: true },

	// Raw fired clay English brick stamps
	{ slug: "hero", word: "HERO", label: "HERO", outlined: false },
	{ slug: "arc", word: "ARC", label: "ARC", outlined: false },
	{ slug: "aim", word: "AIM", label: "AIM", outlined: false },
	{ slug: "brb", word: "BRB", label: "BRB", outlined: false },
	{ slug: "eden", word: "EDEN", label: "EDEN", outlined: false },
	{ slug: "friend", word: "FRIEND", label: "FRIEND", outlined: false },
	{ slug: "hot", word: "HOT", label: "HOT", outlined: false },
	{ slug: "king", word: "KING", label: "KING", outlined: false },
	{ slug: "mark", word: "MARK", label: "MARK", outlined: false },
	{ slug: "max", word: "MAX", label: "MAX", outlined: false },
	{ slug: "maya", word: "MAYA", label: "MAYA", outlined: false },
	{ slug: "mega", word: "MEGA", label: "MEGA", outlined: false },
	{ slug: "power", word: "POWER", label: "POWER", outlined: false },
	{ slug: "prime", word: "PRIME", label: "PRIME", outlined: false },
	{ slug: "pure", word: "PURE", label: "PURE", outlined: false },
	{ slug: "rokeya", word: "ROKEYA", label: "ROKEYA", outlined: false },
	{ slug: "royal", word: "ROYAL", label: "ROYAL", outlined: false },
	{ slug: "silver", word: "SILVER", label: "SILVER", outlined: false },
	{ slug: "stone", word: "STONE", label: "STONE", outlined: false },
	{ slug: "style", word: "STYLE", label: "STYLE", outlined: false },
	{ slug: "twin", word: "TWIN", label: "TWIN", outlined: false },
	{ slug: "smile", word: "SMILE", label: "SMILE", outlined: false, needsLabel: true },
	{ slug: "sadman", word: "SADMAN", label: "SADMAN", outlined: false },
	{ slug: "ear", word: "EAR", label: "EAR", outlined: false },
	{ slug: "4star", word: "4STAR", label: "4STAR", outlined: false },
	{ slug: "5star", word: "5STAR", label: "5STAR", outlined: false },
	{ slug: "777", word: "777", label: "777", outlined: false },

	// Authentic Bangla stamped bricks (subtle label pill helps every reader)
	{ slug: "akash", word: "AKASH", label: "আকাশ · AKASH", outlined: false, needsLabel: true },
	{ slug: "ekota", word: "EKOTA", label: "একতা · EKOTA", outlined: false, needsLabel: true },
	{ slug: "shapla", word: "SHAPLA", label: "শাপলা · SHAPLA", outlined: false, needsLabel: true },
	{ slug: "shotota", word: "SHOTOTA", label: "সততা · SHOTOTA", outlined: false, needsLabel: true },
	{ slug: "nabab", word: "NABAB", label: "নবাব · NABAB", outlined: false, needsLabel: true },
];

const CATALOG_BY_WORD = new Map(BRICK_CATALOG.map((b) => [b.word, b]));

export function toBrickItem(word: string, index: number): BrickItem {
	const norm = normalizeToken(word);
	const entry = CATALOG_BY_WORD.get(norm);
	if (!entry) {
		return {
			id: `b${index}`,
			word: norm,
			label: norm,
			imageUrl: "/assets/bricks/dhaka.webp",
			outlined: false,
		};
	}
	return {
		id: `b${index}`,
		word: entry.word,
		label: entry.label,
		imageUrl: `/assets/bricks/${entry.slug}.webp`,
		outlined: entry.outlined,
		needsLabel: entry.needsLabel,
	};
}

interface PhraseEntry {
	phrase: string;
	words: string[];
	tier: DiscountTier;
}

// Every word below exists as a real photographed brick sticker in BRICK_CATALOG!
const RAW_PHRASES: ReadonlyArray<readonly [string, DiscountTier]> = [
	// 20% — 4-word poetic manifesto & Dhaka Brick signature arcs
	["PURE GOLD DHAKA HERO", 20],
	["PURE GOLD HERO ARC", 20],
	["DHAKA CITY HERO ARC", 20],
	["ROYAL DHAKA HERO ARC", 20],
	["PRIME HERO DHAKA ARC", 20],
	["BRB DHAKA HERO ARC", 20],
	["CITY SUN MOON STAR", 20],
	["DAWN SKY SUN STAR", 20],
	["DAWN ROSE SKY STAR", 20],
	["SILVER MOON GOLD SUN", 20],
	["LUCID SKY MOON STAR", 20],
	["PURE SILVER GOLD STAR", 20],
	["MEGA POWER DHAKA HERO", 20],
	["ROYAL GOLD DHAKA CITY", 20],
	["PURE GOLD DHAKA CITY", 20],
	["HERO KING PRIME STAR", 20],
	["SHOTOTA EKOTA DHAKA CITY", 20],
	["AKASH SKY MOON STAR", 20],
	["ROKEYA HERO POWER STAR", 20],
	["EDEN ROSE DAWN SKY", 20],
	["MAYA MOON STAR SKY", 20],

	// 15% — 3-word combinations (fit cleanly across any 3-column row on the 5x3 wall!)
	["DHAKA HERO ARC", 15],
	["GOLD DHAKA CITY", 15],
	["GOLD DHAKA HERO", 15],
	["CITY SUN MOON", 15],
	["SUN MOON STAR", 15],
	["SKY MOON STAR", 15],
	["DAWN SUN SKY", 15],
	["PURE GOLD STAR", 15],
	["PURE GOLD HERO", 15],
	["PURE GOLD CITY", 15],
	["HERO POWER STAR", 15],
	["PRIME HERO ARC", 15],
	["ROYAL GOLD KING", 15],
	["ROYAL DHAKA CITY", 15],
	["LUCID DAWN SKY", 15],
	["LUCID MOON STAR", 15],
	["SILVER MOON STAR", 15],
	["GOLD SILVER STONE", 15],
	["EDEN ROSE DAWN", 15],
	["FRIEND HERO KING", 15],
	["POWER PURE GOLD", 15],
	["PRIME GOLD STAR", 15],
	["MEGA GOLD CITY", 15],
	["STYLE GOLD STAR", 15],
	["SHOTOTA PURE GOLD", 15],
	["EKOTA HERO CITY", 15],
	["ROKEYA PURE POWER", 15],
	["AKASH DAWN SKY", 15],
	["MAYA MOON ROSE", 15],
	["SHAPLA GOLD CITY", 15],
	["SMILE DAWN SUN", 15],
	["HOT SUN SKY", 15],
	["CITY STONE ARC", 15],
	["HERO BRB STAR", 15],
	["KING POWER ARC", 15],
	["TWIN GOLD STAR", 15],
	["AIM PURE GOLD", 15],
	["PRIME CITY ARC", 15],
	["ROYAL NABAB KING", 15],

	// 10% — Poetic 2-word brick pairs
	["DHAKA HERO", 10],
	["DHAKA GOLD", 10],
	["DHAKA CITY", 10],
	["DHAKA ARC", 10],
	["DHAKA STAR", 10],
	["DHAKA DAWN", 10],
	["DHAKA SKY", 10],
	["DHAKA MOON", 10],
	["DHAKA SUN", 10],
	["DHAKA ROSE", 10],
	["DHAKA KING", 10],
	["DHAKA STYLE", 10],
	["DHAKA POWER", 10],
	["DHAKA PRIME", 10],
	["DHAKA PURE", 10],
	["DHAKA STONE", 10],
	["DHAKA SMILE", 10],
	["DHAKA FRIEND", 10],
	["DHAKA EDEN", 10],
	["DHAKA MAYA", 10],
	["DHAKA SHAPLA", 10],
	["DHAKA EKOTA", 10],
	["DHAKA AKASH", 10],
	["DHAKA SHOTOTA", 10],
	["DHAKA ROKEYA", 10],
	["DHAKA BRB", 10],
	["GOLD HERO", 10],
	["GOLD CITY", 10],
	["GOLD ARC", 10],
	["GOLD STAR", 10],
	["GOLD MOON", 10],
	["GOLD SUN", 10],
	["GOLD SKY", 10],
	["GOLD DAWN", 10],
	["GOLD ROSE", 10],
	["GOLD KING", 10],
	["GOLD STONE", 10],
	["GOLD STYLE", 10],
	["GOLD SILVER", 10],
	["GOLD PRIME", 10],
	["GOLD POWER", 10],
	["GOLD PURE", 10],
	["GOLD EDEN", 10],
	["GOLD SMILE", 10],
	["GOLD MAYA", 10],
	["HERO ARC", 10],
	["HERO KING", 10],
	["HERO STAR", 10],
	["HERO POWER", 10],
	["HERO CITY", 10],
	["HERO PRIME", 10],
	["HERO FRIEND", 10],
	["HERO SMILE", 10],
	["HERO STONE", 10],
	["HERO PURE", 10],
	["HERO STYLE", 10],
	["HERO DAWN", 10],
	["HERO BRB", 10],
	["PURE GOLD", 10],
	["PURE SILVER", 10],
	["PURE SKY", 10],
	["PURE DAWN", 10],
	["PURE POWER", 10],
	["PURE PRIME", 10],
	["PURE ROSE", 10],
	["PURE EDEN", 10],
	["PURE STONE", 10],
	["PURE STYLE", 10],
	["PURE SHOTOTA", 10],
	["SUN MOON", 10],
	["SUN STAR", 10],
	["SUN SKY", 10],
	["SUN DAWN", 10],
	["SUN ROSE", 10],
	["SUN GOLD", 10],
	["SUN CITY", 10],
	["SUN SMILE", 10],
	["MOON STAR", 10],
	["MOON SKY", 10],
	["MOON ROSE", 10],
	["MOON MAYA", 10],
	["DAWN SKY", 10],
	["DAWN ROSE", 10],
	["DAWN CITY", 10],
	["SKY STAR", 10],
	["SKY AKASH", 10],
	["ROYAL GOLD", 10],
	["ROYAL KING", 10],
	["ROYAL CITY", 10],
	["ROYAL ROSE", 10],
	["ROYAL DHAKA", 10],
	["ROYAL NABAB", 10],
	["LUCID SKY", 10],
	["LUCID MOON", 10],
	["LUCID DAWN", 10],
	["LUCID STAR", 10],
	["LUCID MAYA", 10],
	["CITY ARC", 10],
	["CITY STONE", 10],
	["CITY DAWN", 10],
	["CITY STAR", 10],
	["CITY STYLE", 10],
	["POWER STAR", 10],
	["POWER KING", 10],
	["POWER ARC", 10],
	["MEGA CITY", 10],
	["MEGA STAR", 10],
	["MEGA POWER", 10],
	["MEGA HERO", 10],
	["PRIME STAR", 10],
	["PRIME ARC", 10],
	["PRIME CITY", 10],
	["PRIME KING", 10],
	["TWIN STAR", 10],
	["TWIN MOON", 10],
	["TWIN HERO", 10],
	["SMILE FRIEND", 10],
	["ROSE EDEN", 10],
	["STONE ARC", 10],
	["AIM STAR", 10],
	["AIM HERO", 10],
	["AIM GOLD", 10],
	["HOT SUN", 10],
	["HOT CITY", 10],
	["HOT STYLE", 10],
	["SILVER STAR", 10],
	["SILVER MOON", 10],
	["SILVER CITY", 10],
	["SILVER KING", 10],
	["MAX POWER", 10],
	["MAX GOLD", 10],
	["MAX HERO", 10],
	["ROKEYA POWER", 10],
	["ROKEYA STAR", 10],
	["SHAPLA ROSE", 10],
	["EKOTA FRIEND", 10],
];

function normalizeToken(token: string): string {
	return token.toUpperCase().replaceAll(/[^A-Z0-9]/g, "");
}

const PHRASE_ENTRIES: readonly PhraseEntry[] = RAW_PHRASES.map(([phrase, tier]) => ({
	phrase,
	words: phrase.split(/\s+/).map(normalizeToken).filter(Boolean),
	tier,
}));

const PHRASE_MAP = new Map<string, PhraseEntry>();
for (const entry of PHRASE_ENTRIES) {
	PHRASE_MAP.set(entry.words.join(" "), entry);
}

const TIER_20_ENTRIES = PHRASE_ENTRIES.filter((p) => p.tier === 20);
const TIER_15_ENTRIES = PHRASE_ENTRIES.filter((p) => p.tier === 15);
const TIER_10_ENTRIES = PHRASE_ENTRIES.filter((p) => p.tier === 10);

function secureRandomInt(maxExclusive: number): number {
	const arr = new Uint32Array(1);
	const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
	let value: number;
	do {
		crypto.getRandomValues(arr);
		value = arr[0];
	} while (value >= limit);
	return value % maxExclusive;
}

function pickRandom<T>(items: readonly T[]): T {
	return items[secureRandomInt(items.length)];
}

function shuffle<T>(items: T[]): T[] {
	for (let i = items.length - 1; i > 0; i--) {
		const j = secureRandomInt(i + 1);
		[items[i], items[j]] = [items[j], items[i]];
	}
	return items;
}

function addPhraseWords(
	target: string[],
	wordSet: Set<string>,
	entry: PhraseEntry,
	maxTotal: number,
): void {
	const missing = entry.words.filter((w) => !wordSet.has(w));
	if (target.length + missing.length > maxTotal) return;
	for (const w of missing) {
		target.push(w);
		wordSet.add(w);
	}
}

/**
 * Deals 15 distinct real photographed Dhaka brick stickers (5 rows x 3 columns)
 * with at least one reachable 20% phrase, 15% phrases, 10% pairs, and a lively mix
 * of outlined pop-art stickers alongside raw fired clay & Bangla stamps.
 */
export function dealBoardWords(): string[] {
	const BOARD_SIZE = 15;
	const chosen: string[] = [];
	const used = new Set<string>();

	// Seed one guaranteed 20% phrase
	const topPhrase = pickRandom(TIER_20_ENTRIES);
	addPhraseWords(chosen, used, topPhrase, BOARD_SIZE);

	// Seed up to two 15% phrases
	const shuffled15 = shuffle([...TIER_15_ENTRIES]);
	let seeded15 = 0;
	for (const candidate of shuffled15) {
		if (seeded15 >= 2) break;
		const missingCount = candidate.words.filter((w) => !used.has(w)).length;
		if (missingCount > 0 && chosen.length + missingCount <= BOARD_SIZE - 3) {
			addPhraseWords(chosen, used, candidate, BOARD_SIZE);
			seeded15++;
		}
	}

	// Ensure at least 3 vibrant outlined hero stickers appear on every wall
	const outlinedWords = shuffle(BRICK_CATALOG.filter((b) => b.outlined).map((b) => b.word));
	for (const ow of outlinedWords) {
		if (chosen.length >= BOARD_SIZE) break;
		const currentOutlined = chosen.filter((w) => CATALOG_BY_WORD.get(w)?.outlined).length;
		if (currentOutlined >= 4) break;
		if (!used.has(ow)) {
			chosen.push(ow);
			used.add(ow);
		}
	}

	// Seed 10% pair if space remains
	const shuffled10 = shuffle([...TIER_10_ENTRIES]);
	for (const candidate of shuffled10) {
		if (chosen.length >= BOARD_SIZE - 2) break;
		const missingCount = candidate.words.filter((w) => !used.has(w)).length;
		if (missingCount > 0 && chosen.length + missingCount <= BOARD_SIZE) {
			addPhraseWords(chosen, used, candidate, BOARD_SIZE);
			break;
		}
	}

	// Fill remaining slots with distinct real brick stickers (mixing Bangla & raw clay)
	const fillers = shuffle(BRICK_CATALOG.map((b) => b.word));
	for (const w of fillers) {
		if (chosen.length >= BOARD_SIZE) break;
		if (!used.has(w)) {
			chosen.push(w);
			used.add(w);
		}
	}

	// Shuffle so no answer starts pre-solved in any row
	const result = shuffle(chosen);
	for (let attempt = 0; attempt < 8; attempt++) {
		const hasPresolvedRow = [0, 3, 6, 9, 12].some((start) => {
			const row = result.slice(start, start + 3);
			return findBestMatchInSequence(row) !== null;
		});
		if (!hasPresolvedRow) break;
		shuffle(result);
	}

	return result;
}

export interface SequenceMatch {
	phrase: string;
	tier: DiscountTier;
	startIndex: number;
	length: number;
}

export function isSubsetOfBoard(sequence: string[], boardWords: string[]): boolean {
	const counts = new Map<string, number>();
	for (const w of boardWords) {
		const norm = normalizeToken(w);
		counts.set(norm, (counts.get(norm) ?? 0) + 1);
	}
	for (const w of sequence) {
		const norm = normalizeToken(w);
		if (!norm) return false;
		const left = counts.get(norm) ?? 0;
		if (left <= 0) return false;
		counts.set(norm, left - 1);
	}
	return true;
}

export function findBestMatchInSequence(rawWords: string[]): SequenceMatch | null {
	const words = rawWords.map(normalizeToken).filter(Boolean);
	let best: SequenceMatch | null = null;

	for (let start = 0; start < words.length; start++) {
		for (let len = 2; len <= Math.min(5, words.length - start); len++) {
			const key = words.slice(start, start + len).join(" ");
			const entry = PHRASE_MAP.get(key);
			if (!entry) continue;
			if (!best || entry.tier > best.tier || (entry.tier === best.tier && len > best.length)) {
				best = {
					phrase: entry.phrase,
					tier: entry.tier,
					startIndex: start,
					length: len,
				};
			}
		}
	}

	return best;
}

export interface BoardEvaluation {
	phrase: string;
	tier: DiscountTier;
	source: "tray" | "row";
	rowIndex?: number;
	matchedIndices: number[];
}

export function evaluateSubmission(
	tray: string[],
	rows: string[][],
	boardWords: string[],
): BoardEvaluation | null {
	let best: BoardEvaluation | null = null;

	if (tray.length >= 2 && tray.length <= 5 && isSubsetOfBoard(tray, boardWords)) {
		const trayMatch = findBestMatchInSequence(tray);
		if (trayMatch) {
			best = {
				phrase: trayMatch.phrase,
				tier: trayMatch.tier,
				source: "tray",
				matchedIndices: Array.from(
					{ length: trayMatch.length },
					(_, i) => trayMatch.startIndex + i,
				),
			};
		}
	}

	for (let rowIndex = 0; rowIndex < Math.min(rows.length, 5); rowIndex++) {
		const row = rows[rowIndex];
		if (!Array.isArray(row) || row.length < 2 || row.length > 3) continue;
		if (!isSubsetOfBoard(row, boardWords)) continue;
		const rowMatch = findBestMatchInSequence(row);
		if (!rowMatch) continue;
		if (!best || rowMatch.tier > best.tier) {
			best = {
				phrase: rowMatch.phrase,
				tier: rowMatch.tier,
				source: "row",
				rowIndex,
				matchedIndices: Array.from(
					{ length: rowMatch.length },
					(_, i) => rowIndex * 3 + rowMatch.startIndex + i,
				),
			};
		}
	}

	return best;
}
