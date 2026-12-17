import { defineCollection, z } from 'astro:content'

import { goalsLoader } from './content/lib/goalsLoader'
import { localizedCollectionLoader } from './content/lib/postsLoader'
import { LANGS } from './content/nav'
import { embargoLiftDate, isCalendarDay } from './lib/publishing'

const authorEntry = z.union([
    z.literal('lauri'),
    // A registry id in meta.json arrives here already expanded (src/content/coAuthors.ts).
    z.object({
        id: z.string().optional(),
        image: z.string().optional(),
        name: z.string(),
        role: z.string().optional(),
        sameAs: z.array(z.string()).optional(),
        url: z.string().optional(),
    }),
])

/*
 * Keep the pattern in Astro's generated JSON schema. Abort on either error so the
 * newsletter embargo check never passes an invalid send date to Date.UTC.
 */
const isoDate = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { abort: true, error: 'must be an ISO date (YYYY-MM-DD)' })
    .refine(isCalendarDay, { abort: true, error: 'must be a valid calendar date (YYYY-MM-DD)' })

const externalPublication = z.object({
    date: z.string(),
    lang: z.enum(LANGS).default('fi'),
    name: z.string(),
    url: z.string().optional(),
})

/*
 * Attribution for a third-party hero (title, author, source, licence), as printed by
 * `npm run openverse -- credit <id>`. CC BY requires it; `modified` marks a crop or edit.
 */
const heroImageCredit = z.object({
    creator: z.string().optional(),
    creatorUrl: z.url().optional(),
    landingUrl: z.url().optional(),
    license: z.string(),
    licenseUrl: z.url().optional(),
    modified: z.boolean().default(false),
    title: z.string().optional(),
})

const posts = defineCollection({
    loader: localizedCollectionLoader({ base: './src/content/posts', name: 'posts-loader' }),
    schema: z.object({
        alt: z.string(),
        /** Pins this post's author card portrait; otherwise resolved by era (src/content/authorPhotos.ts). */
        authorImage: z.string().optional(),
        authors: z.array(authorEntry).optional(),
        description: z.string(),
        externalPublications: z.array(externalPublication).optional(),
        faq: z.array(z.object({ a: z.string(), q: z.string() })).optional(),
        heroImage: z.string(),
        heroImageCredit: heroImageCredit.optional(),
        id: z.number().int().positive(),
        lang: z.enum(LANGS),
        ogEmphasis: z.string().optional(),
        ogTitle: z.string().optional(),
        pageTitle: z.string(),
        publishDate: isoDate,
        slug: z.string(),
        tags: z.array(z.string()).min(1),
        title: z.string(),
        updatedDate: isoDate,
    }),
})

/*
 * Public newsletter archive (.agents/specs/newsletter/archive.md). Same on-disk layout
 * as posts — {id}/meta.json + fi/sv/en.mdx — but no hero image and no tags, and the
 * publish date is derived: an issue goes public 42 days after it was emailed, so
 * publishDate must equal embargoLiftDate(sent). Hand-typing another date would either
 * shorten the subscribers' lead or hold a page back; the refine makes both a build error.
 */
const newsletters = defineCollection({
    loader: localizedCollectionLoader({ base: './src/content/newsletters', name: 'newsletters-loader' }),
    schema: z
        .object({
            description: z.string(),
            faq: z.array(z.object({ a: z.string(), q: z.string() })).optional(),
            id: z.number().int().positive(),
            lang: z.enum(LANGS),
            ogEmphasis: z.string().optional(),
            ogTitle: z.string().optional(),
            pageTitle: z.string(),
            publishDate: isoDate,
            sent: isoDate,
            slug: z.string(),
            title: z.string(),
            updatedDate: isoDate,
        })
        .superRefine((data, ctx) => {
            const expected = embargoLiftDate(data.sent)
            if (data.publishDate !== expected) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: `publishDate must be sent + 42 days: expected ${expected}, got ${data.publishDate}`,
                    path: ['publishDate'],
                })
            }
        }),
})

/*
 * Campaign goals (.agents/specs/goals/spec.md): one directory per unit with a shared
 * meta.json and one Markdown file per language. `kind` picks the frontmatter shape.
 * The schema checks structure only; lengths and wording are scripts/checks/goals.ts.
 */
