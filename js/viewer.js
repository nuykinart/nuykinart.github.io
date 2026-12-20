/**
 * Full-screen picture viewer built on PhotoSwipe (loaded from the CDN before
 * this script): swipe between pictures, pinch to zoom, drag down to close.
 *
 *   openViewer({ items, index, onChange, onClose })
 *     items    [{ src, thumb, width, height, title, subtitle }]
 *     index    which item to show first
 *     onChange called with the index of the picture now shown
 *     onClose  called when the reader closes the viewer
 *   closeViewer()  closes it from code; onClose is not called
 *
 * Links marked with data-viewer="<group>" open in the viewer on their own:
 * href is the picture, the <img> inside is the thumbnail, and data-width,
 * data-height and data-title describe it.
 */
(function () {
    let current = null;

    // PhotoSwipe lays a picture out before it loads, so it needs the size in
    // advance. An item without one is measured from its thumbnail.
    function measure(item) {
        if (item.width && item.height) return Promise.resolve();
        return new Promise(resolve => {
            const img = new Image();
            img.onload = () => {
                const scale = 1600 / Math.max(img.naturalWidth, img.naturalHeight);
                item.width = Math.round(img.naturalWidth * scale);
                item.height = Math.round(img.naturalHeight * scale);
                resolve();
            };
            img.onerror = () => {
                item.width = 1600;
                item.height = 1200;
                resolve();
            };
            img.src = item.thumb || item.src;
        });
    }

    window.openViewer = async function ({ items, index = 0, onChange, onClose }) {
        if (typeof PhotoSwipe === 'undefined') return;
        window.closeViewer();
        await Promise.all(items.map(measure));

        const pswp = new PhotoSwipe({
            dataSource: items.map(item => ({
                src: item.src,
                msrc: item.thumb,
                width: item.width,
                height: item.height,
                alt: item.title || ''
            })),
            index,
            bgOpacity: 0.96,
            // Room for the caption under the picture
            paddingFn: () => ({ top: 12, bottom: 76, left: 0, right: 0 })
        });
        const viewer = { pswp, silent: false };
        current = viewer;

        pswp.on('uiRegister', () => {
            pswp.ui.registerElement({
                name: 'caption',
                order: 9,
                isButton: false,
                appendTo: 'root',
                onInit: element => {
                    const show = () => {
                        const item = items[pswp.currIndex] || {};
                        element.textContent = '';
                        if (item.title) {
                            const title = document.createElement('div');
                            title.className = 'pswp__caption-title';
                            title.textContent = item.title;
                            element.appendChild(title);
                        }
                        if (item.subtitle) {
                            const subtitle = document.createElement('div');
                            // Subtitles come from the site's own data files and contain <br>
                            subtitle.innerHTML = item.subtitle;
                            element.appendChild(subtitle);
                        }
                    };
                    pswp.on('change', show);
                    show();
                }
            });
        });
        pswp.on('change', () => onChange && onChange(pswp.currIndex));
        pswp.on('close', () => {
            if (current === viewer) current = null;
            if (!viewer.silent && onClose) onClose();
        });
        pswp.init();
    };

    window.closeViewer = function () {
        if (!current) return;
        current.silent = true;
        current.pswp.close();
        current = null;
    };

    document.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll('a[data-viewer]').forEach(link => {
            link.addEventListener('click', event => {
                event.preventDefault();
                const group = [...document.querySelectorAll(`a[data-viewer="${link.dataset.viewer}"]`)];
                window.openViewer({
                    items: group.map(a => ({
                        src: a.href,
                        thumb: a.querySelector('img')?.src,
                        width: Number(a.dataset.width),
                        height: Number(a.dataset.height),
                        title: a.dataset.title
                    })),
                    index: group.indexOf(link)
                });
            });
        });
    });
})();
