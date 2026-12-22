// Puts one Actor of this folder on the Apify Store: build from GitHub, test run, then public with a price.
// APIFY_TOKEN=... node actors/deploy.mjs remote-jobs
// Safe to repeat. A test run without results stops it, so a broken build is never made public.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const listing = (dir) => {
  const read = (file) => JSON.parse(readFileSync(new URL(`${dir}/${file}`, import.meta.url)));
  return { actor: read('.actor/actor.json'), store: read('store.json') };
};

export function pricing(events, now) {
  return {
    pricingModel: 'PAY_PER_EVENT', apifyMarginPercentage: 0.2, createdAt: now, startedAt: now,
    pricingPerEvent: {
      actorChargeEvents: Object.fromEntries(Object.entries(events).map(([name, { title, description, usd }]) => [name, {
        eventTitle: title, eventDescription: description,
        ...(typeof usd === 'number' ? { eventPriceUsd: usd }
          : { eventTieredPricingUsd: Object.fromEntries(Object.entries(usd).map(([tier, price]) => [tier, { tieredEventPriceUsd: price }])) }),
      }])),
    },
  };
}

async function api(method, path, body) {
  const res = await fetch(`https://api.apify.com/v2/${path}`, {
    method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(90_000),
    headers: { authorization: `Bearer ${process.env.APIFY_TOKEN}`, 'content-type': 'application/json' },
  });
  const text = await res.text();
  if (res.status === 404 && method === 'GET') return null;
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 500)}`);
  const json = JSON.parse(text);
  return json.data ?? json;
}

async function finished(path) {
  let job = await api('GET', `${path}?waitForFinish=60`);
  while (['READY', 'RUNNING'].includes(job.status)) job = await api('GET', `${path}?waitForFinish=60`);
  if (job.status !== 'SUCCEEDED') throw new Error(`${path}: ${job.status}. See https://console.apify.com`);
  return job;
}

async function deploy(dir) {
  const { actor: spec, store } = listing(dir);
  const { username } = await api('GET', 'users/me');
  const id = `${username}~${spec.name}`;
  const settings = {
    name: spec.name, title: spec.title, description: spec.description,
    versions: [{ versionNumber: spec.version, buildTag: 'latest', sourceType: 'GIT_REPO', gitRepoUrl: `https://github.com/${process.env.GITHUB_REPOSITORY}#main:actors/${dir}` }],
    defaultRunOptions: { build: 'latest', timeoutSecs: 3600, memoryMbytes: spec.defaultMemoryMbytes },
  };
  const old = await api('GET', `actors/${id}`);
  await (old ? api('PUT', `actors/${id}`, settings) : api('POST', 'actors', settings));

  const build = await api('POST', `actors/${id}/builds?version=${spec.version}&tag=latest`);
  await finished(`actor-builds/${build.id}`);
  const run = await finished(`actor-runs/${(await api('POST', `actors/${id}/runs`, store.testInput)).id}`);
  const items = await api('GET', `datasets/${run.defaultDatasetId}/items`);
  if (!items.length) throw new Error('The test run found nothing, so the Actor is not made public.');
  console.log(`Test run: ${items.length} results, platform cost $${run.usageTotalUsd}`);

  // A price is set once. A later change needs 14 days' notice to users, so it is made by hand.
  await api('PUT', `actors/${id}`, {
    isPublic: true, title: spec.title, description: spec.description, categories: store.categories,
    seoTitle: store.seoTitle, seoDescription: store.seoDescription, actorPermissionLevel: 'LIMITED_PERMISSIONS', exampleRunInput: { body: JSON.stringify(store.testInput), contentType: 'application/json' },
    ...(old?.pricingInfos?.length ? {} : { pricingInfos: [pricing(store.events, new Date().toISOString())] }),
  });
  const live = await api('GET', `actors/${id}`);
  if (!live.isPublic || !live.pricingInfos?.length) throw new Error(`Not on sale yet: public=${live.isPublic}, prices=${live.pricingInfos?.length ?? 0}`);
  console.log(`On sale: https://apify.com/${username}/${spec.name}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await deploy(process.argv[2]);
