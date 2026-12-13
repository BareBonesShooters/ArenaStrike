# Add reward codes

Open `js/01-core.js` in the GitHub repository (https://github.com/BareBonesShooters/ArenaStrike, branch `main`) and click the pencil to edit it. The code list is at the very top, under **EDIT REWARD CODES HERE**.

```js
const REDEEM_CODES = {
  "DEV": { items: ["s_dev", "p_dev"] },
  "IMMORTAL": { items: ["bp_p9"] },
  // "GIFT": { items: ["s_dev", "p_dev"], coins: 1000 },
};
```

`DEV` and `IMMORTAL` are already enabled. Lines beginning with `//` are disabled examples. To enable `GIFT`, remove the two slashes from its line. You can change its name and its coins or items, or add more lines like these:

```js
const REDEEM_CODES = {
  "DEV": { items: ["s_dev", "p_dev"] },
  "IMMORTAL": { items: ["bp_p9"] },
  "WELCOME": { coins: 5000 },
  "SPECIAL": { items: ["s_dev", "p_dev"], coins: 1000 },
};
```

Click **Commit changes**. Wait for the **Deploy game** workflow to turn green (see below), then refresh the game. Players enter the code on the **Redeem codes** screen.

| Reward | Entry to copy |
| --- | --- |
| Coins | `"MYCODE": { coins: 5000 },` |
| Dev weapon skin | `"MYCODE": { items: ["s_dev"] },` |
| Dev outfit | `"MYCODE": { items: ["p_dev"] },` |
| Both plus coins | `"MYCODE": { items: ["s_dev", "p_dev"], coins: 1000 },` |

Keep a comma after each entry. Use each code name once; case and surrounding spaces do not matter. Names can use 1–64 letters, numbers, hyphens or underscores, starting with a letter or number. Other existing game item IDs work in `items` too. New skin designs still need to be added to the game first.

To disable a code, delete its line or put `//` at the start of the line. Already earned rewards remain. Each code is once per browser save, including claims from the previous versions. Use a new code name to give previous claimants another reward.

The list is visible in the game's source. Use game-only reward codes. With Supabase configured, developer modes require a developer account role or a one-use invitation from an owner. Reward codes do not grant developer permissions. See SETUP-ACCOUNTS.md.

## Deploying a code change

A commit to `main` runs `.github/workflows/deploy-pages.yml` ("Deploy game"). It needs no secret. It builds the site with `tools/build-site.mjs --minify`, runs `npm run check` (syntax of every JS file, the tests and more) and plays every mode in a headless browser, and only then publishes to GitHub Pages. If the run goes red and you only edited codes, look for a missing comma, quote or brace in the list. GitHub Pages must use **GitHub Actions** as its source (select that setting once under Settings > Pages).

The old `js/reward-codes.js` file is ignored by the game, so leaving it or its script tag in place is harmless. The old `GAME_CODES` secret is no longer read. There is no need to delete either.

For local checks: `npm test` runs all tests, and `npm run check` runs what the deploy runs first. To try what the deploy publishes, run `node tools/build-site.mjs --out _site --sha $(git rev-parse HEAD) --minify && npm run smoke -- --dir _site`. Codes work on HTTPS sites such as GitHub Pages and on localhost. Hashed saved claim IDs remain compatible with the previous version.
