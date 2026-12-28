// Server-only precoded brick sentence combinations and 5x3 board dealer.
// Never imported by frontend code so discount tiers cannot be scraped from the client bundle.

export type DiscountTier = 10 | 15 | 20;

interface PhraseEntry {
	phrase: string;
	words: string[];
	tier: DiscountTier;
}

const RAW_PHRASES: ReadonlyArray<readonly [string, DiscountTier]> = [
	// 20% — Manifesto & signature multi-word arcs
	["I WANT TO MATTER", 20],
	["RISE FROM THE MUD", 20],
	["TO BE AN ARCH", 20],
	["WHAT DO YOU DESIRE", 20],
	["DHAKA BRICK HERO ARC", 20],
	["MUD TO GOLD BRICK", 20],
	["RIVER MUD TO FIRE", 20],
	["DREAM IN THE KILN", 20],
	["BUILD FROM THE ASH", 20],
	["FIRE MAKES THE BRICK", 20],
	["CITY OF FIRE KILNS", 20],
	["GOLD DHAKA HERO BRICK", 20],
	["BRICK TO HERO ARC", 20],
	["MUD BECOMES A BRICK", 20],
	["HERO ARC IN FIRE", 20],

	// 15% — Strong 3-word combinations (fit directly across any 3-column row too!)
	["RISE FROM MUD", 15],
	["MUD TO BRICK", 15],
	["MUD TO GOLD", 15],
	["BRICK TO ARCH", 15],
	["BRICK TO HERO", 15],
	["DHAKA BRICK ARCH", 15],
	["DHAKA BRICK HERO", 15],
	["GOLD DHAKA BRICK", 15],
	["FIRE SHAPES MUD", 15],
	["FIRE TRANSFORMS MUD", 15],
	["DREAM OF HOME", 15],
	["BUILD A HOME", 15],
	["BUILT FROM MUD", 15],
	["BORN OF FIRE", 15],
	["BUILD THE ARCH", 15],
	["HERO OF DHAKA", 15],
	["CLAY AND FIRE", 15],
	["RIVER AND KILN", 15],
	["MATTER IN FIRE", 15],
	["TO BE HERO", 15],
	["TO BE BRICK", 15],
	["BE AN ARCH", 15],
	["BE A HERO", 15],
	["BRICK IN FIRE", 15],
	["HOME FROM CLAY", 15],
	["WANT TO MATTER", 15],
	["DESIRE TO BUILD", 15],
	["CITY OF BRICK", 15],
	["LIGHT IN DARK", 15],
	["ARCH OF GOLD", 15],
	["DHAKA HERO ARC", 15],
	["BRICK HERO ARC", 15],
	["GOLD FROM MUD", 15],
	["SHAPED BY FIRE", 15],
	["RIVER TO CITY", 15],

	// 10% — Poetic 2-word pairs
	["DHAKA BRICK", 10],
	["GOLD BRICK", 10],
	["HERO BRICK", 10],
	["HERO ARC", 10],
	["BRICK ARCH", 10],
	["MUD DREAM", 10],
	["FIRE KILN", 10],
	["RIVER MUD", 10],
	["BUILD HOME", 10],
	["CLAY FIRE", 10],
	["GOLD ARCH", 10],
	["RISE UP", 10],
	["DHAKA HERO", 10],
	["DHAKA GOLD", 10],
	["DHAKA HOME", 10],
	["DHAKA DREAM", 10],
	["BRICK HOME", 10],
	["BRICK DREAM", 10],
	["BRICK FIRE", 10],
	["BRICK GOLD", 10],
	["BRICK CITY", 10],
	["BRICK SOUL", 10],
	["BUILD ARCH", 10],
	["BUILD CITY", 10],
	["BUILD DREAM", 10],
	["MUD BRICK", 10],
	["MUD GOLD", 10],
	["MUD HOME", 10],
	["MUD RIVER", 10],
	["FIRE BRICK", 10],
	["FIRE GOLD", 10],
	["FIRE HOME", 10],
	["RIVER CITY", 10],
	["RIVER HOME", 10],
	["GOLD HOME", 10],
	["GOLD CITY", 10],
	["GOLD HERO", 10],
	["HERO HOME", 10],
	["HERO DREAM", 10],
	["BECOME ARCH", 10],
	["BECOME HERO", 10],
	["BECOME GOLD", 10],
	["TO MATTER", 10],
	["WANT HOME", 10],
	["WANT GOLD", 10],
	["WANT ARCH", 10],
	["BE GOLD", 10],
	["BE HERO", 10],
	["BE HOME", 10],
	["CLAY HOME", 10],
	["CLAY ARCH", 10],
	["CLAY BRICK", 10],
	["NEW ARCH", 10],
	["NEW HOME", 10],
	["KILN FIRE", 10],
	["BRICK MATTER", 10],
	["KILN HEAT", 10],
	["ASH DREAM", 10],
	["RIVER MOON", 10],
	["CITY DUST", 10],
	["BRICK FORM", 10],
	["BRICK WORD", 10],
];

