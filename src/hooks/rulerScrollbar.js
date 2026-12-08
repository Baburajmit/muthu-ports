// Original script from new.html, wrapped so React can run it after mount.
export default function rulerScrollbar() {
        /* Photoshop-style ruler scrollbar: zoomed-in at rest, zoomed-out on hover, with a draggable white thumb */
        (function () {
            var c = document.getElementById('ruler'), g = c.getContext('2d'), W = 46;
            var UNIT_ZOOMED_IN  = function (H) { return H / 12.6; }; /* ~0-12 across the screen (rest) */
            var UNIT_ZOOMED_OUT = function (H) { return H / 100; };  /* 0-100 across the screen (hover) */
            var THUMB_H = 4, THUMB_W = 30;
            var H, dpr, t = 0, goal = 0, drag = false, grab = 0, hovering = false;
            var ease = function (x) { return x * x * (3 - 2 * x); };

            function maxScroll() { return Math.max(0, document.documentElement.scrollHeight - H); }
            function frac() { var m = maxScroll(); return m > 0 ? Math.min(1, Math.max(0, scrollY / m)) : 0; }
            function thumbY(f) { return THUMB_H / 2 + f * (H - THUMB_H); }

            function draw() {
                var f = frac();
                var k = ease(t);
                /* t = 0 -> zoomed in (rest), t = 1 -> zoomed out (hover) */
                var unit = UNIT_ZOOMED_IN(H) + (UNIT_ZOOMED_OUT(H) - UNIT_ZOOMED_IN(H)) * k;
                var off = -f * (100 * unit - H);

                g.setTransform(dpr, 0, 0, dpr, 0, 0);
                g.clearRect(0, 0, W, H);

                /* ticks + numbers (transparent background, no highlight panel) */
                g.font = '9px Consolas, "Courier New", monospace';
                g.textAlign = 'right';
                for (var i = 0; i <= 100; i++) {
                    var y = Math.round(off + i * unit) + 0.5;
                    if (y < -10 || y > H + 10) continue;
                    var major = i % 5 === 0, len = major ? 16 : 8;
                    g.strokeStyle = 'rgba(255,255,255,' + (major ? 0.5 : 0.28) + ')';
                    g.beginPath(); g.moveTo(W - len, y); g.lineTo(W, y); g.stroke();
                    if (major) {
                        g.fillStyle = 'rgba(255,255,255,0.5)';
                        g.fillText(i, W - len - 4, Math.min(Math.max(y + 3, 9), H - 2));
                    }
                }

                /* small white scrollbar thumb at the real scroll position */
                var ty = thumbY(f);
                g.fillStyle = '#fff';
                g.fillRect(W - THUMB_W, Math.round(ty - THUMB_H / 2), THUMB_W, THUMB_H);
            }

            var running = false;
            function step() {
                t += (goal - t) * 0.14;
                if (Math.abs(goal - t) < 0.003) { t = goal; running = false; draw(); return; }
                draw(); requestAnimationFrame(step);
            }
            function animate() { if (!running) { running = true; requestAnimationFrame(step); } }

            function size() {
                dpr = window.devicePixelRatio || 1; H = innerHeight;
                c.width = W * dpr; c.height = H * dpr; draw();
            }

            /* convert a pointer Y (minus grab offset) into a page scroll position */
            function scrollToPointer(clientY) {
                var f = (clientY - grab - THUMB_H / 2) / (H - THUMB_H);
                f = Math.min(1, Math.max(0, f));
                scrollTo(0, f * maxScroll());
            }

            c.addEventListener('pointerenter', function () { hovering = true; goal = 1; animate(); });
            c.addEventListener('pointerleave', function () {
                hovering = false;
                if (!drag) { goal = 0; animate(); }
            });
            c.addEventListener('pointerdown', function (e) {
                drag = true; c.setPointerCapture(e.pointerId);
                goal = 1; animate();
                var ty = thumbY(frac());
                /* grabbing the thumb keeps its offset; clicking elsewhere jumps there */
                grab = Math.abs(e.clientY - ty) <= 12 ? e.clientY - ty : 0;
                scrollToPointer(e.clientY);
            });
            c.addEventListener('pointermove', function (e) { if (drag) scrollToPointer(e.clientY); });
            function endDrag() {
                if (!drag) return;
                drag = false;
                if (!hovering) { goal = 0; animate(); }
            }
            c.addEventListener('pointerup', endDrag);
            c.addEventListener('pointercancel', endDrag);

            window.addEventListener('scroll', draw, { passive: true });
            window.addEventListener('resize', size);
            size();
        })();
}
