// Original script from new.html, wrapped so React can run it after mount.
export default function workReveal() {
        (function() {
            'use strict';

            const viewWorkBtn = document.getElementById('viewWorkBtn');

            /* ============================================
               BUTTONS — smooth scroll straight to the section
               ============================================ */
            // a link with an in-page #target scrolls to it; any other link (https:, mailto:) behaves normally; the button uses data-target
            const goTo = (id) => (e) => {
                const href = e.currentTarget.getAttribute && e.currentTarget.getAttribute('href');
                const target = href ? (href.startsWith('#') ? href.slice(1) : null) : ((e.currentTarget.dataset && e.currentTarget.dataset.target) || id);
                const el = target && document.getElementById(target);
                if (!el) return;
                e.preventDefault();
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            };
            viewWorkBtn.addEventListener('click', goTo('work'));
            document.querySelector('.btn-secondary')?.addEventListener('click', goTo('contact'));

            /* ============================================
               SOFT CIRCLE HOVER REVEAL — 40% HARDNESS
               ============================================ */
            const hoverArea = document.getElementById("hoverArea");
            const revealWrapper = document.getElementById("revealWrapper");

            const MASK_RADIUS = 115;
            const HARDNESS = 0.40;
            const FOLLOW_SPEED = 0.075;

            let targetX = 0, targetY = 0, currentX = 0, currentY = 0;
            let isHovering = false;
            let animationFrame = null;

            function buildSoftMaskDataURL(diameter, hardness) {
                const solidPct = Math.round(hardness * 100);
                const midPct = Math.round(hardness * 100 + (100 - hardness * 100) * 0.5);
                const svg =
                    `<svg xmlns="http://www.w3.org/2000/svg" width="${diameter}" height="${diameter}" viewBox="0 0 ${diameter} ${diameter}">
                        <defs>
                            <radialGradient id="soft" cx="50%" cy="50%" r="50%">
                                <stop offset="0%"  stop-color="black" stop-opacity="1"/>
                                <stop offset="${solidPct}%" stop-color="black" stop-opacity="1"/>
                                <stop offset="${midPct}%" stop-color="black" stop-opacity="0.5"/>
                                <stop offset="100%" stop-color="black" stop-opacity="0"/>
                            </radialGradient>
                        </defs>
                        <rect width="100%" height="100%" fill="url(#soft)"/>
                    </svg>`;
                return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
            }

            const MASK_URL = buildSoftMaskDataURL(MASK_RADIUS * 2, HARDNESS);
            const MASK_SIZE = MASK_RADIUS * 2;

            function applySoftMask(cx, cy) {
                const rect = hoverArea.getBoundingClientRect();
                const x = Math.max(0, Math.min(cx, rect.width));
                const y = Math.max(0, Math.min(cy, rect.height));

                const left = x - MASK_RADIUS;
                const top = y - MASK_RADIUS;

                const s = revealWrapper.style;
                s.webkitMaskImage = `url("${MASK_URL}")`;
                s.maskImage = `url("${MASK_URL}")`;
                s.webkitMaskRepeat = 'no-repeat';
                s.maskRepeat = 'no-repeat';
                s.webkitMaskSize = `${MASK_SIZE}px ${MASK_SIZE}px`;
                s.maskSize = `${MASK_SIZE}px ${MASK_SIZE}px`;
                s.webkitMaskPosition = `${left}px ${top}px`;
                s.maskPosition = `${left}px ${top}px`;
            }

            function animateReveal() {
                if (!isHovering) { animationFrame = null; return; }

                currentX += (targetX - currentX) * FOLLOW_SPEED;
                currentY += (targetY - currentY) * FOLLOW_SPEED;
                applySoftMask(currentX, currentY);

                if (Math.abs(targetX - currentX) < 0.1 && Math.abs(targetY - currentY) < 0.1) {
                    currentX = targetX; currentY = targetY;
                    applySoftMask(currentX, currentY);
                    animationFrame = null;
                    return;
                }
                animationFrame = requestAnimationFrame(animateReveal);
            }

            function updateTarget(e) {
                const rect = hoverArea.getBoundingClientRect();
                targetX = e.clientX - rect.left;
                targetY = e.clientY - rect.top;
                if (animationFrame === null) animationFrame = requestAnimationFrame(animateReveal);
            }

            hoverArea.addEventListener("mouseenter", (e) => {
                const rect = hoverArea.getBoundingClientRect();
                targetX = e.clientX - rect.left;
                targetY = e.clientY - rect.top;
                currentX = targetX; currentY = targetY;
                isHovering = true;
                applySoftMask(currentX, currentY);
                revealWrapper.style.opacity = "1";
                if (animationFrame === null) animationFrame = requestAnimationFrame(animateReveal);
            });

            hoverArea.addEventListener("mousemove", updateTarget);

            hoverArea.addEventListener("mouseleave", () => {
                isHovering = false;
                revealWrapper.style.opacity = "0";
                if (animationFrame !== null) { cancelAnimationFrame(animationFrame); animationFrame = null; }
            });

        })();
}