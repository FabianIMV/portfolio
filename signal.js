// ============================================
// SIGNAL — visual layer for the portfolio
// Hero light beams, self-healing ASCII portrait, cursor, magnetic
// buttons, text decode and card tilt.
// Vanilla JS, no dependencies.
// ============================================

(function () {
    'use strict';

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const $ = (sel, root) => (root || document).querySelector(sel);
    const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
    const lang = () => (document.documentElement.getAttribute('data-lang') === 'es' ? 'es' : 'en');

    document.addEventListener('DOMContentLoaded', () => {
        document.documentElement.classList.add(finePointer ? 'sx-fine' : 'sx-touch');
        initBeams();
        initHealingPortrait();
        initCursor();
        initMagnetic();
        initDecode();
        initTilt();
        initMarquee();
    });

    // Duplicate the stack list so the marquee loops seamlessly
    function initMarquee() {
        const track = $('.sx-marquee-track');
        const list = track && $('.sx-marquee-list', track);
        if (!list) return;
        const clone = list.cloneNode(true);
        clone.setAttribute('aria-hidden', 'true');
        track.appendChild(clone);
    }

    // ========================================
    // HERO BEAMS
    // Shards of violet light crossing the hero on a diagonal and a drifting
    // constellation. One canvas, additive blending,
    // capped at 30 fps and paused off-screen. A SEV-1 makes the beams surge.
    // ========================================
    let beamSurge = 0;

    function initBeams() {
        const canvas = $('#sxBeams');
        const hero = canvas && canvas.parentElement;
        const ctx = canvas && canvas.getContext && canvas.getContext('2d');
        if (!ctx) return;

        // Seeded so the composition is the same on every visit
        let seed = 11;
        const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

        // y: offset across the beam (fraction of the spread), len: fraction of the diagonal
        const HUES = [[132, 40, 255], [166, 50, 255], [206, 70, 255], [96, 60, 255], [240, 90, 236]];
        const shards = Array.from({ length: 26 }, (_, i) => {
            const core = i < 9;
            return {
                x: rnd() * 1.3 - 0.15,
                y: (rnd() + rnd() - 1) * (core ? 0.42 : 1),
                len: core ? 0.3 + rnd() * 0.4 : 0.1 + rnd() * 0.26,
                h: core ? 9 + rnd() * 20 : 1.5 + rnd() * 7,
                hue: HUES[(rnd() * HUES.length) | 0],
                a: core ? 0.7 + rnd() * 0.3 : 0.45 + rnd() * 0.5,
                v: 0.004 + rnd() * 0.012,
                ph: rnd() * 6.28,
                jag: 0.3 + rnd() * 0.4
            };
        });
        const stars = Array.from({ length: 46 }, () => ({
            x: rnd(), y: rnd(), r: 0.7 + rnd() * 1.3, vx: (rnd() - 0.5) * 0.006, vy: (rnd() - 0.5) * 0.006, ph: rnd() * 6.28
        }));

        let W = 0, H = 0, dpr = 1, running = false, visible = true, last = 0, seen = 0, gap = 16, wait = 31;
        let mx = 0, my = 0, tx = 0, ty = 0;

        function size() {
            W = hero.clientWidth;
            H = hero.clientHeight;
            dpr = W < 700 ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;   // soft shapes: no need for retina
            canvas.width = Math.round(W * dpr);
            canvas.height = Math.round(H * dpr);
        }

        // A shard is a long sliver that breaks once, like a bolt, with a hot core
        function shard(x, y, len, h, hue, a, jag) {
            const rgb = hue.join(',');
            const g = ctx.createLinearGradient(x, 0, x + len, 0);
            g.addColorStop(0, 'rgba(' + rgb + ',0)');
            g.addColorStop(0.45, 'rgba(' + rgb + ',' + a * 0.75 + ')');
            g.addColorStop(0.82, 'rgba(' + hue.map(c => Math.min(255, c + 55)).join(',') + ',' + a + ')');
            g.addColorStop(1, 'rgba(' + rgb + ',0)');
            ctx.fillStyle = g;
            const b = x + len * jag;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(b + h * 1.6, y - h * 0.5);
            ctx.lineTo(b + h * 0.4, y - h * 1.15);
            ctx.lineTo(x + len, y - h * 0.65);
            ctx.lineTo(b + len * 0.2, y + h * 0.35);
            ctx.lineTo(b + len * 0.2 + h, y + h * 0.75);
            ctx.closePath();
            ctx.fill();
        }

        function draw(t) {
            const s = t / 1000;
            const small = W < 980;
            mx += (tx - mx) * 0.05;
            my += (ty - my) * 0.05;
            beamSurge *= 0.965;

            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, W, H);
            ctx.globalCompositeOperation = 'lighter';

            // Beam axis: enters at the lower left, leaves at the upper right
            const ax = -W * 0.08, ay = small ? H * 0.62 : H * 0.98;
            const bx = W * 1.08, by = small ? H * 0.04 : H * 0.03;
            const L = Math.hypot(bx - ax, by - ay);
            const spread = Math.min(H * 0.3, small ? 170 : 260);

            ctx.save();
            ctx.translate(ax + mx * 14, ay + my * 14);
            ctx.rotate(Math.atan2(by - ay, bx - ax));

            // Soft halo under the shards
            for (let k = 0; k < 2; k++) {
                const cx = L * (k ? 0.86 : 0.1), R = L * (k ? 0.36 : 0.26);
                const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
                g.addColorStop(0, k ? 'rgba(156,40,255,0.62)' : 'rgba(96,50,255,0.5)');
                g.addColorStop(1, 'rgba(90,20,200,0)');
                ctx.save();
                ctx.translate(cx, 0);
                ctx.scale(1, 0.42);
                ctx.fillStyle = g;
                ctx.fillRect(-R, -R, R * 2, R * 2);
                ctx.restore();
            }

            for (const b of shards) {
                const span = 1.5;
                const u = ((b.x + s * b.v + 0.25) % span + span) % span - 0.25;
                const mid = u + b.len / 2;
                // Quieter where the copy sits, and faded at both ends of the loop
                const calm = 1 - 0.72 * Math.exp(-Math.pow((mid - 0.42) / 0.2, 2));
                const edge = Math.max(0, Math.min(1, (u + 0.25) * 6, (1.25 - u) * 6));
                const pulse = 0.82 + 0.18 * Math.sin(s * 0.9 + b.ph);
                const a = Math.min(1, b.a * calm * edge * pulse * (1 + beamSurge * 0.7));
                if (a < 0.01) continue;
                const fan = 0.45 + 0.75 * Math.abs(mid - 0.35);   // narrow waist, open ends
                const y = b.y * spread * fan + my * b.h * 0.6;
                const h = b.h * (small ? 0.4 : 1) * (1 + beamSurge * 0.5);
                shard(u * L, y, b.len * L, h * 2.6, b.hue, a * 0.2, b.jag);
                shard(u * L, y, b.len * L, h, b.hue, a * 0.85, b.jag);
                shard(u * L + b.len * L * 0.3, y - h * 0.4, b.len * L * 0.62, h * 0.16, [255, 190, 255], a, b.jag);
            }
            ctx.restore();

            // Constellation
            const link = small ? 90 : 150;
            const pts = stars.map(p => [
                (((p.x + s * p.vx) % 1 + 1) % 1) * W + mx * 22 * p.r,
                (((p.y + s * p.vy) % 1 + 1) % 1) * H + my * 22 * p.r, p
            ]);
            ctx.lineWidth = 0.7;
            for (let i = 0; i < pts.length; i++) {
                const [x, y, p] = pts[i];
                ctx.fillStyle = 'rgba(196,164,255,' + (0.4 + 0.3 * Math.sin(s * 1.3 + p.ph)) + ')';
                ctx.beginPath();
                ctx.arc(x, y, p.r, 0, 6.283);
                ctx.fill();
                for (let j = i + 1; j < pts.length; j++) {
                    const d = Math.hypot(x - pts[j][0], y - pts[j][1]);
                    if (d > link) continue;
                    ctx.strokeStyle = 'rgba(150,110,255,' + (1 - d / link) * 0.28 + ')';
                    ctx.beginPath();
                    ctx.moveTo(x, y);
                    ctx.lineTo(pts[j][0], pts[j][1]);
                    ctx.stroke();
                }
            }

            // Fade into the next section
            const fade = ctx.createLinearGradient(0, H * 0.78, 0, H);
            fade.addColorStop(0, 'rgba(0,0,0,0)');
            fade.addColorStop(1, '#000');
            ctx.globalCompositeOperation = 'destination-out';
            ctx.fillStyle = fade;
            ctx.fillRect(0, H * 0.78, W, H * 0.22);
            ctx.globalCompositeOperation = 'source-over';
        }

        function loop(t) {
            if (!running) return;
            // On machines that cannot keep up, the beams slow down so the rest stays smooth
            if (seen) gap += (Math.min(200, t - seen) - gap) * 0.04;
            seen = t;
            if (gap > 38) wait = 160;
            if (t - last > wait) { last = t; draw(t); }
            requestAnimationFrame(loop);
        }
        function sync() {
            const go = visible && !document.hidden && !reduceMotion;
            if (go && !running) { running = true; seen = 0; requestAnimationFrame(loop); }
            if (!go) running = false;
        }

        size();
        draw(4000);
        if (reduceMotion) {
            window.addEventListener('resize', () => { size(); draw(4000); });
            return;
        }
        if ('ResizeObserver' in window) {
            new ResizeObserver(() => {
                if (Math.abs(hero.clientWidth - W) > 1 || Math.abs(hero.clientHeight - H) > 1) { size(); draw(performance.now()); }
            }).observe(hero);
        }
        if ('IntersectionObserver' in window) {
            new IntersectionObserver((e) => { visible = e[0].isIntersecting; sync(); }).observe(hero);
        }
        document.addEventListener('visibilitychange', sync);
        if (finePointer) {
            hero.addEventListener('pointermove', (e) => {
                tx = e.clientX / W - 0.5;
                ty = e.clientY / window.innerHeight - 0.5;
            }, { passive: true });
        }
        sync();
    }

    // ========================================
    // SELF-HEALING PORTRAIT
    // Every glyph is a particle with a spring to its home cell.
    // The pointer is an "incident": it tears glyphs away, they
    // glitch while displaced and converge back (auto-remediation).
    // Health / incidents / MTTR are measured from the real physics.
    // ========================================
    function initHealingPortrait() {
        const figure = $('#sxPortrait');
        const canvas = $('#healCanvas');
        const source = $('#healSource');
        if (!figure || !canvas || !source || !canvas.getContext) return;

        const ctx = canvas.getContext('2d');
        const frame = $('.sx-portrait-frame', figure);
        const ui = {
            state: $('#healState'),
            stateLabel: $('#healState b'),
            health: $('#healHealth'),
            incidents: $('#healIncidents'),
            mttr: $('#healMttr'),
            statusIndicator: $('#statusIndicator'),
            statusText: $('#statusText')
        };

        const RAMP = ' .:-=+*o#%@';
        const GLITCH = '01<>/\\{}[]#$%&*!?~^;ABCDEFKXZ';
        // Healthy glyphs are lit like the hero beams: cool from the lower left,
        // hot from the upper right. The last two rows are healing and broken.
        const TONES = ['#4fd0ff', '#8f9dff', '#c08aff', '#eba6ff', '#ffffff'];
        const COLORS = TONES.concat(['#ffffff', '#ff4d6d']);
        const HEALING = TONES.length, BROKEN = TONES.length + 1;
        // Crops of the source photo (both drop the black band at the bottom):
        // desktop fills the frame with the head, mobile shows head + neck + chest
        const CROP = { x: 58, y: 0, w: 290, h: 330 };
        const BUST = { x: 20, y: 0, w: 360, h: 336 };

        let W = 0, H = 0, dpr = 1, cellW = 0, cellH = 0, cols = 0, rows = 0;
        let atlas = null, slotW = 0, slotH = 0;
        let n = 0, hx, hy, x, y, vx, vy, chr, alp, gch, ton, delay;
        let pointer = { x: -9999, y: -9999, active: false, speed: 0 };
        let running = false, visible = true, started = 0, lastT = 0;
        let smoothHealth = 100, booted = false;
        const incident = { state: 'healthy', start: 0, count: 0, calmSince: 0, healedAt: 0 };

        function loadFont() {
            if (!document.fonts || !document.fonts.load) return Promise.resolve();
            return Promise.race([
                document.fonts.load('600 16px "Geist Mono"'),
                new Promise(r => setTimeout(r, 1200))
            ]).catch(() => { });
        }

        function loadImage() {
            if (source.complete && source.naturalWidth) return Promise.resolve();
            return new Promise((resolve, reject) => {
                source.addEventListener('load', resolve, { once: true });
                source.addEventListener('error', reject, { once: true });
            });
        }

        function buildAtlas(chars) {
            slotW = Math.ceil(cellW * dpr) + 2;
            slotH = Math.ceil(cellH * dpr) + 2;
            atlas = document.createElement('canvas');
            atlas.width = slotW * chars.length;
            atlas.height = slotH * COLORS.length;
            const a = atlas.getContext('2d');
            a.textAlign = 'center';
            a.textBaseline = 'middle';
            a.font = '600 ' + Math.round(cellH * 0.92 * dpr) + 'px "Geist Mono", ui-monospace, Menlo, monospace';
            COLORS.forEach((c, row) => {
                a.fillStyle = c;
                for (let i = 0; i < chars.length; i++) {
                    a.fillText(chars[i], i * slotW + slotW / 2, row * slotH + slotH / 2 + 1);
                }
            });
        }

        function build() {
            const rect = frame.getBoundingClientRect();
            W = Math.max(200, Math.round(rect.width));
            H = Math.max(200, Math.round(rect.height));
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.round(W * dpr);
            canvas.height = Math.round(H * dpr);

            // Grid density adapts to the frame size
            const targetCols = W < 420 ? 84 : 96;
            cellW = W / targetCols;
            cellH = cellW * 1.32;
            cols = targetCols;
            rows = Math.floor(H / cellH);

            // Sample the photo into the grid
            const off = document.createElement('canvas');
            off.width = cols;
            off.height = rows;
            const o = off.getContext('2d', { willReadFrequently: true });
            if (W < 600) {
                // Contain fit, bottom-aligned, leaving room for the top HUD.
                // Unused cells stay white, so they are masked out as background.
                o.fillStyle = '#fff';
                o.fillRect(0, 0, cols, rows);
                const top = Math.ceil(34 / cellH);
                const availW = cols * cellW, availH = (rows - top) * cellH;
                const scale = Math.min(availW / BUST.w, availH / BUST.h);
                const dw = (BUST.w * scale) / cellW, dh = (BUST.h * scale) / cellH;
                o.drawImage(source, BUST.x, BUST.y, BUST.w, BUST.h, (cols - dw) / 2, rows - dh, dw, dh);
            } else {
                // Cover fit on the head crop
                const gridAspect = (cols * cellW) / (rows * cellH);
                const cropAspect = CROP.w / CROP.h;
                let sx = CROP.x, sy = CROP.y, sw = CROP.w, sh = CROP.h;
                if (gridAspect > cropAspect) { sh = CROP.w / gridAspect; sy = CROP.y + (CROP.h - sh) * 0.2; }
                else { sw = CROP.h * gridAspect; sx = CROP.x + (CROP.w - sw) / 2; }
                o.drawImage(source, sx, sy, sw, sh, 0, 0, cols, rows);
            }
            const data = o.getImageData(0, 0, cols, rows).data;

            // Luminance grid + background mask (bright, desaturated pixels)
            const lumGrid = new Float32Array(cols * rows);
            const mask = new Uint8Array(cols * rows);
            for (let i = 0; i < cols * rows; i++) {
                const R = data[i * 4] / 255, G = data[i * 4 + 1] / 255, B = data[i * 4 + 2] / 255;
                const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
                const lum = 0.2126 * R + 0.7152 * G + 0.0722 * B;
                const sat = mx ? (mx - mn) / mx : 0;
                lumGrid[i] = lum;
                mask[i] = (lum > 0.84 && sat < 0.2) ? 0 : 1;
            }

            // Unsharp mask so eyes, brows and beard pop out of the skin tones
            const cells = [];
            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    const i = r * cols + c;
                    if (!mask[i]) continue;
                    let sum = 0, cnt = 0;
                    for (let dy = -1; dy <= 1; dy++) {
                        for (let dx = -1; dx <= 1; dx++) {
                            const rr = r + dy, cc = c + dx;
                            if (rr < 0 || cc < 0 || rr >= rows || cc >= cols || !mask[rr * cols + cc]) continue;
                            sum += lumGrid[rr * cols + cc]; cnt++;
                        }
                    }
                    const blur = sum / cnt;
                    cells.push([c, r, lumGrid[i] + (lumGrid[i] - blur) * 1.6]);
                }
            }

            n = cells.length;
            hx = new Float32Array(n); hy = new Float32Array(n);
            x = new Float32Array(n); y = new Float32Array(n);
            vx = new Float32Array(n); vy = new Float32Array(n);
            chr = new Uint8Array(n); gch = new Uint8Array(n); ton = new Uint8Array(n);
            alp = new Float32Array(n); delay = new Float32Array(n);

            // Robust contrast stretch (5th..97th percentile)
            const sorted = cells.map(cell => cell[2]).sort((a, b) => a - b);
            const lo = sorted[Math.floor(sorted.length * 0.05)] || 0;
            const hi = sorted[Math.floor(sorted.length * 0.97)] || 1;
            const span = Math.max(0.05, hi - lo);
            const offX = (W - cols * cellW) / 2;
            const offY = (H - rows * cellH) / 2;
            cells.forEach(([c, r, lum], i) => {
                const l = Math.pow(Math.max(0, Math.min(1, (lum - lo) / span)), 1.35);
                hx[i] = offX + c * cellW;
                hy[i] = offY + r * cellH;
                chr[i] = Math.max(1, Math.min(RAMP.length - 1, Math.round(l * (RAMP.length - 1))));
                alp[i] = 0.5 + 0.5 * l;
                const light = (c / cols) * 0.55 + (1 - r / rows) * 0.45;   // 0 lower left, 1 upper right
                const tone = (light - 0.22) * 1.5 * 0.7 + l * 0.42;
                ton[i] = Math.max(0, Math.min(TONES.length - 1, Math.round(tone * (TONES.length - 1))));
                gch[i] = RAMP.length + ((Math.random() * GLITCH.length) | 0);
                // Boot sequence: glyphs rain down column by column
                x[i] = hx[i];
                y[i] = reduceMotion ? hy[i] : hy[i] - H * (0.7 + Math.random() * 0.9);
                vx[i] = vy[i] = 0;
                delay[i] = reduceMotion ? 0 : (c / cols) * 380 + Math.random() * 700;
            });

            buildAtlas(RAMP + GLITCH);
        }

        function setState(next, t) {
            if (incident.state === next) return;
            incident.state = next;
            figure.classList.toggle('is-degraded', next === 'degraded' || next === 'critical');
            figure.classList.toggle('is-critical', next === 'critical');
            figure.classList.toggle('is-healed', next === 'healed');
            const labels = {
                healthy: 'HEALTHY', degraded: 'DEGRADED', critical: 'SEV-1', healed: 'SELF-HEALED'
            };
            if (ui.stateLabel) ui.stateLabel.textContent = labels[next];

            // Mirror the incident in the global status bar (unless Konami mode owns it)
            if (ui.statusText && !document.body.classList.contains('incident-active')) {
                const broken = next === 'degraded' || next === 'critical';
                ui.statusText.textContent = broken ? (next === 'critical' ? 'SEV-1 · AUTO-HEALING' : 'DEGRADED · AUTO-HEALING') : 'SYSTEM ONLINE';
                if (ui.statusIndicator) ui.statusIndicator.classList.toggle('sx-degraded', broken);
            }
            if (next === 'healed') {
                incident.healedAt = t;
                playHealSound();
            }
        }

        // Realistic synthesized gunshot + subtle self-heal chime (Web Audio API)
        let audioCtx = null;
        let shaperCurve = null;
        function getAudioCtx() {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return null;
            if (!audioCtx) audioCtx = new Ctx();
            if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
            return audioCtx;
        }
        function getDriveCurve() {
            if (shaperCurve) return shaperCurve;
            const n = 512, curve = new Float32Array(n);
            for (let i = 0; i < n; i++) {
                const x = (i * 2) / n - 1;
                curve[i] = Math.tanh(x * 3.4);
            }
            return (shaperCurve = curve);
        }

        function playShotSound(power) {
            if (window.FMSound && !window.FMSound.enabled()) return; // respect the nav mute toggle
            const ctxA = getAudioCtx();
            if (!ctxA) return;
            const now = ctxA.currentTime;
            const intensity = Math.min(1.25, Math.max(0.85, (power || 26) / 26));

            // Master bus with soft limiter so the shot hits hard without clipping
            const comp = ctxA.createDynamicsCompressor();
            comp.threshold.setValueAtTime(-10, now);
            comp.knee.setValueAtTime(6, now);
            comp.ratio.setValueAtTime(8, now);
            comp.attack.setValueAtTime(0.001, now);
            comp.release.setValueAtTime(0.12, now);
            const master = ctxA.createGain();
            master.gain.setValueAtTime(0.95 * intensity, now);
            comp.connect(master).connect(ctxA.destination);

            // Helper: white noise buffer
            const makeNoise = (dur) => {
                const len = Math.floor(ctxA.sampleRate * dur);
                const buf = ctxA.createBuffer(1, len, ctxA.sampleRate);
                const ch = buf.getChannelData(0);
                for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
                const src = ctxA.createBufferSource();
                src.buffer = buf;
                return src;
            };

            // 1. Sharp supersonic crack (0–35ms)
            const crack = makeNoise(0.045);
            const hp = ctxA.createBiquadFilter();
            hp.type = 'highpass';
            hp.frequency.setValueAtTime(1500, now);
            const crackGain = ctxA.createGain();
            crackGain.gain.setValueAtTime(1.0, now);
            crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
            crack.connect(hp).connect(crackGain).connect(comp);
            crack.start(now);

            // 2. Explosive muzzle blast body with saturation (0–190ms)
            const blast = makeNoise(0.22);
            const lp = ctxA.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(2200, now);
            lp.frequency.exponentialRampToValueAtTime(180, now + 0.18);
            lp.Q.value = 1.1;
            const drive = ctxA.createWaveShaper();
            drive.curve = getDriveCurve();
            const blastGain = ctxA.createGain();
            blastGain.gain.setValueAtTime(0.95, now);
            blastGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
            blast.connect(lp).connect(drive).connect(blastGain).connect(comp);
            blast.start(now);

            // 3. Chest-thump low-end muzzle punch (0–140ms)
            const punch = ctxA.createOscillator();
            const punchGain = ctxA.createGain();
            punch.type = 'triangle';
            punch.frequency.setValueAtTime(220, now);
            punch.frequency.exponentialRampToValueAtTime(40, now + 0.09);
            punchGain.gain.setValueAtTime(0.85, now);
            punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
            punch.connect(punchGain).connect(comp);
            punch.start(now);
            punch.stop(now + 0.15);

            // 4. Short acoustic echo tail (20–360ms)
            const tail = makeNoise(0.38);
            const tailFilter = ctxA.createBiquadFilter();
            tailFilter.type = 'bandpass';
            tailFilter.frequency.setValueAtTime(850, now + 0.02);
            tailFilter.frequency.exponentialRampToValueAtTime(220, now + 0.36);
            tailFilter.Q.value = 0.7;
            const tailGain = ctxA.createGain();
            tailGain.gain.setValueAtTime(0.001, now);
            tailGain.gain.linearRampToValueAtTime(0.32, now + 0.025);
            tailGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
            tail.connect(tailFilter).connect(tailGain).connect(comp);
            tail.start(now);
        }

        function playHealSound() {
            if (window.FMSound && !window.FMSound.enabled()) return;
            if (!audioCtx || audioCtx.state !== 'running') return;
            const now = audioCtx.currentTime;
            [523.25, 783.99].forEach((freq, idx) => {
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.type = 'triangle';
                const t0 = now + idx * 0.065;
                osc.frequency.setValueAtTime(freq, t0);
                gain.gain.setValueAtTime(0.001, t0);
                gain.gain.linearRampToValueAtTime(0.055, t0 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
                osc.connect(gain).connect(audioCtx.destination);
                osc.start(t0);
                osc.stop(t0 + 0.25);
            });
        }

        function updateIncident(health, t) {
            // Ignore the boot sequence: on slow devices the glyphs take longer to land
            if (!booted) {
                booted = (t - started > 2600 && health > 99.5) || t - started > 9000;
                return;
            }
            const s = incident.state;
            if (health < 97.5 && (s === 'healthy' || s === 'healed')) {
                incident.start = t;
                incident.count++;
                if (ui.incidents) ui.incidents.textContent = incident.count;
                setState('degraded', t);
            }
            if (health < 72 && s === 'degraded') setState('critical', t);
            if ((s === 'degraded' || s === 'critical')) {
                if (health > 99.7 && !pointer.active) {
                    if (!incident.calmSince) incident.calmSince = t;
                    if (t - incident.calmSince > 180) {
                        const mttr = (incident.calmSince - incident.start) / 1000;
                        if (ui.mttr) ui.mttr.textContent = mttr.toFixed(2) + 's';
                        incident.calmSince = 0;
                        setState('healed', t);
                    }
                } else {
                    incident.calmSince = 0;
                }
            }
            if (s === 'healed' && t - incident.healedAt > 1600) setState('healthy', t);
        }

        function shockwave(px, py, power) {
            beamSurge = Math.min(1, beamSurge + power / 30);   // the hero beams feel the hit
            const R = Math.max(W, H) * 0.42;
            for (let i = 0; i < n; i++) {
                const dx = x[i] - px, dy = y[i] - py;
                const d = Math.sqrt(dx * dx + dy * dy) || 1;
                if (d > R) continue;
                const f = (1 - d / R) * power * (0.6 + Math.random() * 0.8);
                vx[i] += (dx / d) * f;
                vy[i] += (dy / d) * f;
            }
        }

        function step(t) {
            if (!running) return;
            const dt = Math.min(2, (t - lastT) / 16.67 || 1);
            lastT = t;
            const elapsed = t - started;

            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, W, H);

            const K = 0.07 * dt, D = Math.pow(0.86, dt);
            const R = Math.max(70, W * 0.17), R2 = R * R;
            const force = 2.6 + Math.min(6, pointer.speed * 0.12);
            const px = pointer.x, py = pointer.y, pa = pointer.active;

            // Idle "refresh" scanline sweeping down every few seconds
            const scanY = reduceMotion ? -999 : ((elapsed % 5200) / 5200) * (H + 160) - 80;
            let disp = 0;

            for (let i = 0; i < n; i++) {
                if (elapsed < delay[i]) continue;
                let ax = -(x[i] - hx[i]) * K;
                let ay = -(y[i] - hy[i]) * K;
                if (pa) {
                    const dx = x[i] - px, dy = y[i] - py;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < R2) {
                        const d = Math.sqrt(d2) || 1;
                        const f = (1 - d / R) * force * dt;
                        // Radial push + tangential swirl = fluid-looking tear
                        ax += (dx / d) * f - (dy / d) * f * 0.45;
                        ay += (dy / d) * f + (dx / d) * f * 0.45;
                    }
                }
                vx[i] = (vx[i] + ax) * D;
                vy[i] = (vy[i] + ay) * D;
                x[i] += vx[i] * dt;
                y[i] += vy[i] * dt;

                const ox = x[i] - hx[i], oy = y[i] - hy[i];
                const off = Math.abs(ox) + Math.abs(oy);
                if (elapsed > 2600) disp += Math.min(off, 60);

                let glyph = chr[i], color = ton[i], a = alp[i];
                if (off > 2.5) {
                    // Displaced glyphs corrupt into noise and heat up
                    if (Math.random() < 0.18) gch[i] = RAMP.length + ((Math.random() * GLITCH.length) | 0);
                    glyph = gch[i];
                    color = off > 26 ? BROKEN : HEALING;
                    a = Math.min(1, a + 0.35);
                } else if (Math.abs(hy[i] - scanY) < 26) {
                    a = Math.min(1, a + 0.45 * (1 - Math.abs(hy[i] - scanY) / 26));
                    if (Math.random() < 0.012) glyph = RAMP.length + ((Math.random() * GLITCH.length) | 0);
                }
                ctx.globalAlpha = a;
                ctx.drawImage(atlas, glyph * slotW, color * slotH, slotW, slotH,
                    x[i] - 1 / dpr, y[i] - 1 / dpr, slotW / dpr, slotH / dpr);
            }
            ctx.globalAlpha = 1;

            // Health = inverse of the average displacement
            const avg = n ? disp / n : 0;
            const health = Math.max(0, 100 - avg * 9);
            smoothHealth += (health - smoothHealth) * 0.25;
            if (ui.health) ui.health.textContent = (booted ? smoothHealth : 100).toFixed(1);
            updateIncident(smoothHealth, t);
            pointer.speed *= 0.9;

            requestAnimationFrame(step);
        }

        function start() {
            if (running || !visible || document.hidden) return;
            running = true;
            lastT = performance.now();
            requestAnimationFrame(step);
        }
        function stop() { running = false; }

        function toLocal(e) {
            const r = canvas.getBoundingClientRect();
            return { x: e.clientX - r.left, y: e.clientY - r.top };
        }
        function move(e) {
            const p = toLocal(e);
            if (pointer.active) {
                pointer.speed += Math.hypot(p.x - pointer.x, p.y - pointer.y);
            }
            pointer.x = p.x;
            pointer.y = p.y;
            pointer.active = true;
        }
        function leave() { pointer.active = false; pointer.x = pointer.y = -9999; }

        canvas.addEventListener('pointermove', move);
        canvas.addEventListener('pointerleave', leave);
        canvas.addEventListener('pointercancel', leave);
        canvas.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leave(); });
        canvas.addEventListener('pointerdown', (e) => {
            const p = toLocal(e);
            const power = e.pointerType === 'mouse' ? 26 : 20;
            playShotSound(power);
            shockwave(p.x, p.y, power);
            if (e.pointerType !== 'mouse') { pointer.x = p.x; pointer.y = p.y; pointer.active = true; }
        });
        // On touch, the page can still scroll vertically; keep tracking the finger
        canvas.addEventListener('touchmove', (e) => {
            const t = e.touches[0];
            if (t) move(t);
        }, { passive: true });
        canvas.addEventListener('touchend', leave, { passive: true });

        if ('IntersectionObserver' in window) {
            new IntersectionObserver((entries) => {
                visible = entries[0].isIntersecting;
                visible ? start() : stop();
            }).observe(figure);
        }
        document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

        // Rebuild when the frame itself changes width (rotation, layout shifts).
        // Height-only changes (mobile URL bar) are ignored.
        let resizeTimer = 0, builtWidth = 0;
        function rebuildIfNeeded() {
            if (!builtWidth) return;
            const w = Math.round(frame.getBoundingClientRect().width);
            if (Math.abs(w - builtWidth) < 2) return;
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                build();
                builtWidth = W;
                started = performance.now() - 3000;
            }, 150);
        }
        if ('ResizeObserver' in window) new ResizeObserver(rebuildIfNeeded).observe(frame);
        else window.addEventListener('resize', rebuildIfNeeded);

        Promise.all([loadImage(), loadFont()]).then(() => {
            build();
            builtWidth = W;
            figure.classList.add('is-live');
            started = performance.now();
            start();
        }).catch(() => { /* keep the <img> fallback */ });

        // Expose a tiny hook for the terminal / console curious folks
        window.breakFabian = () => {
            shockwave(W / 2, H / 2, 40);
            return 'SEV-1 declared. Watch the auto-remediation…';
        };
    }

    // ========================================
    // CURSOR: trailing ring + contextual label
    // ========================================
    function initCursor() {
        const el = $('#sxCursor');
        if (!el || !finePointer || reduceMotion) return;
        const label = $('#sxCursorLabel');
        let tx = -100, ty = -100, rx = -100, ry = -100, shown = false;

        const labels = {
            portrait: { es: 'rómpeme', en: 'break me' },
            link: { es: 'abrir', en: 'open' },
            btn: { es: 'ejecutar', en: 'run' }
        };

        document.addEventListener('pointermove', (e) => {
            if (e.pointerType !== 'mouse') return;
            tx = e.clientX; ty = e.clientY;
            if (!shown) { shown = true; rx = tx; ry = ty; el.classList.add('on'); }
            const target = e.target;
            let mode = '';
            if (target.closest && target.closest('#healCanvas')) mode = 'portrait';
            else if (target.closest && target.closest('a')) mode = 'link';
            else if (target.closest && target.closest('button')) mode = 'btn';
            el.dataset.mode = mode;
            if (label) label.textContent = mode ? labels[mode][lang()] : '';
        }, { passive: true });
        document.addEventListener('pointerleave', () => { shown = false; el.classList.remove('on'); });
        document.addEventListener('pointerdown', () => el.classList.add('down'));
        document.addEventListener('pointerup', () => el.classList.remove('down'));

        (function loop() {
            rx += (tx - rx) * 0.2;
            ry += (ty - ry) * 0.2;
            el.style.transform = 'translate3d(' + rx + 'px,' + ry + 'px,0)';
            requestAnimationFrame(loop);
        })();
    }

    // ========================================
    // MAGNETIC BUTTONS
    // ========================================
    function initMagnetic() {
        if (!finePointer || reduceMotion) return;
        $$('.sx-magnetic, .social-icon').forEach(el => {
            el.addEventListener('pointermove', (e) => {
                const r = el.getBoundingClientRect();
                const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
                const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
                el.style.transform = 'translate(' + dx * 14 + 'px,' + dy * 12 + 'px)';
            });
            el.addEventListener('pointerleave', () => { el.style.transform = ''; });
        });
    }

    // ========================================
    // DECODE: headings resolve from noise when revealed
    // ========================================
    function decode(el) {
        const final = el.textContent;
        if (!final.trim()) return;
        const chars = '!<>-_\\/[]{}=+*^?#01ABCDEFXZ';
        const total = 22 + final.length;
        let frameN = 0;
        el.style.minWidth = el.offsetWidth ? el.offsetWidth + 'px' : '';
        (function tick() {
            let out = '';
            for (let i = 0; i < final.length; i++) {
                const settle = (i / final.length) * (total - 10) + 8;
                if (final[i] === ' ' || frameN >= settle) out += final[i];
                else out += chars[(Math.random() * chars.length) | 0];
            }
            el.textContent = out;
            frameN++;
            if (frameN <= total) requestAnimationFrame(tick);
            else { el.textContent = final; el.style.minWidth = ''; }
        })();
    }

    function initDecode() {
        if (reduceMotion || !('IntersectionObserver' in window)) return;
        const targets = [];
        $$('.section-title, [data-scramble]').forEach(title => {
            const parts = $$('.l-es, .l-en', title);
            if (parts.length) targets.push({ root: title, parts: parts });
            else targets.push({ root: title, parts: [title] });
        });
        const io = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const t = targets.find(tt => tt.root === entry.target);
                if (t) setTimeout(() => t.parts.forEach(decode), 120);
                io.unobserve(entry.target);
            });
        }, { threshold: 0.6 });
        targets.forEach(t => io.observe(t.root));
    }

    // ========================================
    // 3D TILT on cards
    // ========================================
    function initTilt() {
        if (!finePointer || reduceMotion) return;
        $$('.card, .deploy-entry').forEach(card => {
            card.addEventListener('pointermove', (e) => {
                const r = card.getBoundingClientRect();
                const px = (e.clientX - r.left) / r.width - 0.5;
                const py = (e.clientY - r.top) / r.height - 0.5;
                card.style.setProperty('--rx', (-py * 5).toFixed(2) + 'deg');
                card.style.setProperty('--ry', (px * 6).toFixed(2) + 'deg');
                card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
                card.style.setProperty('--my', (e.clientY - r.top) + 'px');
                card.classList.add('sx-tilting');
            });
            card.addEventListener('pointerleave', () => {
                card.style.setProperty('--rx', '0deg');
                card.style.setProperty('--ry', '0deg');
                card.classList.remove('sx-tilting');
            });
        });
    }
})();
