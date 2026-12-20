// Screenshots every page of the site on emulated phones (top, middle and end of
// each page) and prints the layout problems that can be measured: sideways
// overflow, small tap targets, small text, pictures that did not load.
// Usage: node phone-screenshots.mjs [base-url] [output-dir]
import { webkit, chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

// An optional third argument keeps only the phones whose name contains it, e.g. "landscape".
const [baseUrl = 'http://127.0.0.1:8000', outDir = 'phone-screenshots', only = ''] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });

const phones = [
    { name: 'iphone-se', engine: webkit, device: devices['iPhone SE'] },
    { name: 'iphone-15', engine: webkit, device: devices['iPhone 15'] },
    { name: 'pixel-7', engine: chromium, device: devices['Pixel 7'] },
    { name: 'iphone-15-landscape', engine: webkit, device: devices['iPhone 15 landscape'] },
    { name: 'pixel-7-landscape', engine: chromium, device: devices['Pixel 7 landscape'] },
];

const pages = [
    ['home', '/'],
    ['bio', '/bio.html'],
    ['graphics', '/graphics.html'],
    ['album', '/graphics.html#4'],
    ['lightbox', '/graphics.html#4/2'],
    ['painting', '/painting.html'],
    ['misc', '/misc.html'],
];

const measure = () => {
    const visible = el => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    const label = el => (el.getAttribute('title') || el.getAttribute('alt') || el.querySelector('img')?.alt
        || el.textContent.trim().slice(0, 20) || el.className);
    const root = document.documentElement;
    const smallTaps = [...document.querySelectorAll('a, button, .nav-item, [onclick]')].filter(visible)
        .map(el => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width < 44 || r.height < 44)
        .map(({ el, r }) => `${label(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    const smallText = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.textContent.trim() || !visible(node.parentElement)) continue;
        const size = parseFloat(getComputedStyle(node.parentElement).fontSize);
        if (size < 14) smallText.add(`${size}px "${node.textContent.trim().slice(0, 20)}"`);
    }
    const wide = [...document.querySelectorAll('body *')].filter(visible)
        .filter(el => el.getBoundingClientRect().right > root.clientWidth + 1)
        .slice(0, 5).map(el => `${el.tagName}.${el.className}`);
    // Hidden pictures are skipped: a lazy picture that is never shown never loads.
    const brokenImages = [...document.images].filter(img => img.getClientRects().length > 0)
        .filter(img => !img.complete || img.naturalWidth === 0)
        .map(img => decodeURI(img.currentSrc || img.src).split('/').slice(-2).join('/'));
    return {
        brokenImages,
        overflowX: root.scrollWidth - root.clientWidth,
        pageHeight: root.scrollHeight,
        wide,
        smallTaps: smallTaps.slice(0, 12),
        smallText: [...smallText].slice(0, 8),
    };
};

for (const phone of phones.filter(phone => phone.name.includes(only))) {
    const browser = await phone.engine.launch();
    const context = await browser.newContext({ ...phone.device, deviceScaleFactor: 1 });
    for (const [pageName, path] of pages) {
        const page = await context.newPage();
        await page.goto(baseUrl + path, { waitUntil: 'networkidle' }).catch(e => console.log('load:', e.message));
        await page.waitForTimeout(800);
        const file = `${outDir}/${pageName}.${phone.name}`;
        await page.screenshot({ path: `${file}.1-top.png` });
        // Scrolls to the end the way a reader would, so lazy pictures load.
        // The page grows while they load, hence the end is tested on every step.
        const middle = await page.evaluate(() => document.documentElement.scrollHeight / 2);
        for (let step = 0, shotMiddle = false; step < 200; step++) {
            const { y, atEnd } = await page.evaluate(() => {
                window.scrollBy(0, 500);
                return { y: scrollY, atEnd: scrollY + innerHeight >= document.documentElement.scrollHeight - 2 };
            });
            await page.waitForTimeout(120);
            if (!shotMiddle && y >= middle - 500) {
                await page.screenshot({ path: `${file}.2-middle.png` });
                shotMiddle = true;
            }
            if (atEnd) break;
        }
        await page.waitForLoadState('networkidle').catch(() => {});
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${file}.3-end.png` });
        console.log(`${pageName} @ ${phone.name}`, JSON.stringify(await page.evaluate(measure)));
        await page.close();
    }
    await browser.close();
}
