// ============================================
// VOID — scroll-driven black hole
// A 3D particle portrait collapses into a black hole and is reborn as a call
// to action. The hole is ray marched: every pixel integrates the path of a
// photon around the mass, so the lensing of the disk and stars is computed.
// three.js is vendored and only downloaded when the section gets close.
// ============================================

const section = document.getElementById('void');
const canvas = document.getElementById('voidCanvas');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSpanish = () => document.documentElement.getAttribute('data-lang') === 'es';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function hasWebGL2() {
    try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; }
}

const load = () => import('./vendor/three/three.module.min.js').then(run).catch((err) => {
    console.warn('Void scene unavailable:', err);
    section.classList.remove('is-live');
});

// Without WebGL2 the section stays a plain, static banner
if (section && canvas && hasWebGL2()) {
    if (reduceMotion) {
        // Reduced motion: nothing moves until the visitor asks for it
        const play = document.getElementById('voidPlay');
        play.hidden = false;
        play.addEventListener('click', () => {
            play.hidden = true;
            section.classList.add('is-live');
            window.scrollTo({ top: section.offsetTop, behavior: 'instant' });
            load();
        }, { once: true });
    } else {
        section.classList.add('is-live');
        const near = new IntersectionObserver((entries) => {
            if (!entries.some(e => e.isIntersecting)) return;
            near.disconnect();
            load();
        }, { rootMargin: '120% 0px' });
        // Let the page itself finish loading first
        if (document.readyState === 'complete') near.observe(section);
        else window.addEventListener('load', () => near.observe(section), { once: true });
    }
}

// Lower the resolution while frames are slow. Battery savers lock the page to
// 30 fps: there, fewer pixels change nothing, so go back to full quality.
function makeTuner() {
    let start = 0, first = 0, steps = 0, locked = false;
    const at30 = (ms) => ms > 30 && ms < 37;
    return (gap, quality) => {
        if (locked || gap <= 24) return quality;
        if (!steps) { start = quality; first = gap; }
        if (steps === 3 && at30(first) && at30(gap)) { locked = true; return start; }
        steps++;
        return Math.max(0.3, quality * 0.85);
    };
}

// ---------- Shaders ----------
const HOLE_VERT = /* glsl */`
varying vec2 vNdc;
void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const HOLE_FRAG = /* glsl */`
precision highp float;
varying vec2 vNdc;
uniform mat4 uCam;
uniform vec3 uCamPos;
uniform vec2 uTan, uOff;
uniform float uTime, uMass, uDisk, uFlash;

float hash(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float hash2(vec2 p) { return hash(vec3(p, p.x * 0.37 + 1.7)); }
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.07 + 11.3; a *= 0.5; }
    return s;
}

vec3 sky(vec3 d) {
    vec3 c = vec3(0.0);
    for (int k = 0; k < 2; k++) {
        float g = k == 0 ? 46.0 : 90.0;
        vec3 q = d * g, id = floor(q);
        float h = hash(id + float(k) * 7.0);
        if (h > 0.972) {
            vec3 o = fract(q) - 0.5;
            float tw = 0.7 + 0.3 * sin(uTime * 1.7 + h * 900.0);
            c += mix(vec3(0.62, 0.55, 1.0), vec3(1.0, 0.86, 1.0), fract(h * 77.0)) * exp(-dot(o, o) * 26.0) * tw * (k == 0 ? 1.1 : 0.7);
        }
    }
    float band = exp(-pow(dot(d, normalize(vec3(-0.45, 1.0, 0.1))) * 2.6, 2.0));
    float n = fbm(d.xy * 3.2 + d.z * 2.0);
    c += vec3(0.34, 0.08, 0.80) * (band * 0.8 + 0.2) * n * n;
    return c;
}

