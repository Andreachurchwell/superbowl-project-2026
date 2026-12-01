import { readFileSync, writeFileSync } from 'node:fs'
import { catalogId, GUEST_OPTIONS } from '../frontend/src/wishListCatalog.js'

const source = new URL('../frontend/public/data/halftime-blueprint.json', import.meta.url)
const destination = new URL('./seed.sql', import.meta.url)
const { builder } = JSON.parse(readFileSync(source, 'utf8'))
const catalog = builder.map((item) => [catalogId(item), item.kind])
if (!catalog.length || new Set(catalog.map(([id]) => id)).size !== catalog.length) {
  throw new Error('The builder catalog must contain unique entries.')
}
const literal = (value) => "'" + value.replaceAll("'", "''") + "'"
const rows = (items) => items.map((item) => '  (' + item.map(literal).join(', ') + ')').join(',\n')
const sql = [
  '-- Generated from the sanitized builder catalog. Run after the wish list migration.',
  'begin;',
  'set local standard_conforming_strings = on;',
  '',
  'insert into wishlist_private.catalog (id, kind) values',
  rows(catalog),
  'on conflict (id) do nothing;',
  '',
  'insert into wishlist_private.guests (id) values',
  rows(GUEST_OPTIONS.map(({ id }) => [id])),
  'on conflict (id) do nothing;',
  '',
  'commit;',
  '',
].join('\n')

if (process.argv.includes('--check')) {
  if (readFileSync(destination, 'utf8') !== sql) throw new Error('The SQL seed is out of sync with the builder catalog.')
} else {
  writeFileSync(destination, sql, 'utf8')
}
console.log('Checked ' + catalog.length + ' catalog IDs and ' + GUEST_OPTIONS.length + ' guest IDs.')
