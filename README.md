# The Night Desk

This is the entry for the [make.fun news-image-20261129 bounty](https://make.fun/bounty/news-image-20261129).

The 1024×1024 PNG presents a late-night news desk for 29 November 2026. It
combines a shaded globe with wire arcs and city lights, ten illustrated story
cards, and a compact map with a dateline.

The renderer runs on Node 22 and uses only the standard library, making the
image reproducible anywhere the repository is checked out. It uses the
fixed `mulberry32(20261129)` random seed, a stable drawing sequence, and zlib
to encode the PNG, so repeated runs produce identical bytes. No network access
is needed.

## Run

```sh
node main.ts                                     # writes /output/entry.png
MAKEFUN_OUTPUT_DIR=../outA node main.ts          # writes ../outA/entry.png
```

Set `MAKEFUN_OUTPUT_DIR` to choose another destination. The same command and
seed always produce a byte-identical image.

## Badges

![node](https://img.shields.io/badge/node-22-blue) ![license](https://img.shields.io/badge/license-MIT-green) ![image](https://img.shields.io/badge/entry-1024x1024_PNG-orange)

For more make.fun bounties, see:
[https://make.fun/r/eh9bmgam](https://make.fun/r/eh9bmgam)

## License

MIT — see [LICENSE](LICENSE).
[![make.fun · news-image-20261129](https://make.fun/badge/news-image-20261129.svg)](https://make.fun/bounty/news-image-20261129?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129)
[![rank](https://make.fun/badge/news-image-20261129/lindaayu1200/the-night-desk-29nov/rank.svg)](https://make.fun/bounty/news-image-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129)
[![reward](https://make.fun/badge/news-image-20261129/lindaayu1200/the-night-desk-29nov/reward.svg)](https://make.fun/bounty/news-image-20261129?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129)
