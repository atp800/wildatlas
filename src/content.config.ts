import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

/**
 * Article dates can arrive in three shapes:
 * - a quoted string ("2024-02-27"), which is how the existing articles store them
 * - a YAML date, which Astro parses into a Date object
 * - missing entirely, when the CMS saves an optional field the editor left blank
 * All three collapse to a Date or null.
 */
const optionalDate = z
	.union([z.string(), z.date()])
	.nullable()
	.optional()
	.transform((value) => {
		if (!value || value === 'null') return null;
		return value instanceof Date ? value : new Date(value);
	});

/**
 * The CMS rewrites frontmatter without quotes, so an ISO timestamp such as
 * 2026-12-07T16:49:29.083Z is parsed by YAML into a Date object rather than a
 * string. Accept either shape and store the value as an ISO string.
 */
const isoTimestamp = z
	.union([z.string(), z.date()])
	.optional()
	.transform((value) => (value instanceof Date ? value.toISOString() : value));

const articles = defineCollection({
	// Tell Astro to load all md and mdx files from this specific folder
	loader: glob({ 
		pattern: "**/*.{md,mdx}", 
		base: "./src/content/articles", 
		// generateId: ({ entry }) => entry.replace(/\.(md|mdx)$/, ''), 
	}),
	schema: ({ image }) => z.object({
		title: z.string(),		
		image: image(),
		description: z.string(),
		section: z.string(),
		topic: z.string().optional().nullable(),
		tags: z.string().optional().nullable(),
		author: z.string().optional().nullable(),
		views: z.coerce.number().optional(),
		highlighted: z.boolean(),
		status: z.string(),
		created_at: z.coerce.date(),		
		published_at: optionalDate,
		updated_at: optionalDate,
		deleted_at: optionalDate,
	}),
});


const inkthreadableDecorations = z.array(z.object({
	title: z.string(),
	src: z.string(),
	palette: z.array(z.string()).optional(),
})).optional();

const products = defineCollection({
	loader: glob({ 
		pattern: "**/*.{md,mdx}", 
		base: "./src/content/products", // Create this folder!
	}),
	schema: ({ image }) => z.object({
		title: z.string(),
		description: z.string(),
		
		// STORE SPECIFIC FIELDS
		price: z.number().optional(), // Required for products sold through the store.
		affiliateUrl: z.string().url().startsWith('https://').optional(),
		salePrice: z.number().positive().optional(),
		saleStripePriceId: z.string().optional(),
		supplierCost: z.number().nonnegative().optional(),
		supplierCurrency: z.string().regex(/^[A-Z]{3}$/).optional(),
		stripePriceId: z.string().default(''), // Draft imports do not have a Stripe price yet.
		stripeProductId: z.string().optional(),
		supplier: z.enum(['cj', 'inkthreadable']).optional(),
		cjProductId: z.string().optional(),
		cjVariantId: z.string().optional(),
		cjSku: z.string().optional(),
		cjVariantName: z.string().optional(),
		cjImportedAt: isoTimestamp,
		inkthreadableSku: z.string().trim().optional(),
		inkthreadableDesigns: z.record(z.string(), z.string()).optional(),
		inkthreadableDecorations,
		variants: z.array(z.object({
			label: z.string().min(1),
			variantId: z.string().optional(),
			inkthreadableSku: z.string().trim().optional(),
			inkthreadableDesigns: z.record(z.string(), z.string()).optional(),
			inkthreadableDecorations,
			cjProductId: z.string().optional(),
			cjVariantId: z.string().optional(),
			cjSku: z.string().optional(),
			price: z.number().positive(),
			salePrice: z.number().positive().optional(),
			saleStripePriceId: z.string().optional(),
			supplierCost: z.number().nonnegative().optional(),
			supplierCurrency: z.string().regex(/^[A-Z]{3}$/).optional(),
			stripePriceId: z.string().default(''),
			stripeProductId: z.string().optional(),
			inStock: z.boolean().default(false),
			image: image().optional(),
		})).min(1).optional(),
		
		// CATEGORIZATION
		physical: z.boolean(), // Helps you decide whether to collect shipping info
		downloadURL: z.string().optional(), // For digital products, provide a download link after purchase
		category: z.string(), // e.g., "clothing", "ebook", "digital-print", "eco"
		type: z.string().optional(), // e.g., "Jewellery"
		subcategory: z.string().optional(), // e.g., "Bracelet", "Bag", "digital print"
		collections: z.array(z.string()).optional(), // e.g., ["summer-collection", "best-sellers"]
		gender: z.enum(["men", "women", "unisex"]).optional(), // If applicable

		// IMAGES
		image: image(), // Main product thumbnail
		gallery: z.array(image()).optional(), // Optional array of extra images
		
		// OTHER INFO
		inStock: z.boolean().default(true),
		live: z.boolean().default(false),
		features: z.array(z.string()).optional(), // Bullet points e.g.,["100% Cotton", "Eco-friendly"]
		created_at: z.coerce.date().optional(),
	}).refine(data => data.affiliateUrl !== undefined || data.price !== undefined, {
		path: ['price'],
		message: 'Products sold through the store require a price.',
	}),
});

// 3. Export BOTH collections
export const collections = { articles, products };