// Gas orbits faster close to the hole. Two overlapping phases keep the shear bounded.
float gas(vec2 q, float r) {
    float w = 2.6 / pow(r, 1.5), s = 0.0;
    for (int k = 0; k < 2; k++) {
        float ph = fract(uTime / 14.0 + float(k) * 0.5);
        float a = w * (ph - 0.5) * 14.0;
        mat2 m = mat2(cos(a), -sin(a), sin(a), cos(a));
        vec2 u = m * q;
        float n = fbm(vec2(r * 2.6, 0.0) + u * 0.55) * 0.65 + fbm(vec2(r * 7.5, 3.0) + u * 0.22) * 0.55;
        s += n * (1.0 - abs(ph * 2.0 - 1.0));
    }
    return s;
}

vec4 disk(vec3 q, vec3 v) {
    float r = length(q.xz) / uMass;
    const float IN = 2.7, OUT = 9.2;
    if (r < IN || r > OUT) return vec4(0.0);
    float t = (r - IN) / (OUT - IN);
    float g = gas(q.xz / uMass, r);
    float dens = smoothstep(0.0, 0.05, t) * pow(1.0 - t, 1.5) * smoothstep(0.18, 0.95, g);
    vec3 hot = vec3(1.0, 0.93, 1.0), mid = vec3(0.78, 0.34, 1.0), cold = vec3(0.30, 0.10, 0.92);
    vec3 c = mix(mix(hot, mid, smoothstep(0.0, 0.26, t)), cold, smoothstep(0.22, 0.8, t));
    // Relativistic beaming: the side moving towards the viewer is brighter
    vec3 vel = normalize(cross(vec3(0.0, 1.0, 0.0), q));
    float b = 0.95 / sqrt(r);
    float dop = pow(1.0 / (1.0 + b * dot(vel, normalize(v))), 3.0);
    return vec4(c * dens * dop * mix(3.5, 1.7, smoothstep(0.0, 0.4, t)), clamp(dens * 1.7, 0.0, 0.94));
}