const FILLER_WORDS: readonly string[] = [
	"ASH",
	"MOON",
	"DUST",
	"RAIN",
	"MOSS",
	"WALL",
	"HEAT",
	"BANK",
	"SOUL",
	"FORM",
	"WORD",
	"LIGHT",
	"DARK",
	"CLAY",
	"FIRE",
	"RIVER",
	"HOME",
	"DREAM",
	"GOLD",
	"CITY",
	"KILN",
	"DHAKA",
	"BRICK",
	"HERO",
	"ARCH",
	"MUD",
];

function normalizeToken(token: string): string {
	return token
		.toUpperCase()
		.replaceAll(/[^A-Z]/g, "");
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

function addPhraseWords(target: string[], wordSet: Set<string>, entry: PhraseEntry, maxTotal: number): void {
	const missing = entry.words.filter((w) => !wordSet.has(w));
	if (target.length + missing.length > maxTotal) return;
	for (const w of missing) {
		target.push(w);
		wordSet.add(w);
	}
}

/**
 * Deals 15 distinct bricks (5 rows x 3 columns) with at least one reachable
 * 20% manifesto phrase, 15% phrases, and 10% pairs mixed among atmospheric fillers.
 */
export function dealBoardWords(): string[] {
	const BOARD_SIZE = 15;
	const chosen: string[] = [];
	const used = new Set<string>();

	// Always seed one 20% phrase
	const topPhrase = pickRandom(TIER_20_ENTRIES);
	addPhraseWords(chosen, used, topPhrase, BOARD_SIZE);

	// Seed up to two 15% phrases that share or fit naturally in remaining space
	const shuffled15 = shuffle([...TIER_15_ENTRIES]);
	let seeded15 = 0;
	for (const candidate of shuffled15) {
		if (seeded15 >= 2) break;
		const missingCount = candidate.words.filter((w) => !used.has(w)).length;
		if (missingCount > 0 && chosen.length + missingCount <= BOARD_SIZE - 2) {
			addPhraseWords(chosen, used, candidate, BOARD_SIZE);
			seeded15++;
		}
	}

	// Seed up to two 10% pairs
	const shuffled10 = shuffle([...TIER_10_ENTRIES]);
	let seeded10 = 0;
	for (const candidate of shuffled10) {
		if (seeded10 >= 2) break;
		const missingCount = candidate.words.filter((w) => !used.has(w)).length;
		if (missingCount > 0 && chosen.length + missingCount <= BOARD_SIZE) {
			addPhraseWords(chosen, used, candidate, BOARD_SIZE);
			seeded10++;
		}
	}

	// Fill remaining slots with distinct atmospheric words from the manifesto
	const fillers = shuffle([...FILLER_WORDS]);
	for (const w of fillers) {
		if (chosen.length >= BOARD_SIZE) break;
		if (!used.has(w)) {
			chosen.push(w);
			used.add(w);
		}
	}

	// Shuffle final positions so no answer starts pre-solved in row 1
	const result = shuffle(chosen);
	// Avoid accidentally spawning a 20% or 15% combo already intact on row 0..4
	for (let attempt = 0; attempt < 6; attempt++) {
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

/**
 * Checks all contiguous sub-slices of length 2..5 in a sequence and returns the highest-tier match.
 */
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

	// Check player's sentence tray first (supports 2..5 word phrases, including 20% 4-word arcs)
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

	// Check each row of the 5x3 grid left-to-right (so dragging directly in the wall unlocks codes too)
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
