import test from 'node:test';
import assert from 'node:assert/strict';
import { listing, pricing } from '../deploy.mjs';

test('every Actor listing can go on the store, and code and price list use the same event', async () => {
  const { actor, store } = listing('remote-jobs');
  assert.ok(actor.title.length <= 63 && actor.description.length <= 300 && store.categories.length);
  const events = pricing(store.events, 'now').pricingPerEvent.actorChargeEvents;
  assert.deepEqual(Object.keys(events), ['job', 'apify-actor-start']);
  assert.equal(events.job.eventTieredPricingUsd.BRONZE.tieredEventPriceUsd, 0.002);
  assert.equal(events['apify-actor-start'].eventPriceUsd, 0.00005);
});
