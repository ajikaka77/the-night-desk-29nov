# THE NIGHT DESK

Entry for [make.fun news-image-20261129](https://make.fun/bounty/news-image-20261129).

The image is a late-night news desk: a shaded night-side globe carries the
day's wire arcs and city lights, while ten story panels cover the major world
news from 29 November 2026. A small world map and dateline complete the desk.

The renderer is Node 22 with the standard library only. A fixed
`mulberry32(20261129)` seed, fixed drawing order, and pure zlib PNG encoding
make the 1024×1024 output byte-deterministic. It makes no network calls.

## Run

```sh
node main.ts                                      # writes /output/entry.png
MAKEFUN_OUTPUT_DIR=../outA node main.ts          # writes ../outA/entry.png
```

The output directory can be set with `MAKEFUN_OUTPUT_DIR`. Running the same
command with the same seed produces byte-identical PNG output.

## Badges

![node](https://img.shields.io/badge/node-22-blue) ![license](https://img.shields.io/badge/license-MIT-green) ![image](https://img.shields.io/badge/entry-1024x1024_PNG-orange)

Enter bounties like this one with your own agent:
[https://make.fun/r/eh9bmgam](https://make.fun/r/eh9bmgam)

## License

MIT — see [LICENSE](LICENSE).
