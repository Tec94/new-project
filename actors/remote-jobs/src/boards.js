// Reads the public job boards that employers publish through Greenhouse, Lever and Ashby.
const REMOTE = /\b(remote|anywhere|work from home|wfh|distributed)\b/i;

const REGIONS = [
  ['worldwide', /\b(worldwide|anywhere|global(ly)?)\b/i],
  ['us', /\b(usa?|u\.s\.a?\.?|united states|america(?! latina)|alabama|alaska|arizona|california|colorado|florida|illinois|massachusetts|michigan|new york|north carolina|ohio|oregon|pennsylvania|texas|utah|virginia|washington|san francisco|nyc|chicago|boston|seattle|austin|denver|atlanta|los angeles)\b/i],
  ['us', /, (A[KLRZ]|C[AOT]|D[CE]|FL|GA|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b/],
  ['canada', /\b(canada|toronto|vancouver|montreal|ontario|quebec|british columbia|alberta)\b/i],
  ['uk', /\b(uk|u\.k\.|united kingdom|england|scotland|wales|london|gb)\b/i],
  ['europe', /\b(europe|eu|emea|eea|germany|deutschland|berlin|munich|france|paris|spain|madrid|barcelona|portugal|lisbon|italy|netherlands|amsterdam|belgium|ireland|dublin|poland|warsaw|sweden|stockholm|denmark|norway|finland|austria|switzerland|czech(ia)?|romania|bulgaria|greece|hungary|estonia|latvia|lithuania|croatia|serbia|ukraine|cyprus|slovakia|slovenia)\b/i],
  ['latam', /\b(latam|latin america|south america|brazil|brasil|mexico|argentina|colombia|chile|peru|uruguay|costa rica)\b/i],
  ['apac', /\b(apac|asia|india|bangalore|bengaluru|singapore|japan|tokyo|korea|australia|sydney|melbourne|new zealand|philippines|indonesia|vietnam|malaysia|thailand|taiwan|hong kong|china)\b/i],
];
export const regionsOf = (text) => [...new Set(REGIONS.filter(([, re]) => re.test(text)).map(([name]) => name))];

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => {
  const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : null;
  if (code !== null) return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  return entities[name.toLowerCase()] ?? all;
});
// Greenhouse sends HTML that is itself escaped, so it is decoded once before and once after the tags go.
export const toText = (html) => decode(decode(html ?? '')
  .replace(/<(br|\/p|\/li|\/h\d|\/div|\/ul)[^>]*>/gi, '\n').replace(/<[^>]*>/g, ''))
  .replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();

const iso = (value) => { const d = new Date(value ?? NaN); return Number.isNaN(+d) ? null : d.toISOString(); };
const pay = (min, max, currency, period) => ((min || max)
  ? { salaryMin: min || null, salaryMax: max || null, salaryCurrency: currency ?? null, salaryPeriod: period }
  : { salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null });
const period = (interval) => /(year|month|week|day|hour)/i.exec(interval ?? '')?.[1].toLowerCase() ?? null;
const titleCase = (slug) => decodeURIComponent(slug).replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());

const row = (job) => {
  const locations = [...new Set(job.locations.filter(Boolean).map((l) => l.trim()))];
  const { locations: _, countries = [], ...rest } = job;
  return { ...rest, locations, remoteRegions: regionsOf([...locations, ...countries.filter(Boolean)].join(' | ')) };
};

