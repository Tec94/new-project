# Remote Jobs from Employer Career Pages

Get remote jobs straight from the employers' own job boards on **Greenhouse, Lever and Ashby**. The boards are read live when you run it, so you do not get old copies from a job site.

In December 2026 it covered **about 4,500 employers with about 54,000 open remote jobs**.

- **Real apply links.** Each job links to the employer's own page.
- **Remote only.** Lever and Ashby mark each job as remote or hybrid, and hybrid jobs are left out. Greenhouse has no such mark, so the location must say remote, or the title must have a note such as "(Remote)".
- **Regions.** See where the person may live: US, Canada, UK, Europe, Latin America, Middle East and Africa, Asia-Pacific or worldwide.
- **Pay when the employer gives it.** As numbers, with currency and period.
- **No login, no cookies, no proxies.**

## What you can do with it

- Fill a remote job board or a newsletter.
- Send new jobs for your search to Slack, email or a sheet each day.
- Find companies that hire remotely for a role, as sales leads for recruiting or tools.
- Give an AI agent live jobs to match with a CV.

## Input

| Field | What it does |
|---|---|
| `keywords` | Keep jobs with one of these words in the title. Empty = all. |
| `excludeKeywords` | Drop jobs with one of these words in the title. |
| `regions` | `worldwide`, `us`, `canada`, `uk`, `europe`, `latam`, `mea`, `apac`, `unspecified` |
| `postedWithinDays` | Only jobs from this many last days. |
| `maxItems` | Stop at this number of jobs. This is also your cost limit. |
| `includeDescription` | Full description as plain text. On by default. |

```json
{ "keywords": ["product designer", "ux"], "regions": ["europe", "worldwide"], "postedWithinDays": 7, "maxItems": 200 }
```

## Output

```json
{
  "id": "ashby-6f1b7f0e-0000-0000-0000-000000000000",
  "title": "Senior Product Designer",
  "company": "Example Co",
  "locations": ["Remote (Europe)"],
  "remoteRegions": ["europe"],
  "department": "Design",
  "employmentType": "Full-Time",
  "salaryMin": 70000, "salaryMax": 90000, "salaryCurrency": "EUR", "salaryPeriod": "year",
  "postedAt": "2026-12-18T09:00:00.000Z",
  "url": "https://jobs.ashbyhq.com/example/…",
  "applyUrl": "https://jobs.ashbyhq.com/example/…/application",
  "source": "ashby",
  "description": "…"
}
```

This example is made up. Run it with a small `maxItems` to see real ones.

## Only new jobs each day

Make a [schedule](https://docs.apify.com/platform/schedules) that runs once a day with `postedWithinDays: 1`. A job keeps the same `id` in every run, so you can also skip the ids that you already have.

## Price

You pay per job in the results, and one cent per start. There is no monthly fee. A run without results costs only the start.

## Good to know

- It covers employers in its list of boards, not every company. Tell us in the **Issues** tab if one is missing, and we add it.
- `remoteRegions` is read from the text that the employer wrote. If that is only "Remote", the list is empty. Choose `unspecified` to get those jobs too.
- Lever and Ashby do not give the company name, so it is made from the address of the board ("big-co" becomes "Big Co").
- Many employers do not give pay. Those fields are then `null`.
- Boards are read in a random order, so two small runs can return different jobs.
- A search with few matches reads all boards, which takes a few minutes.

## Is this allowed?

It reads only the public job board addresses that Greenhouse, Lever and Ashby offer so that jobs can be shown elsewhere. It collects job ads, no personal profiles. Descriptions belong to the employers, so check your own use, for example before you publish full texts.
