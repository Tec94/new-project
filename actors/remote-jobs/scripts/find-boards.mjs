// Finds employers' job boards in the public Common Crawl index and keeps those with a remote job now.
// Run it where the network is open: node scripts/find-boards.mjs   (the "remote jobs boards" workflow does this)
import { readFileSync, writeFileSync } from 'node:fs';
import { SOURCES, eachLimit, getJson } from '../src/boards.js';

const file = new URL('../boards.json', import.meta.url);
const HOSTS = [['greenhouse', 'boards.greenhouse.io'], ['greenhouse', 'job-boards.greenhouse.io'], ['lever', 'jobs.lever.co'], ['ashby', 'jobs.ashbyhq.com']];
const found = { greenhouse: new Map(), lever: new Map(), ashby: new Map() };
const add = (source, slug) => { if (/^[\w.%&+-]{2,80}$/.test(slug ?? '') && !/^(embed|robots\.txt|favicon\.ico|sitemap.*|api|static|_next|assets)$/i.test(slug)) found[source].set(slug.toLowerCase(), slug); };

try { for (const [source, slugs] of Object.entries(JSON.parse(readFileSync(file)))) for (const slug of slugs) add(source, slug); } catch { /* first run */ }

async function lines(url) {
  for (let i = 1; i <= 6; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (res.ok) return (await res.text()).split('\n').filter(Boolean);
      await res.body?.cancel();
      if (res.status === 404) return [];
    } catch { /* the index is often busy */ }
    await new Promise((r) => { setTimeout(r, 5000 * i); });
  }
  console.log('gave up:', url);
  return [];
}

const crawls = (await getJson('https://index.commoncrawl.org/collinfo.json', 6)).slice(0, 3);
for (const crawl of crawls) {
  for (const [source, host] of HOSTS) {
    const base = `${crawl['cdx-api']}?url=${host}/*&output=json&fl=url`;
    const pages = JSON.parse((await lines(`${base}&showNumPages=true`))[0] ?? '{"pages":0}').pages;
    for (let page = 0; page < pages; page++) {
      for (const line of await lines(`${base}&page=${page}`)) {
        const url = new URL(JSON.parse(line).url);
        add(source, url.searchParams.get('for') ?? url.pathname.split('/')[1]);
      }
    }
    console.log(crawl.id, host, `${pages} pages,`, found[source].size, source, 'names so far');
  }
}

const boards = {};
for (const [source, slugs] of Object.entries(found)) {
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
}
if (!Object.values(boards).every((b) => b.length)) throw new Error('A source has no boards: nothing is written.');
writeFileSync(file, `${JSON.stringify(boards, null, 0).replaceAll('","', '",\n"').replaceAll('],"', '],\n"')}\n`);
