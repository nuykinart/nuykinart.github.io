# nuykin.art

Мемориальный сайт художника Нуйкина Владимира Дмитриевича (1956–2024).

Static site hosted on GitHub Pages (`.nojekyll` — files are served as-is, no build step).
Artwork images are hosted separately at `https://media.nuykin.art/` (see `baseUrl` in
`js/gallery-data.js`); only site assets (pictograms, collage images) live in this repo.

## Structure

```
index.html          Landing page (collage of hand-drawn links)
bio.html            Biography (collage layout)
graphics.html       Graphics gallery — albums with tag filters and a full-screen viewer.
                    The most developed page; use it as the model for painting.html.
painting.html       Painting: an "in progress" notice for now, to be rebuilt like graphics
misc.html           "Всякое": the story "Утро Золотого Века" with scans of its manuscript

css/
  styles.css        Base styles + collage layout (.image-container, .image-wrapper)
  animation.css     Page-transition fade and the "chaos" click animation
  gallery.css       Shared gallery styles: grid, cards, bottom nav
  graphics.css      graphics.html specifics: header with nav icons, album cards

js/
  collage.js        Collage pages: proportional scaling + blue hover tint
  animation.js      Page transitions and the title "chaos" animation
  gallery-data.js   Declares galleryConfig/galleryData/albumsData globals
  albums/*.js       One file per album; each pushes into albumsData/galleryData
  gallery-engine.js Renders albums/images, tag filters, hash-based URLs (#album/N),
                    keeps the viewer and browser history in sync
  viewer.js         Full-screen picture viewer on PhotoSwipe (swipe, pinch to zoom);
                    used by the graphics albums and the manuscript scans on misc.html
```

## Run locally

Any static file server works, e.g.:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Or with Jekyll (matches GitHub Pages tooling):

```bash
gem install jekyll bundler
bundle install
bundle exec jekyll serve
```

## Check the layout on phones

`tools/phone-screenshots.mjs` opens every page on five emulated phones
(iPhone SE and iPhone 15 on the Safari engine, Pixel 7 on Chrome, and the
last two turned sideways), saves
screenshots of the top, middle and end of each page, and prints what it can
measure: sideways overflow, tap targets under 44px, text under 14px and
pictures that did not load. It needs Node.js and Playwright, installed once:

```bash
cd tools && npm install --no-save playwright && npx playwright install webkit chromium
```

With the site served locally (see above):

```bash
node tools/phone-screenshots.mjs http://localhost:8000 phone-screenshots
```

## Adding an album to graphics

1. Upload originals to the media host under `<albumId>/`, and 1200px thumbnails
   under `<albumId>/thumbs/` (same file names). To generate thumbnails and list
   files by shot date:

   ```shell
   mogrify -path ./thumbs -resize 1200x1200 -quality 82 -format jpg ./*.jpg
   exiftool -T -CreateDate -FileName . | sort -k1 | awk -F'\t' '{print $2}'
   ```

   The viewer needs the pixel size of each original before it loads. To list
   width, height and file name:

   ```shell
   exiftool -T -ImageWidth -ImageHeight -FileName .
   ```

2. Create `js/albums/<albumId>.js` following the existing files: one
   `albumsData.push({id, title, cover})` plus `galleryData.push(...)` with
   `{file, width, height, title, subtitle, tags}` per image. `file` starts with
   `<albumId>/`; that prefix is what groups images into the album. `width` and
   `height` are those of the original; without them the viewer measures the
   thumbnail first, which is slower.

3. Add `<script src="/js/albums/<albumId>.js"></script>` to `graphics.html`
   (before `gallery-engine.js`).
