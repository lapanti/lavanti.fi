import { appendFileSync, globSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { configDefaults } from 'vitest/config'

const areas = [
    ['Other `src` TypeScript', 'src/**/*.ts'],
    ['Scripts', 'scripts/**/*.{ts,mjs,mts}'],
    ['Cloudflare Pages Functions', 'functions/**/*.ts'],
] as const

export const areaCoverage = {
    // Several specs run scripts as child processes; count what those execute too.
    autoAttachSubprocess: true,
    enabled: true,
    exclude: ['src/lib/**', '**/*.d.ts', ...configDefaults.include],
    include: areas.map(([, pattern]) => pattern),
    reporter: ['json-summary', 'lcovonly'],
    reportsDirectory: 'coverage/areas',
}

const metrics = ['lines', 'functions', 'branches', 'statements'] as const
type Metric = (typeof metrics)[number]
type Summary = Record<string, Record<Metric, { covered: number; total: number }>>

function cell(summary: Summary, files: string[], metric: Metric): string {
    let covered = 0
    let total = 0
    for (const file of files) {
        const count = summary[resolve(file)]?.[metric]
        if (
            !count ||
            !Number.isSafeInteger(count.covered) ||
            !Number.isSafeInteger(count.total) ||
            count.covered < 0 ||
            count.covered > count.total
        ) {
            throw new Error(`Missing or invalid Vitest ${metric} coverage for ${file}`)
        }
        covered += count.covered
        total += count.total
    }

    return total ? `${((100 * covered) / total).toFixed(2)}% (${covered}/${total})` : 'N/A (0/0)'
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const summary: Summary = JSON.parse(readFileSync(`${areaCoverage.reportsDirectory}/coverage-summary.json`, 'utf8'))
    const rows = areas.map(([label, pattern]) => {
        // Inventory the source tree so a missing measurement is not mistaken for zero hits.
        const files = globSync(pattern, { exclude: areaCoverage.exclude })
        if (!files.length) throw new Error(`No source files found for ${pattern}`)
        const cells = metrics.map((metric) => cell(summary, files, metric))

        return `| ${label} | ${files.length} | ${cells.join(' | ')} |`
    })
    const report = [
        '### Vitest coverage outside `src/lib` (informational)',
        '',
        '| Area | Files | Lines | Functions | Branches | Statements |',
        '| --- | ---: | ---: | ---: | ---: | ---: |',
        ...rows,
        '',
        'Playwright and deployment smoke tests run separately and can exercise code with zero Vitest hits.',
        '',
    ].join('\n')
    console.log(report)
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report)
}
