# VoltX

A browser racing manager for small electric single-seaters on tight street circuits. Read `CLAUDE.md` for the game and `docs/DIVISION_OF_WORK.md` for who may edit what.

Needs Node 22 or newer.

```sh
npm install
npm run dev        # http://localhost:5173
```

`?seed=12&laps=3` picks another race, and the menu or `?track=tempelhof` another track. The same seed always gives the same race.

| Command | What it does |
|---|---|
| `npm run typecheck` | Types |
| `npm test` | Tests |
| `npm run drama` | Races 200 seeds at Monaco (about half an hour) and checks them against the targets of milestone 1 |
| `npm run cars` | Writes the car models in `assets/cars/` again, after a change to their code |
| `npm run build` | The page, into `dist/` |
