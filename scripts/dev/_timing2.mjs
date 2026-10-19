import { withBrowser } from './pw.mjs'
await withBrowser(async (page) => {
  await page.goto('http://localhost:5173/record', { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(3000)
  const r = await page.evaluate(`(async () => {
    const t = async (label, fn) => { const s = performance.now(); let ok = true; try { await fn() } catch (e) { ok = false } return { label, ms: Math.round(performance.now() - s), ok } }
    const out = []
    out.push(await t('lcuSummoner', () => window.api.lcuSummoner()))
    out.push(await t('lcuGet chat/me', () => window.api.lcuGet('/lol-chat/v1/me')))
    out.push(await t('lcuGet friends', () => window.api.lcuGet('/lol-chat/v1/friends')))
    out.push(await t('lcuGet recently-played', () => window.api.lcuGet('/lol-match-history/v3/matchlist/account/current/recently-played-summoners')))
    out.push(await t('lcuMatchesCurrent', () => window.api.lcuMatchesCurrent()))
    out.push(await t('lcuGet ranked tiers', () => window.api.lcuGet('/lol-ranked/v2/tiers', { summonerIds: '[1]', queueTypes: '["RANKED_SOLO_5x5"]' })))
    return out
  })()`)
  for (const row of r) console.log(`${String(row.ms).padStart(6)} ms  ${row.ok ? '' : '(失败) '}${row.label}`)
})
