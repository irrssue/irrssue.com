/* The stones: up to nine quiet 3D pebbles drawn by one small WebGL shader, no
   libraries. They are the menu on the homepage, one per project on Work, and
   the fallen one on the missing page, and they travel from one arrangement to
   the next as the visitor moves between those pages.

   A page asks for them with an element carrying data-stones ("home", "work" or
   "lost"). There is one canvas, one WebGL context and one drawing loop for the
   whole visit: after a soft navigation the canvas moves into the new page's
   element, and on a page without one it is put away and the loop stops.
   Without WebGL (or if the context is lost) the <html> element gets `no-gl`
   and css/stillness.css shows still pictures with the same links. */
(function () {
    'use strict';
    if (!window.SITE_MODERN || window.STONES) return;

    var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
    var FS = [
        'precision highp float;',
        'uniform vec2 res,ctr;uniform float scale,tilt,gy,dk;uniform vec3 P[9],R[9],C[9];uniform vec2 A[9];',
        'mat2 rt(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}',
        'float stone(vec3 p,int i,vec3 c,vec3 r,vec2 a){vec3 q=p-c;q.xz=rt(a.x)*q.xz;q.xy=rt(a.y)*q.xy;float f=float(i)*1.7;',
        ' q.y+=.11*r.y*sin(q.x/r.x*2.1+f)+.07*r.y*sin(q.z/r.z*2.7+f*2.);',
        ' float k0=length(q/r),k1=length(q/(r*r));float d=k0*(k0-1.)/k1;',
        ' return d+.012*sin(5.3*q.x+f)*sin(6.1*q.y+f)*sin(4.7*q.z-f);}',
        'vec2 map(vec3 p){float d=9.,id=0.;for(int i=0;i<9;i++){vec3 r=R[i];if(r.x<.03)continue;float b=length(p-P[i])-max(r.x,max(r.y,r.z))*1.25;if(b>d)continue;float s=b>.3?b:stone(p,i,P[i],r,A[i]);if(s<d){d=s;id=float(i);}}return vec2(d,id);}',
        'float shadow(vec3 o,vec3 l){float k=1.,t=.04;for(int i=0;i<26;i++){float h=map(o+l*t).x;k=min(k,5.*h/t);t+=clamp(h,.04,.25);if(k<.02||t>3.5)break;}return clamp(k,0.,1.);}',
        'float hash(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}',
        /* Whether any stone is near enough to a point of the ground to shade
           it: if none is, the costly part below would only come to nothing. */
        'bool shaded(vec3 o,vec3 above,vec3 l){for(int i=0;i<9;i++){vec3 r=R[i];if(r.x<.03)continue;float far=max(r.x,max(r.y,r.z))*1.25+.05;vec3 m=P[i]-o;float c=dot(m,l),q=sqrt(max(dot(m,m)-c*c,0.));',
        '  if(length(P[i]-above)-far<.3||(c+.2041*q>0.?.9798*q-.2*c:length(m))<far)return true;}return false;}',
        'void main(){vec2 uv=(gl_FragCoord.xy-.5*res)/res.y*scale+ctr;',
        ' vec3 up=vec3(0.,cos(tilt),-sin(tilt)),fw=vec3(0.,-sin(tilt),-cos(tilt)),ro=vec3(uv.x,0.,0.)+up*uv.y-fw*8.;',
        ' vec3 L=normalize(vec3(-.55,.78,.42));float t=3.,d=1.,mn=9.;vec2 m=vec2(9.,0.);',
        ' float px=scale/res.y,hitd=max(.0015,px*.6);',
        /* A ray that passes well clear of every stone needs no marching. */
        ' float near=9.;for(int i=0;i<9;i++){vec3 r=R[i];if(r.x<.03)continue;vec3 oc=P[i]-ro;near=min(near,length(oc-fw*dot(oc,fw))-max(r.x,max(r.y,r.z))*1.25);}',
        ' if(near<px*2.){for(int i=0;i<110;i++){m=map(ro+fw*t);d=m.x;mn=min(mn,d);if(d<hitd||t>13.)break;t+=d*.85;}}',
        ' float tg=(gy-ro.y)/fw.y;vec4 ground=vec4(0.);',
        ' if(tg>0.){vec3 g=ro+fw*tg;vec2 sc=abs(gl_FragCoord.xy/res-.5);float fade=(1.-smoothstep(1.2,2.6,length(vec2((g.x-ctr.x)*.75,g.z))))*(1.-smoothstep(.34,.495,sc.x))*(1.-smoothstep(.36,.495,sc.y));if(fade>0.&&shaded(g+vec3(0.,.01,0.),g+vec3(0.,.12,0.),L)){float s=shadow(g+vec3(0.,.01,0.),L);float ao=clamp(map(g+vec3(0.,.12,0.)).x/.3,0.,1.);float a=((1.-s)*.2+(1.-ao)*.28)*fade*(1.+dk*1.2);ground=vec4(vec3(.09,.07,.05)*a,a);}}',
        ' if(d<hitd){vec3 p=ro+fw*t;vec2 e=vec2(.002,-.002);',
        '  vec3 n=normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);',
        '  int id=int(m.y+.5);vec3 col=vec3(.8);',
        '  for(int i=0;i<9;i++){if(i==id){col=C[i];}}',
        '  float dif=max(dot(n,L),0.),sh=shadow(p+n*.012,L),ao=clamp(.45+map(p+n*.14).x/.14*.55,0.,1.);',
        '  float sky=.5+.5*n.y;vec3 c=col*(vec3(.40,.39,.38)+vec3(.20,.19,.17)*sky+vec3(.55,.52,.46)*dif*mix(.35,1.,sh))*mix(.68,1.,ao);',
        '  c+=(hash(floor(p*70.))-.5)*.055;c=mix(c,c*.86,smoothstep(.62,.75,hash(floor(p*23.)))*.25);',
        '  gl_FragColor=vec4(c,1.);return;}',
        ' if(mn<px*1.2){float a=1.-mn/(px*1.2);gl_FragColor=vec4(vec3(.5,.45,.39)*a*.7,a*.7)+ground*(1.-a*.7);return;}',
        ' gl_FragColor=ground;}'
    ].join('\n');

    var UNIFORMS = ['res', 'ctr', 'scale', 'tilt', 'gy', 'dk', 'P', 'R', 'C', 'A'];
    var COUNT = 9;
    var TILT = 0.2;
    var TONE = [[0.78, 0.74, 0.66], [0.70, 0.68, 0.63], [0.83, 0.79, 0.70], [0.66, 0.61, 0.54], [0.86, 0.83, 0.76]];
    var CLAY = [0.84, 0.46, 0.32];

    /* A stone: where it is, its three radii, its colour, its turn and lean. */
    function S(x, y, rx, ry, rz, i, turn, lean, z) {
        return { p: [x, y, z || 0], r: [rx, ry, rz], c: TONE[i % 5], a: [turn || 0, lean || 0] };
    }

    /* The homepage cairn, bottom stone first, and the missing page. */
    var CAIRN = [S(0, -1.19, 1.25, 0.36, 0.85, 0, 0.2, 0.02), S(0.07, -0.6, 0.98, 0.3, 0.7, 3, 1.1, -0.05), S(-0.06, -0.08, 0.76, 0.27, 0.58, 2, 2.4, 0.06), S(0.05, 0.38, 0.55, 0.22, 0.44, 1, 0.7, -0.07), S(-0.02, 0.78, 0.36, 0.2, 0.3, 4, 1.9, 0.1)];
    var FALLEN = [S(-0.35, -0.58, 0.7, 0.3, 0.55, 0, 0.3, 0.03), S(-0.33, -0.07, 0.46, 0.22, 0.38, 2, 1.4, -0.06), S(0.98, -0.68, 0.3, 0.2, 0.26, 3, 2.2, 0.45)];
    var SIZES = [[0.42, 0.3, 0.34], [0.34, 0.24, 0.3], [0.4, 0.26, 0.34], [0.3, 0.3, 0.28], [0.36, 0.22, 0.3], [0.38, 0.28, 0.32], [0.33, 0.25, 0.3], [0.39, 0.27, 0.33], [0.31, 0.23, 0.28]];

    /* The camera of each page as the design drew it: the centre, the height in
       world units, the ground, and the size of the box it was drawn in. */
    var FRAMES = {
        home: { wide: { cx: 0.12, cy: -0.2, sc: 3.55, gy: -1.55, w: 700, h: 660 }, tall: { cx: 0.42, cy: -0.22, sc: 3.45, gy: -1.55, w: 390, h: 360 } },
        work: { wide: { cx: 0, cy: -0.02, sc: 1.42, gy: -0.35, w: 1088, h: 170 }, tall: { cx: 0, cy: -0.02, sc: 3, gy: -0.35, w: 390, h: 170 } },
        lost: { wide: { cx: 0.2, cy: -0.3, sc: 2.3, gy: -0.88, w: 600, h: 380 }, tall: { cx: 0.2, cy: -0.35, sc: 2.5, gy: -0.88, w: 390, h: 330 } }
    };

    function row(n, wide, chosen) {
        var spread = wide ? 1.12 : 0.86;
        var out = [];
        for (var j = 0; j < n; j++) {
            var r = SIZES[j];
            var o = S((j - (n - 1) / 2) * spread, -0.35 + r[1] + (j === chosen ? 0.2 : 0), r[0], r[1], r[2], j, j * 1.3, (j % 2 ? 1 : -1) * 0.08);
            if (j === chosen) o.c = CLAY;
            out.push(o);
        }
        return out;
    }

    var root = document.documentElement;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    /* The same condition css/stillness.css uses for the wide composition. */
    var wide = window.matchMedia('(min-width: 1080px), (min-width: 900px) and (min-aspect-ratio: 6/5)');

    var canvas = null;
    var gl = null;
    var parallel = null;
    var program = null;
    var uniforms = null;
    var pending = null;
    var failed = false;
    var lost = false;

    /* Stone state is kept between pages, so the same stones travel to their new
       places. A hidden one waits, tiny, below the ground. */
    function away(i) { return { p: [0, -2.6, 0], r: [0.001, 0.001, 0.001], c: [0.79, 0.75, 0.68], a: [i, 0] }; }
    var now = [];
    for (var n = 0; n < COUNT; n++) now.push(away(n));
    var camera = { cx: 0, cy: 0, sc: 3.6, gy: -1.55 };

    var stage = null;
    var kind = '';
    var items = [];
    var target = null;
    var size = { w: 0, h: 0 };
    var hotCanvas = -1;
    var hotItem = -1;
    var seen = true;
    /* The first arrangement of a visit grows into place under steady labels;
       later ones carry their labels with them. */
    var arriving = true;
    var visits = 0;

    var raf = 0;
    var lastTick = 0;
    var lastDraw = 0;
    var moving = true;
    var dirty = true;
    /* Sharpness at rest, and while something moves. */
    var quality = 1;
    var busy = 1;
    var average = 16.7;
    var settle = 0;
    var drawn = 0;
    var watching = [];

    function flat() {
        root.classList.add('no-gl');
        if (stage) release(stage);
    }

    /* Hands the page back to the stylesheet's still layout. */
    function release(el) {
        el.classList.remove('is-live');
        Array.prototype.forEach.call(el.querySelectorAll('[data-stone]'), function (item) {
            item.style.left = item.style.top = item.style.width = item.style.height = '';
            item.style.removeProperty('--rose');
        });
        if (canvas && canvas.parentNode === el) el.removeChild(canvas);
    }

    /* ---- WebGL ---- */

    function createContext() {
        canvas = document.createElement('canvas');
        canvas.className = 'stage__canvas';
        canvas.setAttribute('aria-hidden', 'true');
        var options = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true };
        try {
            gl = canvas.getContext('webgl', options);
        } catch (error) {
            gl = null;
        }
        if (!gl) return false;
        canvas.addEventListener('webglcontextlost', function (event) {
            event.preventDefault();
            lost = true;
            program = null;
            pending = null;
            stop();
            flat();
        });
        canvas.addEventListener('webglcontextrestored', function () {
            lost = false;
            root.classList.remove('no-gl');
            compile();
            dirty = true;
            start();
        });
        canvas.addEventListener('pointermove', function (event) {
            hotCanvas = hit(event);
            canvas.style.cursor = hotCanvas >= 0 ? 'pointer' : '';
            dirty = true;
        });
        function off() { hotCanvas = -1; dirty = true; }
        canvas.addEventListener('pointerleave', off);
        canvas.addEventListener('pointercancel', off);
        canvas.addEventListener('click', function (event) {
            var found = hit(event);
            if (found >= 0 && items[found]) items[found].click();
        });
        compile();
        return true;
    }

    /* Starts the shader building; pump() takes it from there, so the page is
       never held up where the browser can build in the background. */
    function compile() {
        parallel = gl.getExtension('KHR_parallel_shader_compile');
        var buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        function shader(type, source) {
            var s = gl.createShader(type);
            gl.shaderSource(s, source);
            gl.compileShader(s);
            return s;
        }
        pending = { program: gl.createProgram(), vs: shader(gl.VERTEX_SHADER, VS), fs: shader(gl.FRAGMENT_SHADER, FS), frames: 0 };
        gl.attachShader(pending.program, pending.vs);
        gl.attachShader(pending.program, pending.fs);
        gl.bindAttribLocation(pending.program, 0, 'a');
        gl.linkProgram(pending.program);
    }

    function pump() {
        if (!pending) return;
        if (parallel) {
            if (!gl.getProgramParameter(pending.program, parallel.COMPLETION_STATUS_KHR)) return;
        } else if (++pending.frames < 3) {
            return;
        }
        var built = pending;
        pending = null;
        if (!gl.getProgramParameter(built.program, gl.LINK_STATUS)) {
            failed = true;
            if (!lost) console.error('stones: ' + (gl.getShaderInfoLog(built.fs) || gl.getProgramInfoLog(built.program)));
            stop();
            flat();
            return;
        }
        gl.deleteShader(built.vs);
        gl.deleteShader(built.fs);
        program = built.program;
        gl.useProgram(program);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        uniforms = {};
        UNIFORMS.forEach(function (name) {
            uniforms[name] = gl.getUniformLocation(program, name.length === 1 ? name + '[0]' : name);
        });
        root.classList.remove('stones-wait');
        attach();
    }

    /* ---- The page on screen ---- */

    function frameOf() {
        return FRAMES[kind][wide.matches ? 'wide' : 'tall'];
    }

    /* The arrangement without anything pointed at. */
    function resting() {
        if (kind === 'home') return CAIRN;
        if (kind === 'lost') return FALLEN;
        return row(items.length, wide.matches, -1);
    }

    function chosen() {
        return stage ? Number(stage.getAttribute('data-selected')) || 0 : 0;
    }

    function hot() {
        return hotCanvas >= 0 ? hotCanvas : hotItem;
    }

    function wanted() {
        if (kind === 'work') return row(items.length, wide.matches, chosen());
        var base = resting();
        var h = hot();
        if (kind !== 'home' || h < 0) return base;
        /* The stone pointed at lifts, with everything resting on it. */
        return base.map(function (b, j) {
            return j < h ? b : { p: [b.p[0], b.p[1] + 0.17, b.p[2]], r: b.r, c: j === h ? CLAY : b.c, a: b.a };
        });
    }

    /* Chooses the camera for the space the page gives: as the design drew it,
       drawn smaller or shifted where a label would otherwise be cut off. */
    function fit() {
        if (!stage) return;
        var box = stage.getBoundingClientRect();
        size.w = box.width;
        size.h = box.height;
        if (size.w < 8 || size.h < 8) return;
        var frame = frameOf();
        var W = size.w;
        var H = size.h;
        var f = Math.min(H / frame.sc, W / (frame.sc * frame.w / frame.h));
        var cx = frame.cx;
        if (kind === 'work') {
            var stones = resting();
            var left = Infinity;
            var right = -Infinity;
            stones.forEach(function (s) {
                left = Math.min(left, s.p[0] - s.r[0] * 1.15);
                right = Math.max(right, s.p[0] + s.r[0] * 1.15);
            });
            var across = (W - 8) / (right - left);
            /* Below the wide composition: the design's size where there is
               room, never so small as the box's height alone would make it. */
            f = wide.matches ? Math.min(H / frame.sc, across)
                : Math.min(H / 1.5, across, 90, Math.max(W / (frame.sc * frame.w / frame.h), Math.min(across, 52)));
        } else if (kind === 'home') {
            var widths = items.map(function (item) {
                var type = parseFloat(window.getComputedStyle(item).fontSize) || 15;
                /* A chosen label's rule grows by 18 design pixels. */
                return item.offsetWidth + (item.classList.contains('is-hot') ? 0 : type * 1.2);
            });
            for (var tries = 0; tries < 80; tries++) {
                var low = -Infinity;
                var high = Infinity;
                for (var j = 0; j < CAIRN.length; j++) {
                    var s = CAIRN[j];
                    low = Math.max(low, s.p[0] + s.r[0] * 1.02 - (W / 2 - 3 - (widths[j] || 0)) / f);
                    high = Math.min(high, s.p[0] - s.r[0] * 1.03 + (W / 2 - 3) / f);
                }
                if (low <= high) {
                    cx = Math.max(low, Math.min(high, cx));
                    break;
                }
                f *= 0.98;
            }
        }
        target = { cx: cx, cy: frame.cy, sc: H / f, gy: frame.gy };
        dirty = true;
    }

    function project(s, cam) {
        var f = size.h / cam.sc;
        var uy = s.p[1] * Math.cos(TILT) - s.p[2] * Math.sin(TILT);
        return { x: size.w / 2 + (s.p[0] - cam.cx) * f, y: size.h / 2 - (uy - cam.cy) * f, rx: s.r[0] * f, ry: Math.max(s.r[1] * f, 7) };
    }

    function hit(event) {
        var box = canvas.getBoundingClientRect();
        var x = event.clientX - box.left;
        var y = event.clientY - box.top;
        var best = -1;
        var close = 1.15;
        if (kind !== 'home') return best;
        function distance(s) {
            var q = project(s, camera);
            return Math.sqrt(Math.pow((x - q.x) / q.rx, 2) + Math.pow((y - q.y) / q.ry, 2));
        }
        /* The chosen stone keeps the pointer while it is over the place it
           rose from, or it would drop, rise and drop again. */
        if (hotCanvas >= 0 && Math.min(distance(now[hotCanvas]), distance(CAIRN[hotCanvas])) < 1) return hotCanvas;
        now.forEach(function (s, i) {
            if (s.r[0] < 0.05 || !items[i]) return;
            var d = distance(s);
            if (d < close) {
                close = d;
                best = i;
            }
        });
        return best;
    }

    /* Keeps each label or button beside (or over) its stone. */
    function place() {
        if (!stage || !target) return;
        if (kind === 'home') {
            var h = hot();
            /* Out of sight nothing travels, so the labels go straight there. */
            var ahead = arriving || !seen;
            var stones = ahead ? wanted() : now;
            var cam = ahead ? target : camera;
            items.forEach(function (item, j) {
                item.classList.toggle('is-hot', j === h);
                var q = project(stones[j], cam);
                var wideness = item.offsetWidth;
                var tall = item.offsetHeight;
                var y = Math.max(tall / 2, Math.min(size.h - tall / 2, q.y));
                item.style.left = Math.max(0, Math.min(size.w - wideness, q.x + q.rx * 1.02)).toFixed(1) + 'px';
                item.style.top = y.toFixed(1) + 'px';
                /* A lifted label still answers where it rose from (the same
                   reason as in hit()). */
                var rose = j >= h && h >= 0 ? Math.max(0, project(CAIRN[j], cam).y - y) : 0;
                item.style.setProperty('--rose', rose.toFixed(1) + 'px');
            });
        } else if (kind === 'work') {
            /* Hit areas stay where the resting and the lifted stone both are. */
            var rest = resting();
            var spread = rest.length > 1 ? project(rest[1], target).x - project(rest[0], target).x : size.w;
            items.forEach(function (item, j) {
                var q = project(rest[j], target);
                var lift = 0.2 * size.h / target.sc;
                var across = Math.max(24, Math.min(spread - 2, Math.max(44, q.rx * 2.3)));
                var down = Math.max(44, q.ry * 2.4 + lift);
                item.style.left = (q.x - across / 2).toFixed(1) + 'px';
                item.style.top = Math.max(0, Math.min(size.h - down, q.y - lift / 2 - down / 2)).toFixed(1) + 'px';
                item.style.width = across.toFixed(1) + 'px';
                item.style.height = down.toFixed(1) + 'px';
            });
        }
    }

    function attach() {
        if (!stage || !program || lost) return;
        stage.insertBefore(canvas, stage.firstChild);
        stage.classList.add('is-live');
        /* The labels change shape when they leave the still layout. */
        fit();
        place();
        dirty = true;
        start();
    }

    function unwatch() {
        watching.forEach(function (undo) { undo(); });
        watching = [];
    }

    function listen(node, type, handler) {
        node.addEventListener(type, handler);
        watching.push(function () { node.removeEventListener(type, handler); });
    }

    /* Picks up the stones' place on the page now shown, if it has one. */
    function scan() {
        var next = document.querySelector('[data-stones]');
        if (stage && stage !== next && canvas && canvas.parentNode === stage) stage.removeChild(canvas);
        unwatch();
        stage = next;
        hotCanvas = hotItem = -1;
        seen = true;
        if (!stage) {
            stop();
            return;
        }
        kind = stage.getAttribute('data-stones');
        items = Array.prototype.slice.call(stage.querySelectorAll('[data-stone]'));
        if (++visits > 1) arriving = false;

        items.forEach(function (item, j) {
            if (kind !== 'home') return;
            function enter() { hotItem = j; dirty = true; }
            function leave() { if (hotItem === j) hotItem = -1; dirty = true; }
            listen(item, 'pointerenter', enter);
            listen(item, 'pointerleave', leave);
            listen(item, 'focus', function () { if (item.matches(':focus-visible')) enter(); });
            listen(item, 'blur', leave);
        });
        if (window.MutationObserver) {
            var selection = new MutationObserver(function () { dirty = true; });
            selection.observe(stage, { attributes: true, attributeFilter: ['data-selected'] });
            watching.push(function () { selection.disconnect(); });
        }
        if (window.ResizeObserver) {
            var sizes = new ResizeObserver(function () { fit(); place(); });
            sizes.observe(stage);
            watching.push(function () { sizes.disconnect(); });
        }
        listen(window, 'resize', function () { fit(); place(); });
        if (window.IntersectionObserver) {
            var view = new IntersectionObserver(function (entries) {
                seen = entries[entries.length - 1].isIntersecting;
                if (seen) { dirty = true; start(); }
                else { if (!pending) stop(); place(); }
            });
            view.observe(stage);
            watching.push(function () { view.disconnect(); });
        }
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fit(); place(); });
        attach();
        start();
    }

    /* ---- Drawing ---- */

    function approach(state, want, f) {
        var gap = 0;
        ['p', 'r', 'c', 'a'].forEach(function (key) {
            for (var j = 0; j < state[key].length; j++) {
                var d = want[key][j] - state[key][j];
                gap = Math.max(gap, Math.abs(d));
                state[key][j] += d * f;
            }
        });
        return gap;
    }

    function step(f) {
        var goal = wanted();
        var gap = 0;
        for (var i = 0; i < COUNT; i++) {
            var want = goal[i];
            if (!want) {
                want = away(i);
                /* A stone that is no longer needed shrinks away just below. */
                want.p = [now[i].p[0], now[i].r[0] > 0.01 ? now[i].p[1] - 0.02 : -2.6, 0];
            }
            var moved = approach(now[i], want, f);
            if (goal[i] || now[i].r[0] > 0.01) gap = Math.max(gap, moved);
        }
        ['cx', 'cy', 'sc', 'gy'].forEach(function (key) {
            var d = target[key] - camera[key];
            gap = Math.max(gap, Math.abs(d));
            camera[key] += d * f;
        });
        return gap;
    }

    /* Draws one set of stones through one camera onto the canvas as it is. */
    function render(stones, cam, breath) {
        var P = new Float32Array(COUNT * 3);
        var R = new Float32Array(COUNT * 3);
        var C = new Float32Array(COUNT * 3);
        var A = new Float32Array(COUNT * 2);
        for (var i = 0; i < COUNT; i++) {
            var s = stones[i] || away(i);
            P.set(s.p, i * 3);
            R.set(s.r, i * 3);
            C.set(s.c, i * 3);
            A.set(s.a, i * 2);
            if (breath != null) {
                P[i * 3 + 1] += Math.sin(breath * 0.8 + i * 0.9) * 0.006 * i;
                A[i * 2] += Math.sin(breath * 0.22 + i) * 0.22;
            }
        }
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(uniforms.res, canvas.width, canvas.height);
        gl.uniform2f(uniforms.ctr, cam.cx, cam.cy);
        gl.uniform1f(uniforms.scale, cam.sc);
        gl.uniform1f(uniforms.tilt, TILT);
        gl.uniform1f(uniforms.gy, cam.gy);
        gl.uniform1f(uniforms.dk, root.getAttribute('data-theme') === 'dark' ? 1 : 0);
        gl.uniform3fv(uniforms.P, P);
        gl.uniform3fv(uniforms.R, R);
        gl.uniform3fv(uniforms.C, C);
        gl.uniform2fv(uniforms.A, A);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        drawn++;
    }

    /* Sharpness adapts to the machine: fewer pixels when frames run long. */
    function resizeCanvas() {
        var k = Math.min(window.devicePixelRatio || 1, 1.6);
        k = Math.min(k, Math.sqrt(1600000 / (size.w * size.h))) * (moving ? Math.min(busy, quality) : quality);
        var w = Math.max(1, Math.round(size.w * k));
        var h = Math.max(1, Math.round(size.h * k));
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
    }

    /* Looks at the frames since the last change of sharpness. In motion a slow
       machine gets fewer pixels quickly and wins them back slowly. */
    function adapt() {
        if (++settle < 8) return;
        if (moving) {
            if (average > 21 && busy > 0.5) { busy = Math.max(0.5, busy * Math.max(0.75, Math.sqrt(16 / average))); settle = 0; }
            else if (average < 17.5 && busy < 1 && settle > 90) { busy = Math.min(1, busy * 1.1); settle = 0; }
        } else if (settle > 40) {
            if (average > 26 && quality > 0.5) { quality = Math.max(0.5, quality * 0.85); settle = 0; }
            else if (average < 19 && quality < 1) { quality = Math.min(1, quality * 1.1); settle = 0; }
        }
    }

    function frame(time) {
        raf = window.requestAnimationFrame(frame);
        if (pending) pump();
        if (!seen && !pending) {
            stop();
            return;
        }
        if (!program || !stage || !stage.isConnected || !target) {
            if (program && stage) fit();
            return;
        }
        var tick = lastTick ? time - lastTick : 16.7;
        lastTick = time;
        var still = reduced.matches;
        /* Long gaps are a hidden or throttled tab, not a slow machine. */
        if (tick < 120) average += (tick - average) * 0.15;
        /* Full rate while something is changing; about thirty frames a second
           is plenty for breathing alone. */
        if (still && !dirty) return;
        if (!still && !dirty && !moving && time - lastDraw < 31) return;
        if (!still && time - lastDraw < 13) return;

        var elapsed = lastDraw ? Math.min(80, time - lastDraw) : 16.7;
        lastDraw = time;
        dirty = false;

        var gap = step(still ? 1 : 1 - Math.pow(1 - 0.075, elapsed / 16.7));
        var moved = moving;
        moving = !still && gap > 0.002;
        if (!moving) arriving = false;
        if (moved !== moving) {
            average = 16.7;
            settle = 0;
        } else if (!still) {
            adapt();
        }
        resizeCanvas();
        render(now, camera, still ? null : time / 1000);
        place();
    }

    function start() {
        /* Out of sight nothing is drawn, but building still has to be seen
           through. */
        if (raf || lost || failed || !gl || !stage || (!seen && !pending) || document.hidden) return;
        lastTick = lastDraw = 0;
        raf = window.requestAnimationFrame(frame);
    }

    function stop() {
        if (raf) window.cancelAnimationFrame(raf);
        raf = 0;
    }

    window.STONES = {
        /* For tests, measurements and for making the still pictures. */
        stats: function () {
            return { gl: !!gl && !lost && !failed, ready: !!program, parallel: !!parallel, quality: Math.round(quality * 100) / 100, moveQuality: Math.round(busy * 100) / 100, frameMs: Math.round(average * 10) / 10, drawn: drawn, size: canvas ? [canvas.width, canvas.height] : null, running: !!raf, moving: moving, page: stage ? kind : null };
        },
        context: function () { return gl; },
        projected: function () {
            return now.map(function (s) { return s.r[0] < 0.05 || !target ? null : project(s, camera); });
        },
        scenes: { cairn: CAIRN, fallen: FALLEN, sizes: SIZES, tones: TONE, clay: CLAY, frames: FRAMES, stone: S },
        picture: function (stones, cam, width, height) {
            if (!program) return null;
            stop();
            canvas.width = width;
            canvas.height = height;
            render(stones, cam, null);
            var url = canvas.toDataURL('image/webp', 0.9);
            dirty = true;
            start();
            return url;
        }
    };

    /* Starting WebGL can hold the page for a moment (longest in a browser that
       was only just opened), so it waits until the page has painted. */
    function afterFirstPaint(then) {
        var done = false;
        function go() {
            if (done) return;
            done = true;
            window.requestAnimationFrame(function () { window.setTimeout(then, 0); });
        }
        try {
            new PerformanceObserver(function (list) {
                if (list.getEntries().some(function (e) { return e.name === 'first-contentful-paint'; })) go();
            }).observe({ type: 'paint', buffered: true });
        } catch (error) {
            window.requestAnimationFrame(go);
        }
        /* Where paint is not reported, or the tab opened in the background. */
        window.setTimeout(go, 1500);
    }

    var asked = false;
    /* A page without stones costs no WebGL at all. */
    function begin() {
        if (asked || !document.querySelector('[data-stones]')) return;
        asked = true;
        afterFirstPaint(function () {
            if (!createContext()) {
                flat();
                return;
            }
            /* Should building take long, the still pictures stand in. */
            window.setTimeout(function () {
                if (!program && !failed) root.classList.add('stones-wait');
            }, 3500);
            scan();
        });
    }

    begin();
    document.addEventListener('pjax:swap', function () {
        if (gl) scan();
        else begin();
    });
    new MutationObserver(function () { dirty = true; }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    if (reduced.addEventListener) reduced.addEventListener('change', function () { dirty = true; });
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) stop();
        else { dirty = true; start(); }
    });
    /* A back-forward restore keeps the page; make sure the loop is running. */
    window.addEventListener('pageshow', function () { dirty = true; start(); });
})();
