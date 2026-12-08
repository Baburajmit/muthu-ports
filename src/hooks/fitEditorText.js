// Original script from new.html, wrapped so React can run it after mount.
export default function fitEditorText() {
        /* Fit "EDITOR" to the full hero width */
        (function () {
            var t = document.querySelector('.hero-bg-text'), box = t.parentElement;
            function fit() {
                t.style.fontSize = '100px';
                t.style.fontSize = (100 * box.clientWidth * 0.98 / t.offsetWidth) + 'px';
            }
            fit();
            if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
            window.addEventListener('resize', fit);
        })();
}
