export interface ProductRow {
	id: string;
	slug: string;
	category: "brick" | "merch";
	finish: "metallic" | "painted-dhaka" | "painted-hero" | "gradient" | "custom" | "merch";
	title: string;
	subtitle: string;
	description: string;
	weight_kg: number;
	price_bdt: number | null;
	image_url: string | null;
	alt_image_url: string | null;
	accent_hex: string;
	sort_order: number;
}

export interface BrickItem {
	id: string;
	word: string;
	label: string;
	imageUrl: string;
	outlined: boolean;
	needsLabel?: boolean;
}

export interface GameNewResponse {
	sessionId: string;
	bricks: BrickItem[];
	expiresInDays: number;
	tiers: number[];
}

export interface GameCheckRequest {
	sessionId: string;
	tray?: string[];
	rows?: string[][];
}

export interface GameCheckResponse {
	matched: boolean;
	phrase?: string;
	source?: "tray" | "row";
	rowIndex?: number;
	matchedIndices?: number[];
	discountPercent?: 10 | 15 | 20;
	code?: string;
	expiresAt?: number;
	upgraded?: boolean;
	alreadyRedeemed?: boolean;
	message: string;
}

export interface DiscountLookupResponse {
	valid: boolean;
	code: string;
	status: "active" | "redeemed" | "expired" | "superseded" | "not_found";
	discountPercent?: 10 | 15 | 20;
	matchedPhrase?: string;
	expiresAt?: number;
	message: string;
}

export interface OrderItemInput {
	productId: string;
	quantity: number;
	customPaintNote?: string;
}

export interface CreateOrderRequest {
	customerName: string;
	customerEmail: string;
	customerPhone: string;
	shippingCountry: string;
	shippingCity: string;
	shippingAddress: string;
	customNotes?: string;
	discountCode?: string;
	items: OrderItemInput[];
}

export interface OrderReceipt {
	orderId: string;
	status: string;
	paymentMethod: "payment_on_delivery";
	pricingStatus: "priced" | "confirm_on_delivery";
	currency: "BDT";
	totalWeightKg: number;
	subtotalBdt: number | null;
	discountCode: string | null;
	discountPercent: number;
	discountBdt: number | null;
	totalBdt: number | null;
	items: Array<{
		productId: string;
		title: string;
		finish: string;
		quantity: number;
		weightKg: number;
		unitPriceBdt: number | null;
		customPaintNote: string | null;
	}>;
	createdAt: number;
}
