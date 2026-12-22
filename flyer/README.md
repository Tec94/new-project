# How bumpy is my flight?

Type a route and takeoff time, see how bumpy the flight will be. A static page: the browser does the math.

- `data/build.py`: downloads the few fields we need from NOAA's GFS world forecast (public domain) and writes small maps into `public/data/`. Run it every 6 hours.
- `data/gfs.py`: reads the model and works out how rough the air is.
- `public/flight.js`: route, flight time and forecast math. `public/app.js`: the page.
- `clips/make.cjs`: turns `clips/clips.html` into silent vertical clips.
- `public/config.js`: payment link, price, legal notice. Empty until launch.

## Run

    pip install numpy eccodes airportsdata
    python flyer/data/build.py
    npx serve flyer/public
    node --test flyer/test/*.test.js && python flyer/test/test_data.py

## Publish

    python flyer/data/build.py
    npx wrangler deploy -c flyer/wrangler.jsonc

The maps reach 5 days ahead, so an old copy stops giving forecasts.

## How good is the score?

`data/study.py` learns from 13,064 US pilot reports (12 to 22 December 2026) and is checked on 10,300 from other days:

| | 6 h ahead | 48 h ahead |
|---|---|---|
| Rough report scores higher than a smooth one | 76% | 72% |
| Moderate reports flagged "bumps possible" or worse | 71% | 64% |
| Severe reports flagged | 82% | 75% |
| Smooth reports flagged by mistake | 33% | 33% |

So the page says "likely", never "exactly". Only US winter days were checked.

## Before anyone pays

1. Fill `config.js`: Stripe payment link and legal notice.
2. The pass lives in the buyer's browser and the payment is not checked. Fine for a 14-day test, not after it.