const kebab = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be lowercase kebab-case')

const goalUnitBase = {
    /** Legacy anchors that must keep resolving to this unit; rendered as empty anchors. */
    aliases: z.array(kebab).default([]),
    /** Stable fragment id of the unit, the same in every language. */
    anchor: kebab,
    fiscal: z
        .object({ mEur: z.number(), note: z.string().default('') })
        .nullable()
        .default(null),
    lang: z.enum(LANGS),
    /** Position within the theme (goals) or among the themes. */
    order: z.number().int(),
    relatedPosts: z.array(z.number().int().positive()).default([]),
    /** Notes for the author's review. Never rendered. */
    reviewFlags: z.array(z.string()).default([]),
    sources: z
        .array(
            z.object({
                date: z.string().default(''),
                n: z.number().int().positive(),
                publisher: z.string(),
                title: z.string().min(1),
                url: z.url(),
            })
        )
        .default([]),
    title: z.string().min(1),
    /** Directory name, filled in by the loader. */
    unit: z.string(),
    /** Optional; the hub shows the latest one across the units. */
    updatedDate: isoDate.optional(),
}

const goalPageBase = {
    ...goalUnitBase,
    description: z.string().min(1),
    /** Overrides the derived `<title>`. */
    pageTitle: z.string().optional(),
    theme: z.null().optional(),
}

const goals = defineCollection({
    loader: goalsLoader({ base: './src/content/goals', name: 'goals-loader' }),
    schema: z.discriminatedUnion('kind', [
        z.object({
            ...goalUnitBase,
            /** True for a goal about AI; the hub lists these across the themes. */
            ai: z.boolean().default(false),
            commitments: z.array(z.object({ id: kebab, text: z.string().min(1) })).min(1),
            /** The group of its theme the goal is shown under; null when the theme has no groups. */
            group: kebab.nullable().default(null),
            kind: z.literal('goal'),
            /** Waives the check's "a figure in the body" rule. */
            noFigure: z.boolean().optional(),
            price: z.string().optional(),
            proof: z.string().optional(),
            summary: z.string().min(1),
            /** The owning theme's id. */
            theme: kebab,
        }),
        z.object({
            ...goalUnitBase,
            also: z.array(z.string().min(1)).max(5).default([]),
            answer: z.string().min(1),
            description: z.string().min(1),
            /** In-page groups of the theme's goals, in order. A group's id is a fragment id. */
            groups: z.array(z.object({ id: kebab, title: z.string().min(1) })).default([]),
            kind: z.literal('theme'),
            /** Tiers `foundation` and `pillar`: one sentence tying the theme to the rest. */
            linkLine: z.string().min(1).optional(),
            pageTitle: z.string().optional(),
            /** Which of the three pillars a theme of tier `pillar` is; null for the other tiers. */
            pillar: z
                .union([z.literal(1), z.literal(2), z.literal(3)])
                .nullable()
                .default(null),
            question: z.string().min(1),
            /** Tier `goal` only. Which of the two lines a tier takes is a rule in src/lib/goalsRules.ts. */
            sloganLine: z.string().min(1).optional(),
            /** Localised URL segment; defaults to the unit id. */
            slug: kebab.optional(),
            standLine: z.string().min(1),
            /** The theme's own id, which its goals point at. */
            theme: kebab,
            /** Place in the campaign story: what the rest stands on, one of its pillars, or what they carry. */
            tier: z.enum(['foundation', 'pillar', 'goal']),
        }),
        z.object({
            ...goalPageBase,
            emphasis: z.string().min(1),
            /** The word the hero sets ahead of the emphasis when it differs from the short `title` used in links. */
            heroTitle: z.string().min(1).optional(),
            kind: z.literal('hub'),
            /** The campaign story in two sentences, shown under the title. */
            lede: z.string().min(1),
            storyShort: z.string().min(1),
        }),
        z.object({ ...goalPageBase, kind: z.literal('story') }),
        z.object({ ...goalPageBase, kind: z.literal('closing') }),
        z.object({ ...goalPageBase, kind: z.literal('fiscal') }),
    ]),
})

export const collections = { goals, newsletters, posts }