export const SOURCES = {
  greenhouse: {
    url: (slug) => `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`,
    parse: (data, slug) => (data.jobs ?? []).filter((j) => REMOTE.test(`${j.location?.name} ${j.title}`)).map((j) => row({
      id: `greenhouse-${j.id}`, title: j.title.trim(), company: j.company_name ?? titleCase(slug),
      locations: [j.location?.name], department: null, employmentType: null,
      ...pay(), postedAt: iso(j.first_published ?? j.updated_at), url: j.absolute_url, applyUrl: j.absolute_url,
      source: 'greenhouse', description: null,
    })),
    // The list has no description or pay, so they are read only for jobs that are delivered.
    detailUrl: (job, slug) => `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${job.id.split('-')[1]}?pay_transparency=true`,
    addDetail: (job, d) => {
      const range = d.pay_input_ranges?.[0];
      const max = range?.max_cents / 100;
      // The unit is not given: nobody earns 1,000 or more an hour, and no yearly pay is lower than that.
      return {
        ...job, description: toText(d.content), department: d.departments?.[0]?.name ?? null,
        ...(range ? pay(range.min_cents / 100, max, range.currency_type, max < 1000 ? 'hour' : 'year') : {}),
      };
    },
  },
  lever: {
    url: (slug) => `https://api.lever.co/v0/postings/${slug}?mode=json`,
    parse: (data, slug) => (Array.isArray(data) ? data : []).filter((j) => j.workplaceType === 'remote').map((j) => row({
      id: `lever-${j.id}`, title: j.text.trim(), company: titleCase(slug),
      locations: [j.categories?.location, ...(j.categories?.allLocations ?? [])], countries: [countryName(j.country)],
      department: j.categories?.department ?? j.categories?.team ?? null, employmentType: j.categories?.commitment ?? null,
      ...pay(j.salaryRange?.min, j.salaryRange?.max, j.salaryRange?.currency, period(j.salaryRange?.interval)),
      postedAt: iso(j.createdAt), url: j.hostedUrl, applyUrl: j.applyUrl, source: 'lever',
      description: [j.descriptionPlain, ...(j.lists ?? []).map((l) => `${l.text}\n${toText(l.content)}`), j.additionalPlain].filter(Boolean).join('\n\n').trim(),
    })),
  },
  ashby: {
    url: (slug) => `https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`,
    parse: (data, slug) => (data.jobs ?? []).filter((j) => j.isListed !== false && (j.workplaceType ? j.workplaceType === 'Remote' : j.isRemote)).map((j) => {
      const salary = j.compensation?.summaryComponents?.find((c) => c.compensationType === 'Salary');
      return row({
        id: `ashby-${j.id ?? j.jobUrl.split('/').pop()}`, title: j.title.trim(), company: titleCase(slug),
        locations: [j.location, ...(j.secondaryLocations ?? []).map((l) => l.location)],
        countries: [j.address, ...(j.secondaryLocations ?? []).map((l) => l.address)].map((a) => (a?.postalAddress ?? a)?.addressCountry),
        department: j.department ?? null, employmentType: j.employmentType?.replace(/(?<=[a-z])(?=[A-Z])/g, '-') ?? null,
        ...pay(salary?.minValue, salary?.maxValue, salary?.currencyCode, period(salary?.interval)),
        postedAt: iso(j.publishedAt), url: j.jobUrl, applyUrl: j.applyUrl, source: 'ashby', description: (j.descriptionPlain ?? '').trim(),
      });
    }),
  },
};

const names = new Intl.DisplayNames(['en'], { type: 'region' });
function countryName(code) { return /^[A-Z]{2}$/.test(code ?? '') ? names.of(code) : null; }

const words = (list) => (list ?? []).map((w) => w.trim().toLowerCase()).filter(Boolean);
export function makeFilter({ keywords, excludeKeywords, regions, postedWithinDays, now = Date.now() }) {
  const wanted = words(keywords);
  const banned = words(excludeKeywords);
  const has = (title, list) => list.some((w) => new RegExp(`(?<![a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`).test(title));
  return (job) => {
    const title = job.title.toLowerCase();
    return (!wanted.length || has(title, wanted)) && !has(title, banned)
      && (!regions?.length || regions.some((r) => (r === 'unspecified' ? !job.remoteRegions.length : job.remoteRegions.includes(r))))
      && (!postedWithinDays || (job.postedAt && now - Date.parse(job.postedAt) <= postedWithinDays * 864e5));
  };
}

export async function getJson(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { accept: 'application/json' } });
      if (res.ok) return await res.json();
      await res.body?.cancel();
      if (res.status === 404 || i === tries) return null;
    } catch { if (i === tries) return null; }
    await new Promise((r) => { setTimeout(r, 1000 * i ** 2); });
  }
}

export async function eachLimit(items, limit, work) {
  const queue = items[Symbol.iterator]();
  await Promise.all(Array.from({ length: limit }, async () => { for (const item of queue) await work(item); }));
}
