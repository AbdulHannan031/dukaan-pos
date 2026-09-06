/**
 * The rule that decides how a page is described to a driver.
 *
 * This is the regression that made a workaround for one printer waste paper on
 * another: the setting was global, and labels obeyed it too.
 */
import { resolvePageMode } from '../src/main/services/page-mode.ts'

let pass = 0, fail = 0
const is = (name, got, want) => {
  const ok = got === want
  ok ? (pass++, console.log(`  ok   ${name}`)) : (fail++, console.log(`  FAIL ${name} — got "${got}", wanted "${want}"`))
}

const store = (map) => (k) => map[k] ?? null
const NONE = store({})
const BLACK_COPPER = store({ 'print_page_mode:Black Copper BC97AC': 'printer' })
const STALE_GLOBAL = store({ print_page_mode: 'printer' })

console.log('\nDefaults')
is('an unconfigured printer measures the receipt', resolvePageMode({ target: 'receipt' }, 'Speed-X SP-650UL', NONE), 'measured')
is('no printer chosen yet still measures', resolvePageMode({ target: 'receipt' }, '', NONE), 'measured')

console.log('\nPer printer, not global')
is('the awkward printer gets its workaround',
  resolvePageMode({ target: 'receipt' }, 'Black Copper BC97AC', BLACK_COPPER), 'printer')
is('the other printer is untouched by it',
  resolvePageMode({ target: 'receipt' }, 'Speed-X SP-650UL', BLACK_COPPER), 'measured')
is('a stale global setting is ignored',
  resolvePageMode({ target: 'receipt' }, 'Speed-X SP-650UL', STALE_GLOBAL), 'measured')

console.log('\nLabels keep their measured size')
is('a label ignores the receipt printer workaround',
  resolvePageMode({ target: 'label' }, 'Black Copper BC97AC', BLACK_COPPER), 'measured')
is('a label ignores a stale global setting',
  resolvePageMode({ target: 'label' }, 'Speed-X SP-650UL', STALE_GLOBAL), 'measured')

console.log('\nThe diagnostic overrides everything')
for (const m of ['measured', 'printer', 'fixed']) {
  is(`forced "${m}" is honoured`, resolvePageMode({ target: 'receipt', pageMode: m }, 'Speed-X SP-650UL', BLACK_COPPER), m)
}
is('a forced mode reaches labels too',
  resolvePageMode({ target: 'label', pageMode: 'fixed' }, 'Speed-X SP-650UL', NONE), 'fixed')

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
