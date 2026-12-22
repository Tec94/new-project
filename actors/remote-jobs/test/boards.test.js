import test from 'node:test';
import assert from 'node:assert/strict';
import { SOURCES, makeFilter, regionsOf, toText } from '../src/boards.js';

test('greenhouse: keeps remote jobs only, adds pay and text from the detail call', () => {
  const [job, ...rest] = SOURCES.greenhouse.parse({ jobs: [
    { id: 1, title: 'Engineer ', company_name: 'Acme', location: { name: 'Remote - US' }, first_published: '2026-12-01T10:00:00-05:00', absolute_url: 'https://x/1' },
    { id: 2, title: 'Cook', location: { name: 'Austin, TX' }, absolute_url: 'https://x/2' },
  ] }, 'acme');
  assert.equal(rest.length, 0);
  assert.deepEqual([job.id, job.title, job.company, job.remoteRegions, job.postedAt], ['greenhouse-1', 'Engineer', 'Acme', ['us'], '2026-12-01T15:00:00.000Z']);
  assert.match(SOURCES.greenhouse.detailUrl(job, 'acme'), /\/acme\/jobs\/1\?/);
  const full = SOURCES.greenhouse.addDetail(job, { content: '&lt;p&gt;R&amp;amp;D &amp;lt;3&lt;/p&gt;', departments: [{ name: 'Eng' }], pay_input_ranges: [{ min_cents: 5000, max_cents: 7500, currency_type: 'USD' }] });
  assert.deepEqual([full.description, full.department, full.salaryMin, full.salaryMax, full.salaryPeriod], ['R&D <3', 'Eng', 50, 75, 'hour']);
});

test('lever: hybrid is not remote, country code becomes a region', () => {
  const jobs = SOURCES.lever.parse([
    { id: 'a', text: 'Designer', workplaceType: 'remote', country: 'DE', createdAt: 1796000000000, categories: { location: 'Home', allLocations: ['Home'] }, salaryRange: { min: 60000, max: 80000, currency: 'EUR', interval: 'per-year-salary' }, descriptionPlain: 'Hi', lists: [{ text: 'You', content: '<li>draw</li>' }] },
    { id: 'b', text: 'Cook', workplaceType: 'hybrid', categories: {} },
  ], 'big-co');
  assert.equal(jobs.length, 1);
  assert.deepEqual([jobs[0].company, jobs[0].locations, jobs[0].remoteRegions, jobs[0].salaryPeriod, jobs[0].description], ['Big Co', ['Home'], ['europe'], 'year', 'Hi\n\nYou\ndraw']);
  assert.deepEqual(SOURCES.lever.parse({ ok: false }, 'x'), []);
});

test('ashby: hidden jobs are dropped, workplaceType wins over isRemote', () => {
  const base = { title: 'PM', location: 'Remote', jobUrl: 'https://jobs.ashbyhq.com/x/id1', publishedAt: '2026-12-20T00:00:00Z', employmentType: 'FullTime' };
  const jobs = SOURCES.ashby.parse({ jobs: [
    { ...base, isRemote: true, workplaceType: 'Remote', address: { postalAddress: { addressCountry: 'United States' } }, compensation: { summaryComponents: [{ compensationType: 'Salary', interval: '1 YEAR', currencyCode: 'USD', minValue: 1e5, maxValue: 2e5 }] } },
    { ...base, isRemote: true, workplaceType: 'Hybrid' }, { ...base, isRemote: true, isListed: false },
  ] }, 'x');
  assert.equal(jobs.length, 1);
  assert.deepEqual([jobs[0].id, jobs[0].remoteRegions, jobs[0].employmentType, jobs[0].salaryMax], ['ashby-id1', ['us'], 'Full-Time', 2e5]);
});

test('greenhouse: a title counts as remote only when it is a note', () => {
  const remote = (title) => SOURCES.greenhouse.parse({ jobs: [{ id: 1, title, location: { name: 'Austin, TX' } }] }, 'x').length === 1;
  for (const title of ['Designer (Remote)', 'Designer - Remote', 'Designer, Remote (US)', 'Designer (US, fully remote)']) assert.ok(remote(title), title);
  for (const title of ['Distributed Systems Engineer', 'Remote Sensing Lead', 'Engineer, Remote Sensing']) assert.ok(!remote(title), title);
});

test('regions', () => {
  assert.deepEqual(regionsOf('Remote'), []);
  assert.deepEqual(regionsOf('Remote (Anywhere)'), ['worldwide']);
  assert.deepEqual(regionsOf('Remote - Austin, TX or London'), ['us', 'uk']);
  assert.deepEqual(regionsOf('Remote - Latin America'), ['latam']);
  assert.deepEqual(regionsOf('Remote (U.S.)'), ['us']);
  assert.deepEqual(regionsOf('Remote - TX'), ['us']);
  assert.deepEqual(regionsOf('Berlin, DE'), ['europe']);
  assert.deepEqual(regionsOf('Irvine, CA'), ['us']);
  assert.deepEqual(regionsOf('Remote EMEA'), ['europe', 'mea']);
});

test('filter: whole words, exclusions, region and age', () => {
  const job = { title: 'Senior Java Engineer', remoteRegions: [], postedAt: '2026-12-20T00:00:00Z' };
  const now = Date.parse('2026-12-22T00:00:00Z');
  const ok = (f) => makeFilter({ now, ...f })(job);
  assert.ok(ok({}));
  assert.ok(ok({ keywords: ['java'] }));
  assert.ok(!ok({ keywords: ['jav'] }));
  assert.ok(!ok({ keywords: ['javascript'] }));
  assert.ok(!ok({ excludeKeywords: ['Senior'] }));
  assert.ok(ok({ regions: ['unspecified'] }) && !ok({ regions: ['us'] }));
  assert.ok(ok({ postedWithinDays: 2 }) && !ok({ postedWithinDays: 1 }));
  assert.ok(makeFilter({ keywords: ['c++', '.net'] })({ ...job, title: 'C++ dev' }));
});

test('text survives bad entities', () => assert.equal(toText('a &#99999999; &bogus; b'), 'a &#99999999; &bogus; b'));
