# Stopline brand assets

Production-ready identity assets for Stopline. The master usage rules, palette, voice, accessibility guidance, and rollout notes live in `docs/brand/FLEETVERA_BRAND_GUIDE.md`.

## Included

- `logo/`: horizontal, reversed, icon, and wordmark SVG masters
- `icons/`: favicon, Apple touch icon, and 192/512 px PWA icons
- `og-image.png`: 1200 × 630 social sharing card
- `twitter-card.png`: 1200 × 630 social sharing card

Use `logo-horizontal.svg` on light surfaces and `logo-horizontal-dark.svg` on evergreen or dark surfaces. Use the icon at compact sizes. Always use the accessible name “Stopline”.

Regenerate the raster files after changing an SVG master (needs `rsvg-convert` and ImageMagick):

```sh
cd public/brand
for s in 16 32 48; do rsvg-convert -w $s -h $s logo/logo-icon.svg -o icons/favicon-$s.png; done
rsvg-convert -w 180 -h 180 logo/logo-icon.svg -o icons/apple-touch-icon.png
for s in 192 512; do rsvg-convert -w $s -h $s logo/logo-icon.svg -o icons/icon-$s.png; done
cp icons/icon-512.png icons/favicon.png
convert icons/favicon-16.png icons/favicon-32.png icons/favicon-48.png icons/favicon.ico
rsvg-convert -w 1200 -h 630 social-card.svg -o og-image.png && cp og-image.png twitter-card.png
```
