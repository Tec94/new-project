// Finds employers' job boards in the public Common Crawl index and keeps those with a remote job now.
// Run it where the network is open: node scripts/find-boards.mjs   (the "remote jobs boards" workflow does this)
// Run it again each month: employers open and close boards.
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { gunzipSync } from 'node:zlib';
import { SOURCES, eachLimit, getJson } from '../src/boards.js';

const file = new URL('../boards.json', import.meta.url);
const HOSTS = [['greenhouse', 'boards.greenhouse.io'], ['greenhouse', 'job-boards.greenhouse.io'], ['lever', 'jobs.lever.co'], ['ashby', 'jobs.ashbyhq.com']];
const found = { greenhouse: new Map(), lever: new Map(), ashby: new Map() };
const add = (source, slug) => { if (/^[\w.%&+-]{2,80}$/.test(slug ?? '') && !/^(embed|robots\.txt|favicon\.ico|sitemap.*|api|static|_next|assets)$/i.test(slug)) found[source].set(slug.toLowerCase(), slug); };

try { for (const [source, slugs] of Object.entries(JSON.parse(readFileSync(file)))) for (const slug of slugs) add(source, slug); } catch { /* first run */ }

async function get(url, headers) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers });
      if (res.ok) return res;
      await res.body?.cancel();
      if (i === 5) throw new Error(`${res.status} ${url}`);
    } catch (error) { if (i === 5) throw error; }
    await new Promise((r) => { setTimeout(r, 3000 * i); });
  }
}

// The index is sorted by reversed address ("co,lever,jobs)/..."). cluster.idx lists the first address of each block,
// so only the blocks of these four hosts are downloaded. The query service of Common Crawl is too slow for this.
async function readCrawl(id) {
  const root = `https://data.commoncrawl.org/cc-index/collections/${id}/indexes`;
  const blocks = new Map();
  let last = '';
  for await (const line of createInterface({ input: Readable.fromWeb((await get(`${root}/cluster.idx`)).body) })) {
    for (const [source, host] of HOSTS) {
      const prefix = `${host.split('.').reverse().join(',')})`;
      if (last < prefix && line > prefix) blocks.set(last, source);
      if (line.startsWith(prefix)) blocks.set(line, source);
    }
    last = line;
  }
  await eachLimit(blocks.keys(), 4, async (line) => {
    const [, name, offset, length] = line.split('\t');
    const res = await get(`${root}/${name}`, { range: `bytes=${offset}-${+offset + +length - 1}` });
    for (const [, link] of gunzipSync(Buffer.from(await res.arrayBuffer())).toString().matchAll(/"url": "(https?:[^"]+)"/g)) {
      if (!URL.canParse(link)) continue;
      const url = new URL(link);
      const source = HOSTS.find(([, host]) => host === url.hostname)?.[0];
      if (source) add(source, url.searchParams.get('for') ?? url.pathname.split('/')[1]);
    }
  });
  console.log(id, blocks.size, 'blocks, names so far:', Object.entries(found).map(([k, v]) => `${k} ${v.size}`).join(', '));
}

// Lever is missing from new crawls, so older ones are read too. Names that no longer work are dropped below.
const crawls = (await getJson('https://index.commoncrawl.org/collinfo.json', 6)).map((c) => c.id);
await eachLimit([...crawls.slice(0, 3), ...crawls.slice(3, 40).filter((_, i) => i % 6 === 5)], 3, readCrawl);

const boards = {};
await Promise.all(Object.entries(found).map(async ([source, slugs]) => {
  const { url, parse } = SOURCES[source];
  const keep = [];
  const count = { answered: 0, jobs: 0, noRegion: 0, pay: 0, noDate: 0 };
  let sample;
  await eachLimit([...slugs.values()], 25, async (slug) => {
    const data = await getJson(url(slug));
    if (!data) return;
    count.answered++;
    const jobs = parse(data, slug);
    if (!jobs.length) return;
    keep.push(slug);
    count.jobs += jobs.length;
    for (const job of jobs) { count.noRegion += !job.remoteRegions.length; count.pay += !!(job.salaryMin || job.salaryMax); count.noDate += !job.postedAt; }
    sample ??= jobs[0];
  });
  boards[source] = keep.sort();
  console.log(source, slugs.size, 'names,', keep.length, 'with remote jobs', count, { ...sample, description: sample?.description?.slice(0, 200) });
}));
if (!Object.values(boards).every((b) => b.length)) throw new Error('A source has no boards: nothing is written.');
writeFileSync(file, `${JSON.stringify(boards, null, 0).replaceAll('","', '",\n"').replaceAll('],"', '],\n"')}\n`);
