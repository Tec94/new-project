import test from 'node:test'
import assert from 'node:assert/strict'
import { venuePins } from '../signals/venues.mjs'

const row = (o) => ({ application_id: '1', license_type: 'MB', trade_name: 'Test Bar', owner: 'A Person', address: '1 Main St', city: 'Dallas', county: 'Dallas', zip: '75201', application_submission_date: '2026-12-20T00:00:00.000', ...o })

test('lists each DFW venue once, newest first, without the owner', () => {
  const { pins } = venuePins([
    row({}), row({}), row({ application_id: '2', license_type: 'FB' }), row({ application_id: '3', license_type: 'LH' }),
    row({ application_id: '4', county: 'Harris' }), row({ application_id: '5', county: 'COLLIN', application_submission_date: '2026-12-22T00:00:00.000' }),
  ])
  assert.deepEqual(pins.map(p => p.externalId), ['tabc-5', 'tabc-1'])
  assert.equal(pins[1].address, '1 Main St, Dallas, TX 75201')
  assert.ok(!JSON.stringify(pins).includes('A Person'))
})

test('keeps only applications filed since the given day', () => {
  const { pins } = venuePins([row({}), row({ application_id: '2', application_submission_date: '2026-12-10T00:00:00.000' })], '2026-12-15')
  assert.deepEqual(pins.map(p => p.externalId), ['tabc-1'])
})

test('reports rows it cannot place instead of dropping them silently', () => {
  assert.deepEqual(venuePins([row({}), row({ application_id: '9', address: undefined })]).skipped, ['9'])
})

test('fails loudly when the table is empty or a column is gone', () => {
  assert.throws(() => venuePins([]), /No rows/)
  const { trade_name, ...changed } = row({})
  assert.throws(() => venuePins([changed]), /missing: trade_name/)
})

test('writes one clean address from messy state fields', () => {
  const at = (o) => venuePins([row(o)]).pins[0].address
  assert.equal(at({ address: '821 W Vickery Blvd, Fort Worth, TX 76104, USA', city: 'Fort Worth', zip: '76104' }), '821 W Vickery Blvd, Fort Worth, TX 76104')
  assert.equal(at({ address_2: 'Suite 2', zip: '752014428' }), '1 Main St Suite 2, Dallas, TX 75201')
})
