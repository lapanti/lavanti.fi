import type { Page } from '@playwright/test'

import { AxeBuilder } from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

export async function checkAxe(page: Page): Promise<void> {
    const { incomplete, violations } = await new AxeBuilder({ page }).analyze()
    const url = page.url()
    const contrast = incomplete.find((rule) => rule.id === 'color-contrast')
    if (contrast) {
        const info = test.info()
        info.annotations.push({
            description: `axe could not determine color-contrast on ${url} (${contrast.nodes.length} targets)`,
            type: 'Manual review',
        })
        await info.attach('color-contrast-review', {
            body: JSON.stringify({ contrast, project: info.project.name, test: info.title, url }, null, 2),
            contentType: 'application/json',
        })
    }

    expect(violations, `axe violations on ${url}`).toEqual([])
}
