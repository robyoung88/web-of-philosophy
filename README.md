# Web of Philosophy

A puzzle game about western philosophy. You get a topic and two philosophers, and
join them through others who answered one another on that topic, in as few leaps as
you can. Judge whether each link **extended** or **refuted** the earlier argument for
bonus points.

- **Easy**: 9 philosophers to choose from, 2–3 leaps.
- **Full**: everyone, 3–5 leaps.

The address bar always holds the current puzzle (`#knowledge-plato-kant-easy`), so
copying the address shares it.

## Star Wars version

`star-wars/` is a self-contained fan version, served at `/star-wars/`: link two
characters across the ages through the people they fought or argued with, and judge
each clash as **blades** or **words**. It covers the films, the shows and KOTOR I and
II (light side). Its data is in `star-wars/js/characters.js` and
`star-wars/js/relations.js`. Unofficial, and not affiliated with Lucasfilm or Disney.

## Run it

There is no build step and there are no dependencies.

    npm start      # http://localhost:8000 (needs Python 3)
    npm test       # checks the data and the scoring (needs Node 22+)

It uses JavaScript modules, so opening `index.html` straight from disk will not work.

## Deploy to GitHub Pages

1. Push this folder to a GitHub repository, on `main`.
2. In the repository, go to Settings → Pages and set Source to **GitHub Actions**.
3. Push again, or re-run the "Deploy" workflow. It runs the tests, then publishes.

## Edit the web

- `js/philosophers.js`: names, dates and one-line descriptions.
- `js/relations.js`: the threads, by topic. Each is
  `[who responded, to whom, '+' extended or '-' refuted, the argument]`.

Run `npm test` after editing. It catches unknown names, duplicate pairs, impossible
dates and anyone cut off from the rest of a topic's web.

The threads are a curated simplification. Philosophers often extended and refuted the
same person at once, and each thread picks the relationship that matters most for its
topic. A missing thread means it is not in the data, not that no such argument exists.

Set in Libre Caslon (SIL Open Font License, `fonts/OFL.txt`). The look borrows from
Oliver Byrne's 1847 edition of Euclid.