void main() {
    vec3 dir = normalize((uCam * vec4((vNdc - uOff) * uTan, -1.0, 0.0)).xyz);
    vec3 col = vec3(0.0);
    float T = 1.0;
    vec3 p = uCamPos, v = dir;
    bool eaten = false;

    if (uMass > 0.02) {
        float R = 13.0;
        float b = dot(p, v), disc = b * b - dot(p, p) + R * R;
        if (disc > 0.0) {
            p += v * max(0.0, -b - sqrt(disc));
            vec3 h = cross(p, v);
            float h2 = dot(h, h);
            for (int i = 0; i < 96; i++) {
                float r2 = dot(p, p), r = sqrt(r2);
                if (r < uMass * 1.01) { eaten = true; break; }
                if (r > R + 0.1 && dot(p, v) > 0.0) break;
                float dt = max(0.035, (r - uMass * 0.8) * 0.12);
                v += -1.5 * uMass * h2 * p / (r2 * r2 * r) * dt;
                vec3 q = p + v * dt;
                if (p.y * q.y < 0.0) {
                    vec4 d = disk(mix(p, q, p.y / (p.y - q.y)), v) * uDisk;
                    col += T * d.rgb;
                    T *= 1.0 - d.a;
                    if (T < 0.02) break;
                }
                // Thin glow hugging the disk plane
                float rr = length(p.xz) / uMass;
                col += T * uDisk * vec3(0.42, 0.13, 0.95) * exp(-abs(p.y) * 3.4) * smoothstep(9.5, 3.0, rr) * smoothstep(1.4, 2.8, rr) * 0.075 * dt;
                p = q;
            }
        }
    }
    if (!eaten) col += T * sky(normalize(v));

    float d = length((vNdc - uOff) * uTan) * 3.0;
    col += uFlash * (vec3(0.85, 0.6, 1.0) * exp(-d * 2.6) + vec3(0.42, 0.12, 0.95) * exp(-d * 0.9) * 0.7);
    col = 1.0 - exp(-col * 1.25);
    col += (hash2(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
}`;

const COPY_FRAG = /* glsl */`
precision highp float;
varying vec2 vNdc;
uniform sampler2D uTex;
uniform vec3 uBg;
uniform float uVis;
void main() {
    vec3 c = texture2D(uTex, vNdc * 0.5 + 0.5).rgb;
    // Melt into the page color at the top and bottom of the stage
    gl_FragColor = vec4(uBg * (1.0 - 0.3 * uVis) + c * uVis, 1.0);
}`;

const DUST_VERT = /* glsl */`
attribute vec3 aText;
attribute vec4 aSeed;
attribute float aLum;
uniform float uTime, uEnter, uFall, uGone, uCrush, uBirth, uPx, uYaw, uPitch, uSpan, uInk;
uniform vec3 uMouse;
uniform vec2 uOff;
varying vec3 vCol;
varying float vA;
const float TAU = 6.2831853;

vec3 ramp(float t) {
    vec3 a = vec3(0.24, 0.34, 1.0), b = vec3(0.62, 0.24, 1.0), c = vec3(0.98, 0.52, 1.0), d = vec3(1.0, 0.95, 1.0);
    return t < 0.4 ? mix(a, b, t / 0.4) : t < 0.75 ? mix(b, c, (t - 0.4) / 0.35) : mix(c, d, (t - 0.75) / 0.25);
}

void main() {
    // 1. Portrait: a relief that turns towards the pointer
    vec3 f = position;
    float cy = cos(uYaw), sy = sin(uYaw), cx = cos(uPitch), sx = sin(uPitch);
    f = vec3(f.x * cy + f.z * sy, f.y, -f.x * sy + f.z * cy);
    f = vec3(f.x, f.y * cx - f.z * sx, f.y * sx + f.z * cx);
    f += 0.03 * sin(uTime * 1.3 + aSeed.xyz * 40.0);
    float sz = aSeed.w * 2.0 - 1.0, sr = sqrt(1.0 - sz * sz);
    vec3 rnd = vec3(cos(aSeed.z * TAU) * sr, sz, sin(aSeed.z * TAU) * sr);
    float in1 = smoothstep(aSeed.w * 0.5, aSeed.w * 0.5 + 0.5, uEnter);
    f += rnd * (1.0 - in1) * (6.0 + 9.0 * aSeed.x);

    // 2. Fall: outer dust goes first, everything ends up orbiting in the disk
    float delay = 0.5 * aSeed.x;
    float c = smoothstep(delay, delay + 0.5, uFall);
    float rd = 2.8 + 6.2 * pow(aSeed.y, 1.6);
    float an = aSeed.z * TAU - uTime * 2.6 / pow(rd, 1.5);
    vec3 orbit = vec3(cos(an) * rd, (aSeed.w - 0.5) * 0.22, sin(an) * rd);
    vec3 p = mix(f, orbit, c);
    float tw = c * (1.0 - c) * 5.0;
    p.xz = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * p.xz;
    p *= 1.0 - uCrush;

    // 3. Rebirth: blown out of the center, then every grain finds its letter
    float bd = 0.35 * aSeed.y;
    float e = smoothstep(bd, bd + 0.65, uBirth);
    vec3 blast = rnd * sin(e * 3.14159) * (3.5 + 11.0 * aSeed.x);
    vec3 t = aText * e + blast + vec3(0.0, 0.0, 0.05 * sin(uTime * 1.6 + aSeed.x * 50.0));
    float born = step(0.0001, uBirth);
    p = mix(p, t, born);

    // The pointer pushes grains away
    vec2 m = p.xy - uMouse.xy;
    float md = length(m), push = exp(-md * md * 1.1) * uMouse.z;
    p.xy += normalize(m + 1e-4) * push * 1.1;
    p.z += push * 2.2 * (aSeed.w - 0.2);

    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_Position.xy += uOff * gl_Position.w;
    float size = mix(0.034 + 0.02 * aLum, 0.046, c);
    size = mix(size, 0.05 + 0.05 * (1.0 - e), born);
    gl_PointSize = max(1.0, uPx * size / -mv.z);

    float hue = mix(clamp(aLum * 0.72 + f.x * 0.05 + 0.04, 0.0, 0.9), 1.0 - aSeed.y * 0.9, c);
    float th = clamp(0.46 + aText.x / uSpan * 0.8 + (aText.y - 0.5) * 0.04, 0.06, 0.8);
    vCol = mix(ramp(hue), mix(ramp(th), vec3(1.0), 0.08 + 0.6 * (1.0 - e)), born);
    float faceA = (0.10 + 0.46 * aLum) * (0.25 + 0.75 * in1);
    vA = mix(mix(faceA, 0.34, c) * (1.0 - uGone), uInk, born);
}`;

const DUST_FRAG = /* glsl */`
precision highp float;
varying vec3 vCol;
varying float vA;
void main() {
    vec2 q = gl_PointCoord - 0.5;
    float a = smoothstep(0.5, 0.12, length(q)) * vA;
    gl_FragColor = vec4(vCol * a, a);
}`;

// ---------- Scene ----------
async function run(THREE) {
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    const N = small ? 34000 : 70000;
    const FOV = 45;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.autoClear = false;
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

    // Black hole pass: rendered to a smaller target and scaled up
    const off = new THREE.Vector2();   // composition offset, so the copy has room
    const target = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const hole = new THREE.ShaderMaterial({
        vertexShader: HOLE_VERT, fragmentShader: HOLE_FRAG, depthTest: false, depthWrite: false,
        uniforms: {
            uCam: { value: camera.matrixWorld }, uCamPos: { value: camera.position }, uTan: { value: new THREE.Vector2() }, uOff: { value: off },
            uTime: { value: 0 }, uMass: { value: 0 }, uDisk: { value: 0 }, uFlash: { value: 0 }
        }
    });
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#0e0326';
    const bgInt = parseInt(bg.slice(1), 16);
    const copy = new THREE.ShaderMaterial({
        vertexShader: HOLE_VERT, fragmentShader: COPY_FRAG, depthTest: false, depthWrite: false,
        uniforms: {
            uTex: { value: target.texture }, uVis: { value: 0 },
            uBg: { value: new THREE.Vector3((bgInt >> 16) / 255, ((bgInt >> 8) & 255) / 255, (bgInt & 255) / 255) }
        }
    });
    const scene1 = new THREE.Scene(), scene2 = new THREE.Scene(), scene3 = new THREE.Scene();
    for (const [s, m] of [[scene1, hole], [scene2, copy]]) {
        const mesh = new THREE.Mesh(quad, m);
        mesh.frustumCulled = false;
        s.add(mesh);
    }

    // Particles
    const geo = new THREE.BufferGeometry();
    const seeds = new Float32Array(N * 4).map(() => Math.random());
    const { pos, lum } = await sampleFace(N);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aLum', new THREE.BufferAttribute(lum, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    const textAttr = new THREE.BufferAttribute(new Float32Array(N * 3), 3);
    geo.setAttribute('aText', textAttr);
    const dust = new THREE.ShaderMaterial({
        vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, transparent: true, depthTest: false, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        uniforms: {
            uTime: { value: 0 }, uEnter: { value: 0 }, uFall: { value: 0 }, uGone: { value: 0 }, uCrush: { value: 0 },
            uBirth: { value: 0 }, uPx: { value: 1 }, uSpan: { value: 12 }, uInk: { value: 0.6 }, uYaw: { value: 0 }, uPitch: { value: 0 }, uOff: { value: off }, uMouse: { value: new THREE.Vector3(99, 99, 0) }
        }
    });
    const points = new THREE.Points(geo, dust);
    points.frustumCulled = false;
    scene3.add(points);

    const u = dust.uniforms, hu = hole.uniforms;
    const lines = Array.from(section.querySelectorAll('.sx-void-line'));
    const end = section.querySelector('.sx-void-end');
    const tune = makeTuner();
    let W = 0, H = 0, dist = 16, quality = small ? 0.75 : 0.7, viewW = 1;

    function size() {
        W = canvas.clientWidth;
        H = canvas.clientHeight;
        if (!W || !H) return;
        const dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.5);
        renderer.setPixelRatio(dpr);
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        const tan = Math.tan(FOV * Math.PI / 360);
        dist = W / H < 1 ? mix(22, 16, clamp01((W / H - 0.45) / 0.55)) : 16;
        viewW = 2 * dist * tan * camera.aspect;
        camera.updateProjectionMatrix();
        hu.uTan.value.set(tan * camera.aspect, tan);
        u.uPx.value = H * dpr / (2 * tan);
        target.setSize(Math.max(2, Math.round(W * quality)), Math.max(2, Math.round(H * quality)));
    }

    async function writeText() {
        try { await document.fonts.load('800 200px Geist'); } catch (e) { /* system font */ }
        const text = sampleText(textAttr.array, N, viewW);
        u.uSpan.value = text.span;
        // Same ink per area on every screen: small letters would burn out to white
        u.uInk.value = Math.min(0.62, 0.62 * text.area / N * 3900);
        textAttr.needsUpdate = true;
    }

    // Pointer, in world units on the z = 0 plane
    const mouse = { x: 0, y: 0, on: 0, nx: 0, ny: 0 };
    const track = (e) => {
        const r = canvas.getBoundingClientRect();
        mouse.nx = ((e.clientX - r.left) / r.width) * 2 - 1;
        mouse.ny = 1 - ((e.clientY - r.top) / r.height) * 2;
        mouse.on = 1;
    };
    section.addEventListener('pointermove', track, { passive: true });
    section.addEventListener('pointerleave', () => { mouse.on = 0; });
    section.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') mouse.on = 0; });
    section.addEventListener('pointercancel', () => { mouse.on = 0; });

    let running = false, last = 0, time = 0, P = null, enter = 0, yaw = 0, pitch = 0, gap = 16, frames = 0;

    function frame(now) {
        if (!running) return;
        const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
        last = now;
        time += dt;

        const r = section.getBoundingClientRect(), vh = window.innerHeight;
        const goal = clamp01(-r.top / Math.max(1, r.height - vh));
        const k = 1 - Math.exp(-dt * 5.5);
        P = P === null ? goal : P + (goal - P) * k;
        enter += (clamp01(1.25 - r.top / vh * 1.4) - enter) * (1 - Math.exp(-dt * 3));

        // Timeline
        const fall = clamp01((P - 0.13) / 0.27);
        const grow = smooth(0.2, 0.38, P);
        const crush = smooth(0.62, 0.69, P);
        const birth = clamp01((P - 0.685) / 0.17);
        const holding = grow * (1 - crush);

        u.uTime.value = hu.uTime.value = time;
        u.uEnter.value = enter;
        u.uFall.value = fall;
        u.uGone.value = smooth(0.34, 0.46, P) * (1 - smooth(0.62, 0.66, P));
        u.uCrush.value = crush;
        u.uBirth.value = birth;
        hu.uMass.value = holding * 1.0;
        hu.uDisk.value = smooth(0.27, 0.43, P) * (1 - smooth(0.655, 0.69, P));
        hu.uFlash.value = smooth(0.63, 0.69, P) * (1 - smooth(0.69, 0.82, P)) * 1.15;
        copy.uniforms.uVis.value = smooth(1, 0.35, r.top / vh) * smooth(0, 0.65, r.bottom / vh);

        // Composition: portrait to the right, hole up and to the left (centered on phones)
        const wide = W > H, early = 1 - smooth(0.2, 0.36, P), late = smooth(0.36, 0.5, P) * (1 - smooth(0.6, 0.7, P));
        off.set(wide ? 0.24 * early - 0.13 * late : 0, wide ? -0.05 * early + 0.05 * late : 0.1 * early + 0.12 * late);

        // Camera: straight on for the portrait and the letters, tilted along the
        // site's diagonal while it circles the hole
        const orbit = smooth(0.18, 0.42, P) * (1 - smooth(0.62, 0.74, P));
        const el = orbit * (0.13 + 0.10 * Math.sin((P - 0.4) * 9)) + orbit * mouse.ny * -0.05;
        const az = orbit * ((P - 0.45) * 2.6 + mouse.nx * 0.18);
        const d = dist * (1 - 0.16 * orbit * smooth(0.4, 0.62, P));
        camera.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
        camera.up.set(0, 1, 0);
        camera.lookAt(0, 0, 0);
        camera.rotateZ(orbit * (W < H ? -0.62 : -0.36));
        camera.updateMatrixWorld();

        const s = 1 - Math.exp(-dt * 4);
        yaw += ((mouse.on ? mouse.nx * 0.6 : Math.sin(time * 0.6) * 0.42) - yaw) * s;
        pitch += ((mouse.on ? -mouse.ny * 0.28 : Math.sin(time * 0.43) * 0.08) - pitch) * s;
        u.uYaw.value = yaw;
        u.uPitch.value = pitch;
        const tan = hu.uTan.value;
        u.uMouse.value.set((mouse.nx - off.x) * tan.x * dist, (mouse.ny - off.y) * tan.y * dist,
            mix(u.uMouse.value.z, mouse.on * (1 - orbit), s));

        // Copy
        const show = [smooth(0.03, 0.08, P) * (1 - smooth(0.24, 0.3, P)), smooth(0.43, 0.48, P) * (1 - smooth(0.6, 0.65, P))];
        lines.forEach((el2, i) => {
            el2.style.opacity = show[i];
            el2.style.transform = 'translate3d(0,' + (1 - show[i]) * 26 + 'px,0)';
        });
        const cta = smooth(0.84, 0.92, P);
        end.style.opacity = cta;
        end.style.transform = 'translate3d(0,' + (1 - cta) * 30 + 'px,0)';
        end.classList.toggle('on', cta > 0.4);

        renderer.setRenderTarget(target);
        renderer.render(scene1, camera);
        renderer.setRenderTarget(null);
        renderer.render(scene2, camera);
        renderer.render(scene3, camera);

        // Trade resolution for smoothness on slower GPUs
        gap += (Math.min(120, dt * 1000) - gap) * 0.06;
        if (++frames > 40 && holding > 0.5) {
            const next = tune(gap, quality);
            if (next !== quality) { quality = next; target.setSize(Math.round(W * quality), Math.round(H * quality)); frames = 10; }
        }
        requestAnimationFrame(frame);
    }

    size();
    await writeText();

    let visible = false;
    const sync = () => {
        const go = visible && !document.hidden;
        if (go && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
        if (!go) running = false;
    };
    new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; sync(); }).observe(section);
    document.addEventListener('visibilitychange', sync);
    let w0 = W, h0 = H, timer = 0;
    new ResizeObserver(() => {
        // Small height changes are the mobile URL bar: ignore them
        if (Math.abs(canvas.clientWidth - w0) < 2 && Math.abs(canvas.clientHeight - h0) < 2) return;
        clearTimeout(timer);
        timer = setTimeout(() => { size(); w0 = W; h0 = H; writeText(); }, 120);
    }).observe(canvas);
    new MutationObserver(writeText).observe(document.documentElement, { attributes: true, attributeFilter: ['data-lang'] });
    canvas.addEventListener('webglcontextlost', () => { running = false; section.classList.remove('is-live'); });
}

// ---------- Samplers ----------
// Photo to relief: brightness gives density and detail, an ellipsoid gives volume
async function sampleFace(n) {
    const img = new Image();
    img.src = './profilepic.jpeg';
    await img.decode();
    const S = 400, HMAX = 334;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, S, S);
    const d = g.getImageData(0, 0, S, S).data;
    const cells = [], cum = [];
    let total = 0;
    const L = new Float32Array(S * S), M = new Uint8Array(S * S);
    for (let i = 0; i < S * S; i++) {
        const R = d[i * 4] / 255, G = d[i * 4 + 1] / 255, B = d[i * 4 + 2] / 255;
        const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
        L[i] = 0.2126 * R + 0.7152 * G + 0.0722 * B;
        M[i] = L[i] > 0.8 && (mx ? (mx - mn) / mx : 0) < 0.2 ? 0 : 1;
    }
    for (let y = 3; y < HMAX; y++) {
        for (let x = 3; x < S - 3; x++) {
            const i = y * S + x;
            if (!M[i] || !M[i - 3] || !M[i + 3] || !M[i - 3 * S]) continue;
            // Local contrast brings out eyes, brows and beard
            const blur = (L[i - 3] + L[i + 3] + L[i - 3 * S] + L[i + 3 * S]) / 4;
            const l = clamp01((L[i] + (L[i] - blur) * 2.2 - 0.1) / 0.68);
            const w = 0.1 + Math.pow(l, 1.5);
            total += w;
            cells.push(x, y, l);
            cum.push(total);
        }
    }
    const pos = new Float32Array(n * 3), lum = new Float32Array(n);
    for (let k = 0; k < n; k++) {
        const t = Math.random() * total;
        let lo = 0, hi = cum.length - 1;
        while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < t) lo = m + 1; else hi = m; }
        const x = cells[lo * 3] + Math.random(), y = cells[lo * 3 + 1] + Math.random(), l = cells[lo * 3 + 2];
        const ex = (x - 214) / 86, ey = (y - 152) / 128, e = ex * ex + ey * ey;
        let z = Math.sqrt(Math.max(0, 1 - e)) * 1.9;
        z += Math.exp(-Math.pow((x - 214) / 13, 2) - Math.pow((y - 172) / 26, 2)) * 0.5;   // nose
        if (y > 250) z = Math.max(z, 0.55 - Math.abs(x - 214) * 0.005);
        pos[k * 3] = (x - 212) * 0.0265;
        pos[k * 3 + 1] = (172 - y) * 0.0265;
        pos[k * 3 + 2] = z + l * 0.3 - 0.8;
        lum[k] = Math.pow(l, 1.25);
    }
    return { pos, lum };
}

function sampleText(out, n, viewW) {
    const narrow = viewW < 11;
    const rows = isSpanish() ? ['HABLEMOS'] : narrow ? ['LET’S', 'TALK'] : ['LET’S TALK'];
    const c = document.createElement('canvas'), W = 1400, F = 240;
    c.width = W;
    c.height = F * rows.length;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.font = '800 ' + F + 'px Geist, system-ui, sans-serif';
    try { g.letterSpacing = '-8px'; } catch (e) { /* optional */ }
    const wide = Math.max(...rows.map(t => g.measureText(t).width));
    const fit = Math.min(1, (W - 40) / wide);
    g.font = '800 ' + F * fit + 'px Geist, system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    rows.forEach((t, i) => g.fillText(t, W / 2, F * fit * 0.86 * (i + 0.6)));
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const px = [];
    let x0 = W, x1 = 0, y0 = c.height, y1 = 0;
    for (let y = 0; y < c.height; y += 2) {
        for (let x = 0; x < W; x += 2) {
            if (d[(y * W + x) * 4 + 3] < 128) continue;
            px.push(x, y);
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
    }
    const k = Math.min(viewW * (narrow ? 0.88 : 0.76), 17) / (x1 - x0);
    for (let i = 0; i < n; i++) {
        const j = ((Math.random() * px.length / 2) | 0) * 2;
        out[i * 3] = (px[j] + Math.random() * 2 - (x0 + x1) / 2) * k;
        out[i * 3 + 1] = ((y0 + y1) / 2 - px[j + 1] - Math.random() * 2) * k + (rows.length > 1 ? 1.3 : narrow ? 0.1 : 0.9);
        out[i * 3 + 2] = (Math.random() - 0.5) * 0.35;
    }
    return { span: (x1 - x0) * k, area: px.length * 2 * k * k };
}
