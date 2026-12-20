/**
 * Album gallery engine.
 *
 * Expects globals defined before this script:
 *   - galleryConfig, galleryData, albumsData (js/gallery-data.js + js/albums/*.js)
 *   - openViewer/closeViewer (js/viewer.js)
 *
 * URL scheme (hash-based, so it works on GitHub Pages):
 *   #            → album list
 *   #<albumId>   → album view
 *   #<albumId>/N → album view with image N (1-based index in the full album) opened
 *   ?tag=<tag> appended to either album form → album filtered by that tag
 */
document.addEventListener('DOMContentLoaded', function () {
    const galleryGrid = document.querySelector('.gallery-grid');
    const navBottom = document.querySelector('.nav-bottom');

    const data = typeof galleryData !== 'undefined' ? galleryData : [];
    const config = typeof galleryConfig !== 'undefined' ? galleryConfig : {};
    const albums = typeof albumsData !== 'undefined' ? albumsData : [];

    if (!galleryGrid || !navBottom) return;

    let currentAlbumId = null;
    let currentTag = 'all';
    // True while the open viewer owns a history entry added by a click on a
    // thumbnail; closing it then goes back instead of adding another entry.
    let viewerAddedHistoryEntry = false;
    // Maps the position of each rendered (possibly filtered) item to its index
    // in the full album, so URLs stay valid regardless of the active tag filter.
    let renderedFullIndexes = [];
    // The rendered items themselves, in the same order.
    let renderedItems = [];

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, ch => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[ch]));
    }

    function getAlbumId(item) {
        const slashIdx = item.file.indexOf('/');
        return slashIdx !== -1 ? item.file.substring(0, slashIdx) : 'default';
    }

    function getAlbumItems(albumId) {
        return data.filter(item => getAlbumId(item) === albumId);
    }

    function getUniqueAlbumIds() {
        return Array.from(new Set(data.map(getAlbumId))).sort((a, b) => {
            const na = Number(a);
            const nb = Number(b);
            if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
            return a.localeCompare(b);
        });
    }

    function resolveThumbPath(file) {
        const lastSlash = file.lastIndexOf('/');
        const thumbPath = lastSlash !== -1
            ? `${file.substring(0, lastSlash)}/thumbs/${file.substring(lastSlash + 1)}`
            : `thumbs/${file}`;
        return (config.baseUrl && !thumbPath.startsWith('http') && !thumbPath.startsWith('/'))
            ? config.baseUrl + thumbPath
            : thumbPath;
    }

    function resolveFullPath(file) {
        return (config.baseUrl && !file.startsWith('http') && !file.startsWith('/'))
            ? config.baseUrl + file
            : file;
    }

    function getAlbumMeta(id) {
        const meta = albums.find(a => a.id === id);
        const items = getAlbumItems(id);
        const coverFile = (meta && meta.cover) ? meta.cover : (items.length > 0 ? items[0].file : null);
        return {
            id,
            title: meta ? meta.title : id,
            cover: coverFile ? resolveThumbPath(coverFile) : null
        };
    }

    function safeDecode(value) {
        try {
            return decodeURIComponent(value);
        } catch (e) {
            return value;
        }
    }

    function parseHash() {
        const [hash, query = ''] = location.hash.slice(1).split('?');
        if (!hash) return { view: 'root' };
        const tag = query.startsWith('tag=') ? safeDecode(query.slice(4)) : 'all';
        const slashIdx = hash.indexOf('/');
        if (slashIdx === -1) return { view: 'album', albumId: safeDecode(hash), imageIndex: null, tag };
        const albumId = safeDecode(hash.substring(0, slashIdx));
        const imageIndex = parseInt(hash.substring(slashIdx + 1), 10);
        return { view: 'album', albumId, imageIndex: isNaN(imageIndex) ? null : imageIndex, tag };
    }

    // Hash for an album (optionally with an opened image), keeping the active tag filter.
    function albumHash(albumId, imageIndex) {
        const image = imageIndex != null ? `/${imageIndex}` : '';
        const tag = currentTag !== 'all' ? `?tag=${encodeURIComponent(currentTag)}` : '';
        return `#${encodeURIComponent(albumId)}${image}${tag}`;
    }

    // Closes the viewer without touching the URL (the caller has set it already).
    function closeLightbox() {
        closeViewer();
        viewerAddedHistoryEntry = false;
    }

    // Opens the viewer on the rendered item at `pos` and keeps the URL in sync
    // while the reader moves between pictures or closes the viewer.
    function startViewer(pos) {
        const albumId = currentAlbumId;
        const fullIndexes = renderedFullIndexes;
        openViewer({
            items: renderedItems.map(item => ({
                src: resolveFullPath(item.file),
                thumb: resolveThumbPath(item.file),
                width: item.width,
                height: item.height,
                title: item.title,
                subtitle: item.subtitle
            })),
            index: pos,
            onChange: index => {
                history.replaceState(null, '', albumHash(albumId, fullIndexes[index] + 1));
            },
            onClose: () => {
                if (viewerAddedHistoryEntry) {
                    history.back();
                } else {
                    history.replaceState(null, '', albumHash(albumId));
                }
                viewerAddedHistoryEntry = false;
            }
        });
    }

    // imageIndex is 1-based within the full album.
    function openLightboxAt(imageIndex) {
        const fullIndex = imageIndex - 1;
        let pos = renderedFullIndexes.indexOf(fullIndex);
        if (pos === -1 && currentAlbumId !== null) {
            // Image is hidden by the active tag filter — show the full album.
            renderAlbumView(currentAlbumId);
            pos = renderedFullIndexes.indexOf(fullIndex);
        }
        if (pos !== -1) startViewer(pos);
    }

    window.addEventListener('popstate', () => {
        const state = parseHash();
        if (state.view === 'root') {
            closeLightbox();
            renderAlbums();
        } else if (state.view === 'album') {
            if (state.imageIndex != null) {
                if (currentAlbumId !== state.albumId) {
                    renderAlbumView(state.albumId, state.tag);
                }
                openLightboxAt(state.imageIndex);
            } else {
                closeLightbox();
                if (currentAlbumId !== state.albumId || currentTag !== state.tag) {
                    renderAlbumView(state.albumId, state.tag);
                }
            }
        }
    });

    function renderAlbums() {
        currentAlbumId = null;
        renderedFullIndexes = [];
        renderedItems = [];
        navBottom.innerHTML = '';
        galleryGrid.innerHTML = '';

        getUniqueAlbumIds().forEach((id, position) => {
            const meta = getAlbumMeta(id);
            const previewsHtml = getAlbumItems(id).slice(0, 4)
                .map(item => `<img src="${escapeHtml(resolveThumbPath(item.file))}" alt="" loading="lazy">`)
                .join('');

            // The first covers are on screen at once, so they are not loaded lazily.
            const loading = position < 4 ? 'eager' : 'lazy';
            const card = document.createElement('a');
            card.className = 'gallery-item album-card';
            card.href = `#${encodeURIComponent(id)}`;
            card.innerHTML = `
                ${meta.cover ? `<img class="album-cover" src="${escapeHtml(meta.cover)}" alt="" loading="${loading}">` : ''}
                <div class="album-previews">${previewsHtml}</div>
                <div class="image-info">
                    <h2>${escapeHtml(meta.title)}</h2>
                </div>
            `;
            card.addEventListener('click', event => {
                // Modified clicks (new tab, new window) keep the browser's behaviour.
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                history.pushState(null, '', `#${encodeURIComponent(id)}`);
                renderAlbumView(id);
            });
            galleryGrid.appendChild(card);
        });
    }

    function renderAlbumView(albumId, tag = 'all') {
        currentAlbumId = albumId;
        currentTag = tag;
        renderAlbumNav(albumId);
        renderGallery(albumId, tag);
    }

    function renderGallery(albumId, filterTag) {
        galleryGrid.innerHTML = '';

        const albumItems = getAlbumItems(albumId);
        const filtered = filterTag === 'all'
            ? albumItems
            : albumItems.filter(item => item.tags.includes(filterTag));
        renderedFullIndexes = filtered.map(item => albumItems.indexOf(item));
        renderedItems = filtered;

        if (filtered.length === 0) {
            galleryGrid.innerHTML = '<div class="gallery-empty">Нет изображений для этого тега.</div>';
            return;
        }

        const heading = document.createElement('h2');
        heading.className = 'album-title';
        heading.textContent = getAlbumMeta(albumId).title;
        galleryGrid.appendChild(heading);

        filtered.forEach(item => {
            const galleryItem = document.createElement('div');
            galleryItem.className = 'gallery-item';
            galleryItem.innerHTML = `
                <a href="${escapeHtml(resolveFullPath(item.file))}">
                    <img src="${escapeHtml(resolveThumbPath(item.file))}" alt="${escapeHtml(item.title)}" loading="lazy"${item.width && item.height ? ` width="${item.width}" height="${item.height}"` : ''}>
                </a>
                <div class="image-info">
                    <h3>${escapeHtml(item.title)}</h3>
                    <p>${item.subtitle}</p>
                </div>
            `;
            galleryGrid.appendChild(galleryItem);
        });

        // A tap on a thumbnail opens the viewer and puts the picture into the URL.
        galleryGrid.querySelectorAll('.gallery-item > a').forEach((link, pos) => {
            link.addEventListener('click', event => {
                event.preventDefault();
                history.pushState(null, '', albumHash(albumId, renderedFullIndexes[pos] + 1));
                viewerAddedHistoryEntry = true;
                startViewer(pos);
            });
        });
    }

    function renderAlbumNav(albumId) {
        navBottom.innerHTML = '';

        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'nav-item';
        backBtn.textContent = '← Альбомы';
        backBtn.addEventListener('click', () => {
            history.pushState(null, '', location.pathname);
            renderAlbums();
        });
        navBottom.appendChild(backBtn);

        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = currentTag === 'all' ? 'nav-item active' : 'nav-item';
        allBtn.textContent = 'Все';
        allBtn.addEventListener('click', () => {
            currentTag = 'all';
            history.replaceState(null, '', albumHash(albumId));
            renderGallery(albumId, 'all');
            setActiveBtn(allBtn);
        });
        navBottom.appendChild(allBtn);

        const tags = new Set();
        getAlbumItems(albumId).forEach(item => item.tags.forEach(tag => tags.add(tag)));

        Array.from(tags).sort((a, b) => {
            if (!isNaN(a) && !isNaN(b)) return b - a;
            return a.localeCompare(b);
        }).forEach(tag => {
            const navItem = document.createElement('button');
            navItem.type = 'button';
            navItem.className = tag === currentTag ? 'nav-item active' : 'nav-item';
            navItem.textContent = tag;
            navItem.addEventListener('click', () => {
                currentTag = tag;
                history.replaceState(null, '', albumHash(albumId));
                renderGallery(albumId, tag);
                setActiveBtn(navItem);
            });
            navBottom.appendChild(navItem);
        });
    }

    function setActiveBtn(activeBtn) {
        navBottom.querySelectorAll('.nav-item').forEach(btn => btn.classList.remove('active'));
        activeBtn.classList.add('active');
    }

    // Initial render based on URL hash
    const initialState = parseHash();
    if (initialState.view === 'album') {
        renderAlbumView(initialState.albumId, initialState.tag);
        if (initialState.imageIndex != null) {
            openLightboxAt(initialState.imageIndex);
        }
    } else {
        renderAlbums();
    }
});
