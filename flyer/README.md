# How bumpy is my flight?

Type a route and takeoff time, see how bumpy the flight will be. A static page: the browser does the math.

- `data/build.py`: downloads the few fields we need from NOAA's GFS world forecast (public domain) and writes small maps into `public/data/`. Run it every 6 hours.
- `data/gfs.py`: reads the model and works out the Ellrod turbulence index.
- `public/flight.js`: route, flight time and forecast math. `public/app.js`: the page.
- `clips/make.cjs`: turns `clips/clips.html` into silent vertical clips.
- `public/config.js`: payment link, price, legal notice. Empty until launch.

## Run

    pip install numpy eccodes airportsdata
    python flyer/data/build.py
    npx serve flyer/public
    node --test flyer/test/*.test.js && python flyer/test/test_data.py

## Before anyone pays

1. Set `LIMITS` in `flight.js` from real pilot reports. Today they are textbook values.
2. Fill `config.js`: Stripe payment link and legal notice.
3. The pass lives in the buyer's browser and the payment is not checked. Fine for a 14-day test, not after it.
