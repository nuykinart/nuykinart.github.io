function animateTransition(url) {
    document.body.classList.add('fade-out');
    setTimeout(() => {
        location.href = url;
    }, 250); // Duration of the fade-out animation
}

// Navigation pictures are real links; a plain click fades the page out first,
// while modified clicks (new tab, new window) keep the browser's behaviour.
document.addEventListener('click', (event) => {
    const link = event.target.closest('a.image-wrapper');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    animateTransition(link.href);
});

document.addEventListener('DOMContentLoaded', () => {
    const titleWrapper = document.getElementById('title-wrapper');
    const getRandomParams = () => ({
        scale: 0.5 + Math.random() * 0.5,    // 0.5-2.0
        rotate: (Math.random() * 360) - 180,
        translateX: (Math.random() - 0.5) * 100, // -100px до +100px
        translateY: (Math.random() - 0.5) * 100
    });

    const startChaos = () => {
        document.querySelectorAll('.image-wrapper').forEach(wrapper => {
            if (wrapper === titleWrapper) return;

            const params = getRandomParams();

            wrapper.style.setProperty('--anim-scale', params.scale);
            wrapper.style.setProperty('--anim-rotate', `${params.rotate}deg`);
            wrapper.style.setProperty('--anim-translate-x', `${params.translateX}px`);
            wrapper.style.setProperty('--anim-translate-y', `${params.translateY}px`);

            wrapper.classList.remove('chaos-active');
            void wrapper.offsetWidth; // Trigger reflow
            wrapper.classList.add('chaos-active');
        });
    };

    titleWrapper?.addEventListener('click', startChaos);

    // Удаляем класс после анимации
    document.querySelectorAll('.image-wrapper').forEach(wrapper => {
        wrapper.addEventListener('animationend', () => {
            wrapper.classList.remove('chaos-active');
        });
    });
});

window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
        document.body.classList.remove('fade-out');
    }
});
