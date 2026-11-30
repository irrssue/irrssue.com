/* Sculpture engine: polished 3D objects drawn with small WebGL shaders, no
   libraries.

   Each shape gets its own small program (one big one was far too slow on
   integrated graphics), and a change of shape gets a program for that pair.
   One canvas covers the window for the whole visit, outside #pjax-root, and
   every element carrying data-sculpt has its sculpture painted into its own
   screen area. Soft navigation only swaps the elements: there is never a
   second loop or a second WebGL context.

   Shaders are compiled while the page is already on screen. Where the browser
   can compile in the background it does; elsewhere one program is built at a
   time with frames in between. Without WebGL (or if the context is lost) the
   <html> element gets `no-gl` and the stylesheet shows still pictures. */
(function () {
    'use strict';
    if (!window.SITE_MODERN || window.SCULPT) return;

    var HEAD = [
        'precision highp float;',
        'uniform vec4 vp;uniform float t,hue,mk,lite,play,r2m,fade;uniform mat3 rot;',
        'vec3 pal(float x){return .55+.45*cos(6.28318*(x+vec3(0.,.33,.67)));}',
        'mat2 r2(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}',
        'float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}',
        'float cylz(vec3 p,float r,float h){vec2 d=vec2(length(p.xy)-r,abs(p.z)-h);return min(max(d.x,d.y),0.)+length(max(d,0.));}',
        'float cyly(vec3 p,float r,float h){return cylz(p.xzy,r,h);}',
        'float tor(vec3 p,float R,float r){return length(vec2(length(p.xz)-R,p.y))-r;}',
        'float torz(vec3 p,float R,float r){return tor(p.xzy,R,r);}',
        'float cap(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.))-r;}',
        'float book(vec3 p,float y,float a,float w){vec3 q=p-vec3(0.,y,0.);q.xz*=r2(a);float c=box(q,vec3(w,.2,.7),.06);c=max(c,-box(q-vec3(.12,0.,.12),vec3(w,.12,.7),.01));return min(c,box(q+vec3(.02,0.,0.),vec3(w-.08,.1,.62),.01));}',
        ''
    ].join('\n');

    var SHAPES = {
        /* camera */
        0: 'd=box(p-vec3(0.,-.08,0.),vec3(1.15,.72,.38),.16);d=min(d,box(p-vec3(-.5,.72,0.),vec3(.34,.17,.28),.07));d=min(d,cyly(p-vec3(.7,.73,0.),.15,.07)-.02);' +
            'vec3 q=p-vec3(.14,-.1,.45);d=min(d,cylz(q,.55,.17)-.03);d=max(d,-cylz(q-vec3(0.,0.,.24),.39,.16));d=min(d,length(q+vec3(0.,0.,.12))-.34);d=min(d,torz(q-vec3(0.,0.,.2),.47,.035));',
        /* record */
        1: 'float r=length(p.xy);d=cylz(p,1.22,.045)-.015+.007*sin(r*62.)*step(.48,r);d=min(d,cylz(p-vec3(0.,0.,.07),.4,.03)-.01);d=max(d,-(r-.08));' +
            'd=min(d,cap(p,vec3(1.18,.92,.34),vec3(.62,.2,.17),.055));d=min(d,length(p-vec3(1.18,.92,.3))-.17);',
        /* server */
        2: 'd=box(p,vec3(.76,1.2,.52),.12);vec3 q=p;q.y=mod(p.y+.2,.4)-.2;' +
            'if(abs(p.y)<1.02){d=max(d,-box(q-vec3(-.12,0.,.54),vec3(.46,.055,.12),.02));d=min(d,length(vec3(p.x-.52,q.y,p.z-.53))-.055);}',
        /* books */
        3: 'd=min(book(p,-.62,-.18,1.12),book(p,-.14,.26,.98));d=min(d,book(p,.34,-.06,.86));d=min(d,cap(p,vec3(-.85,.65,.28),vec3(.62,.65,-.2),.085));d=min(d,cap(p,vec3(.62,.65,-.2),vec3(.9,.65,-.29),.035));',
        /* globe */
        4: 'd=length(p)-.8;d=min(d,tor(p,.82,.025));d=min(d,tor(p-vec3(0.,.45,0.),.69,.022));d=min(d,tor(p+vec3(0.,.45,0.),.69,.022));d=min(d,torz(p,.82,.022));d=min(d,torz(p.zyx,.82,.022));' +
            'vec3 q=p;q.xy*=r2(.45);d=min(d,tor(q,1.3,.04));d=min(d,length(q-vec3(cos(t)*1.3,0.,sin(t)*1.3))-.15);',
        /* ribbon */
        6: 'float f=max(abs(p.x)-.62,abs(p.y)-1.12);f=max(f,-(p.y+.55+abs(p.x)*.9)*.74);d=max(f,abs(p.z)-.15)-.06;',
        /* envelope */
        7: 'd=box(p,vec3(1.24,.82,.14),.08);d=min(d,cap(p,vec3(-1.14,.72,.17),vec3(0.,-.08,.22),.055));d=min(d,cap(p,vec3(1.14,.72,.17),vec3(0.,-.08,.22),.055));' +
            'd=min(d,cap(p,vec3(-1.14,-.72,.15),vec3(-.4,-.08,.17),.035));d=min(d,cap(p,vec3(1.14,-.72,.15),vec3(.4,-.08,.17),.035));',
        /* speech bubble */
        8: 'd=box(p-vec3(0.,.18,0.),vec3(1.2,.8,.32),.32);d=min(d,cap(p,vec3(-.45,-.45,0.),vec3(-.85,-1.1,0.),.13));' +
            'd=min(d,length(p-vec3(-.52,.18,.34))-.15);d=min(d,length(p-vec3(0.,.18,.34))-.15);d=min(d,length(p-vec3(.52,.18,.34))-.15);',
        /* laptop */
        9: 'd=box(p-vec3(0.,-.62,.28),vec3(1.2,.07,.72),.04);vec3 q=p-vec3(0.,-.57,-.46);q.yz*=r2(-.22);' +
            'float s=box(q-vec3(0.,.8,0.),vec3(1.2,.78,.06),.05);s=max(s,-box(q-vec3(0.,.8,.08),vec3(1.06,.64,.05),.02));d=min(d,s);' +
            'vec3 k=p-vec3(0.,-.53,.22);k.x=mod(k.x+.11,.22)-.11;k.z=mod(k.z+.11,.22)-.11;d=min(d,max(box(k,vec3(.075,.04,.075),.02),box(p-vec3(0.,-.53,.2),vec3(1.0,.08,.44),.01)));',
        /* planet */
        10: 'd=length(p)-.72;vec3 q=p;q.xy*=r2(.38);q.yz*=r2(-.2);d=min(d,max(abs(length(q.xz)-1.16)-.17,abs(q.y)-.022)-.012);' +
            'd=min(d,length(p-vec3(cos(t*.8)*1.2,.75,sin(t*.8)*.6))-.15);d=min(d,length(p-vec3(-cos(t*.6)*1.1,-.8,-sin(t*.6)*.6))-.1);',
        /* news tile */
        11: 'd=box(p,vec3(1.02,1.02,.22),.2);d=min(d,cap(p,vec3(0.,-.55,.27),vec3(0.,0.,.27),.12));d=min(d,cap(p,vec3(0.,0.,.27),vec3(-.46,.55,.27),.12));d=min(d,cap(p,vec3(0.,0.,.27),vec3(.46,.55,.27),.12));',
        /* graduation cap */
        12: 'vec3 q=p-vec3(0.,.28,0.);q.xz*=r2(.785);d=box(q,vec3(.92,.07,.92),.03);d=min(d,cyly(p-vec3(0.,-.14,0.),.6,.34)-.05);' +
            'd=min(d,cap(p,vec3(0.,.38,0.),vec3(1.02,.34,.5),.03));d=min(d,cap(p,vec3(1.02,.34,.5),vec3(1.06,-.45,.52),.035));d=min(d,length(p-vec3(1.06,-.58,.52))-.14);',
        /* projects folder: back with tab, two pages inside, front flap with four app tiles */
        13: 'd=box(p-vec3(0.,-.04,-.26),vec3(1.14,.8,.08),.07);d=min(d,box(p-vec3(-.62,.8,-.26),vec3(.46,.16,.08),.07));' +
            'vec3 a=p-vec3(.14,.27,-.07);a.xy*=r2(.09);float c=box(a,vec3(.84,.66,.035),.03);if(c<d){d=c;m=hue+.42;}' +
            'vec3 b=p-vec3(-.1,.12,.09);b.xy*=r2(-.08);c=box(b,vec3(.86,.66,.035),.03);if(c<d){d=c;m=hue+.68;}' +
            'vec3 f=p-vec3(0.,-.8,.22);f.yz*=r2(.22);d=min(d,box(f-vec3(0.,.56,0.),vec3(1.16,.56,.08),.07));' +
            'vec3 k=f-vec3(0.,.56,.11);k.xy=abs(k.xy)-.17;c=box(k,vec3(.125,.125,.05),.045);if(c<d){d=c;m=hue+.5;}'
    };

    /* Squared radius of the ball each shape fits in, so empty pixels are skipped early. */
    var BALL = { 0: 2.9, 1: 3.1, 2: 2.8, 3: 2.6, 4: 2.3, 6: 2.1, 7: 2.5, 8: 2.9, 9: 2.8, 10: 2.3, 11: 2.4, 12: 2.4, 13: 2.9 };

    /* Captions; the same list is rendered by the server (src/lib/sculptures.js). */
    var NAMES = { 1: 'Record · now playing', 2: 'Server · homelab', 3: 'Books · writing', 4: 'Globe · exploring the world', 6: 'Ribbon · bookmarks', 7: 'Envelope · Baremail', 8: 'Speech bubble · Snapsher and AI', 9: 'Laptop · macOS notes', 10: 'Planet · Solar System', 11: 'News tile · Minimal HackerNews', 12: 'Cap · Thadar.com', 13: 'Folder · projects' };

    var MAIN = [
        'void main(){',
        ' vec2 uv=(gl_FragCoord.xy-vp.xy)/vp.zw*2.-1.;uv.x*=vp.z/vp.w;',
        ' vec3 ro=vec3(0.,0.,4.8),rd=normalize(vec3(uv,-3.));',
        ' float b=dot(ro,rd),c=dot(ro,ro)-r2m;if(b*b-c<0.){gl_FragColor=vec4(0.);return;}',
        ' float d=-b-sqrt(b*b-c),far=-b+sqrt(b*b-c),mind=9.;vec2 h=vec2(9.,-1.);bool hit=false;vec3 o=rot*ro,r=rot*rd;',
        ' for(int i=0;i<52;i++){h=map(o+r*d);mind=min(mind,h.x);if(h.x<.004){hit=true;break;}d+=h.x*.8;if(d>far)break;}',
        ' if(!hit){float a=exp(-mind*13.)*.18;gl_FragColor=vec4(pal(hue+.12)*a,a)*fade;return;}',
        ' vec3 p=o+r*d;vec2 e=vec2(1.,-1.)*.005;',
        ' vec3 n=normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);',
        ' float ao=clamp(map(p+n*.16).x/.16,0.,1.);',
        ' vec3 wn=n*rot,ref=reflect(rd,wn);',
        ' float base_h=h.y<0.?hue:h.y;',
        ' vec3 sky=mix(vec3(.03,.03,.06),vec3(1.),pow(clamp(ref.y*.5+.5,0.,1.),1.7));',
        ' float vary=h.y<0.?1.:.16;vec3 ir=pal(base_h+(ref.x*.28+ref.y*.14+wn.z*.16)*vary);',
        ' vec3 col=mix(sky,ir,.6);',
        ' col+=smoothstep(.74,1.,sin(ref.y*7.+ref.x*3.+t*.4))*.3;',
        ' col+=pow(max(dot(ref,normalize(vec3(.6,.7,.45))),0.),26.)*1.1;',
        ' col=mix(col,ir*1.35,pow(1.-max(dot(wn,-rd),0.),3.)*.7);',
        ' col*=.42+.58*ao;col=mix(col,col*.6+.42,lite*.4);',
        ' gl_FragColor=vec4(clamp(col,0.,1.),1.)*fade;}'
    ].join('\n');

    var UNIFORMS = ['vp', 't', 'hue', 'mk', 'lite', 'play', 'r2m', 'fade', 'rot'];

    var root = document.documentElement;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var canvas = null;
    var gl = null;
    var parallel = null;
    var lost = false;
    var programs = {};
    var queue = [];
    var building = [];
    var lastBuild = 0;
    var nodes = [];
    var states = new WeakMap();
    var mouse = { x: 0, y: 0, inside: false };
    var raf = 0;
    var last = 0;
    /* Sharpness adapts to the machine: fewer pixels when frames run long. */
    var quality = 0.9;
    var avg = 20;
    var frames = 0;
    var settle = 0;
    var drawn = 0;
    var signature = '';
    var painted = false;

    function flat() {
        root.classList.remove('gl');
        root.classList.add('no-gl');
    }

    function context() {
        canvas = document.createElement('canvas');
        canvas.className = 'lq-canvas';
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
            stop();
            flat();
        });
        canvas.addEventListener('webglcontextrestored', function () {
            lost = false;
            programs = {};
            queue = [];
            building = [];
            prepare();
            root.classList.remove('no-gl');
            root.classList.add('gl');
            signature = '';
            start();
        });
        document.body.insertBefore(canvas, document.body.firstChild);
        prepare();
        return true;
    }

    /* One triangle that covers the viewport; every sculpture is drawn with it. */
    function prepare() {
        parallel = gl.getExtension('KHR_parallel_shader_compile');
        var buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    }

    /* The program for one shape (a === b) or for a change from a to b. Asking
       for one that does not exist queues it; urgent ones go first. */
    function program(a, b, urgent) {
        var key = a + '_' + b;
        var entry = programs[key];
        if (!entry) {
            entry = programs[key] = { a: a, b: b, state: 'queued', urgent: !!urgent };
            if (urgent) queue.unshift(entry);
            else queue.push(entry);
        } else if (urgent && entry.state === 'queued' && !entry.urgent) {
            entry.urgent = true;
            queue.splice(queue.indexOf(entry), 1);
            queue.unshift(entry);
        }
        return entry;
    }

    function begin(entry) {
        var a = entry.a;
        var b = entry.b;
        function part(name, id) {
            return 'vec2 ' + name + '(vec3 p){float d=9.,m=-1.;' + SHAPES[id] + 'return vec2(d,m);}\n';
        }
        var map = a === b ? 'vec2 map(vec3 p){return SA(p);}\n' : 'vec2 map(vec3 p){vec2 x=SA(p);return vec2(mix(x.x,SB(p).x,mk),x.y);}\n';
        function shader(type, source) {
            var s = gl.createShader(type);
            gl.shaderSource(s, source);
            gl.compileShader(s);
            return s;
        }
        entry.vs = shader(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}');
        entry.fs = shader(gl.FRAGMENT_SHADER, HEAD + part('SA', a) + (a === b ? '' : part('SB', b)) + map + MAIN);
        entry.prog = gl.createProgram();
        gl.attachShader(entry.prog, entry.vs);
        gl.attachShader(entry.prog, entry.fs);
        gl.bindAttribLocation(entry.prog, 0, 'a');
        gl.linkProgram(entry.prog);
        entry.state = 'building';
        building.push(entry);
    }

    function finish(entry) {
        if (!gl.getProgramParameter(entry.prog, gl.LINK_STATUS)) {
            entry.state = 'failed';
            if (!lost) console.error('sculpture ' + entry.a + '/' + entry.b + ': ' + (gl.getShaderInfoLog(entry.fs) || gl.getProgramInfoLog(entry.prog)));
            return;
        }
        entry.u = {};
        UNIFORMS.forEach(function (name) { entry.u[name] = gl.getUniformLocation(entry.prog, name); });
        gl.deleteShader(entry.vs);
        gl.deleteShader(entry.fs);
        entry.state = 'ready';
        signature = '';
    }

    /* Moves compiling along without ever waiting for it where the browser
       allows that. Background pairs wait until nothing urgent is left. */
    function pump(now) {
        for (var i = building.length - 1; i >= 0; i--) {
            var entry = building[i];
            if (parallel && !gl.getProgramParameter(entry.prog, parallel.COMPLETION_STATUS_KHR)) continue;
            building.splice(i, 1);
            finish(entry);
            if (!parallel) { lastBuild = now; return; }
        }
        if (!queue.length) return;
        var next = queue[0];
        var slots = parallel ? (next.urgent ? 3 : 1) : 1;
        var gap = parallel ? 0 : next.urgent ? 60 : 400;
        if (building.length < slots && now - lastBuild >= gap) {
            lastBuild = now;
            begin(queue.shift());
        }
    }

    function stateOf(node) {
        var s = states.get(node);
        if (s) return s;
        var shape = Number(node.getAttribute('data-shape')) || 0;
        var hue = Number(node.getAttribute('data-hue'));
        s = {
            base: shape, baseHue: hue, want: shape, hue: hue, target: hue,
            from: shape, to: shape, k: 1, waiting: 0,
            phase: shape * 1.7, spin: 0, over: false, born: 0,
            morph: node.hasAttribute('data-morph')
        };
        states.set(node, s);
        node.addEventListener('pointerenter', function () { s.over = true; });
        node.addEventListener('pointerleave', function () { s.over = false; });
        node.addEventListener('focus', function () { s.over = node.matches(':focus-visible'); });
        node.addEventListener('blur', function () { s.over = false; });
        return s;
    }

    function playing() {
        var button = document.getElementById('npPlayBtn');
        return !!button && button.getAttribute('aria-pressed') === 'true';
    }

    function caption(node, shape) {
        var cap = node.querySelector('.lq-cap');
        if (cap && NAMES[shape] && cap.textContent !== NAMES[shape]) cap.textContent = NAMES[shape];
    }

    /* Which single shape or pair to draw this frame for a changing sculpture. */
    function shift(node, s, dt, still, music) {
        /* While music plays, the sculpture on the reading pages is the record. */
        var want = music && node.hasAttribute('data-record') ? 1 : s.want;
        if (want !== s.to) {
            s.from = s.k > 0.5 ? s.to : s.from;
            s.to = want;
            s.k = s.from === s.to ? 1 : 0;
            s.waiting = 0;
        }
        caption(node, s.to);
        if (s.k >= 1) s.from = s.to;
        if (s.from === s.to) {
            var one = program(s.to, s.to, true);
            return one.state === 'ready' ? { entry: one, a: s.to, b: s.to, k: 0 } : null;
        }
        if (still) {
            var jump = program(s.to, s.to, true);
            if (jump.state === 'ready') {
                s.from = s.to;
                s.k = 1;
                return { entry: jump, a: s.to, b: s.to, k: 0 };
            }
        } else {
            var pair = program(s.from, s.to, true);
            if (pair.state === 'ready') {
                s.k = Math.min(1, s.k + Math.min(dt, 80) / 550);
                return { entry: pair, a: s.from, b: s.to, k: s.k * s.k * (3 - 2 * s.k) };
            }
            /* Still compiling: rather than keep the old shape for long, cut
               straight to the new one as soon as that is ready. */
            s.waiting += dt;
            var target = program(s.to, s.to, true);
            if (s.waiting > 600 && target.state === 'ready') {
                s.from = s.to;
                s.k = 1;
                return { entry: target, a: s.to, b: s.to, k: 0 };
            }
        }
        var held = program(s.from, s.from, true);
        return held.state === 'ready' ? { entry: held, a: s.from, b: s.from, k: 0 } : null;
    }

    function frame(time) {
        raf = window.requestAnimationFrame(frame);
        pump(time);

        var dt = last ? time - last : 16.7;
        last = time;
        var step = Math.min(dt, 80) / 16.7;
        var still = reduced.matches;
        var frameBox = canvas.getBoundingClientRect();
        var W = frameBox.width;
        var H = frameBox.height;
        if (!W || !H) return;
        var music = playing();
        var light = root.getAttribute('data-theme') === 'light';
        var items = [];
        var marks = [W, H, light, music];

        for (var i = 0; i < nodes.length; i++) {
            var node = nodes[i];
            if (!node.isConnected) continue;
            var r = node.getBoundingClientRect();
            if (r.width < 8 || r.height < 8) continue;
            var x = r.left - frameBox.left;
            var y = r.top - frameBox.top;
            var s = stateOf(node);
            if (y > H || y + r.height < 0 || x > W || x + r.width < 0) continue;
            if (still) s.hue = s.target;
            else s.hue += (s.target - s.hue) * Math.min(1, 0.06 * step);
            var pick;
            if (s.morph) {
                pick = shift(node, s, dt, still, music);
            } else {
                var own = program(s.base, s.base, true);
                pick = own.state === 'ready' ? { entry: own, a: s.base, b: s.base, k: 0 } : null;
            }
            var failed = programs[s.base + '_' + s.base];
            node.classList.toggle('is-flat', !!failed && failed.state === 'failed');
            if (!pick) continue;
            if (!s.born) s.born = time;

            var over = s.over && !still;
            s.spin += over ? 0.045 * step : 0;
            if (!over) s.spin += (Math.round(s.spin / 6.283) * 6.283 - s.spin) * Math.min(1, 0.08 * step);
            /* Every sculpture turns toward the pointer. */
            var follow = mouse.inside && !still;
            var dx = follow ? Math.max(-1, Math.min(1, (mouse.x - r.left - r.width / 2) / 500)) : 0;
            var dy = follow ? Math.max(-1, Math.min(1, (mouse.y - r.top - r.height / 2) / 500)) : 0;
            var clock = still ? 0 : time;
            var record = node.hasAttribute('data-record');
            var tilt = node.hasAttribute('data-pitch') ? Number(node.getAttribute('data-pitch')) : record && !s.morph ? 0.5 : 0.16;
            var grow = over ? 1.06 : 1;
            var pad = parseFloat(getComputedStyle(node).getPropertyValue('--pad')) || 0;
            items.push({
                x: x - r.width * (grow - 1) / 2,
                y: y - r.height * (grow - 1) / 2,
                w: r.width * grow,
                h: (r.height - pad) * grow,
                yaw: Math.sin(clock / 1900 + s.phase) * 0.5 + s.spin - dx * 0.6,
                pitch: tilt + Math.sin(clock / 2300 + s.phase) * 0.08 - dy * 0.35,
                hue: s.hue,
                fade: still ? 1 : Math.min(1, (time - s.born) / 450),
                pick: pick
            });
            marks.push(Math.round(x), Math.round(y), Math.round(r.width), Math.round(r.height), pick.a, pick.b, s.hue.toFixed(3));
        }

        if (!items.length) {
            if (painted) {
                gl.clear(gl.COLOR_BUFFER_BIT);
                painted = false;
                signature = '';
            }
            return;
        }

        /* With reduced motion nothing moves, so draw only when something changed. */
        if (still) {
            var now = marks.join();
            if (now === signature) return;
            signature = now;
        }

        frames++;
        /* Long gaps are a hidden or throttled tab, not a slow machine. */
        if (dt < 120) avg += (dt - avg) * 0.08;
        if (!still && ++settle > 24) {
            if (avg > 34 && quality > 0.5) { quality -= 0.1; settle = 0; }
            else if (avg < 19 && quality < 1.1) { quality += 0.1; settle = 0; }
        }
        var scrolled = marks.join() !== signature;
        if (!still) signature = marks.join();
        if (!still && avg > 26 && frames % 2 && !scrolled) return;
        paint(items, W, H, still ? 0 : time, light, music);
    }

    function paint(items, W, H, time, light, music) {
        var k = Math.min(quality * (W < 500 ? 1.8 : 1), 1500 / W, window.devicePixelRatio > 1 ? window.devicePixelRatio : 1.1);
        var width = Math.round(W * k);
        var height = Math.round(H * k);
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }
        gl.viewport(0, 0, width, height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); /* neighbouring sculptures may overlap */
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        items.forEach(function (o) {
            var P = o.pick.entry;
            var U = P.u;
            gl.useProgram(P.prog);
            var vx = Math.round(o.x * k);
            var vy = Math.round((H - o.y - o.h) * k);
            var vw = Math.round(o.w * k);
            var vh = Math.round(o.h * k);
            gl.viewport(vx, vy, vw, vh);
            gl.uniform4f(U.vp, vx, vy, vw, vh);
            var cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), cx = Math.cos(o.pitch), sx = Math.sin(o.pitch);
            gl.uniformMatrix3fv(U.rot, false, [cy, 0, -sy, sy * sx, cx, cy * sx, sy * cx, -sx, cy * cx]);
            gl.uniform1f(U.t, time / 1000);
            gl.uniform1f(U.lite, light ? 1 : 0);
            gl.uniform1f(U.mk, o.pick.k);
            gl.uniform1f(U.r2m, Math.max(BALL[o.pick.a], BALL[o.pick.b]));
            gl.uniform1f(U.hue, o.hue);
            gl.uniform1f(U.play, music ? 1 : 0);
            gl.uniform1f(U.fade, o.fade);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            drawn++;
        });
        painted = true;
    }

    function start() {
        if (raf || lost || !gl || document.hidden) return;
        last = 0;
        raf = window.requestAnimationFrame(frame);
    }

    function stop() {
        if (raf) window.cancelAnimationFrame(raf);
        raf = 0;
    }

    /* Picks up the sculptures of the page now on screen. */
    function scan() {
        nodes = Array.prototype.slice.call(document.querySelectorAll('[data-sculpt]'));
        signature = '';
        if (!gl) return;
        nodes.forEach(function (node) {
            var s = stateOf(node);
            program(s.base, s.base, true);
        });
    }

    /* Changes what a morphing sculpture shows; no shape means its own again. */
    function aim(node, shape, hue) {
        if (!node) return;
        var s = stateOf(node);
        s.want = shape == null ? s.base : shape;
        s.target = hue == null ? s.baseHue : hue;
    }

    /* Compiles likely changes ahead of time so a first hover does not wait. */
    function warm(pairs) {
        if (!gl || reduced.matches) return;
        pairs.forEach(function (pair) {
            if (pair[0] !== pair[1]) program(pair[0], pair[1], false);
        });
    }

    window.SCULPT = {
        scan: scan,
        aim: aim,
        warm: warm,
        names: NAMES,
        /* For tests and measurements. */
        stats: function () {
            var count = { ready: 0, building: 0, queued: 0, failed: 0 };
            Object.keys(programs).forEach(function (key) { count[programs[key].state]++; });
            return { gl: !!gl && !lost, parallel: !!parallel, quality: Math.round(quality * 10) / 10, frameMs: Math.round(avg * 10) / 10, drawn: drawn, size: canvas ? [canvas.width, canvas.height] : null, programs: count, running: !!raf };
        },
        context: function () { return gl; }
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

    afterFirstPaint(function () {
        if (!context()) {
            flat();
            return;
        }
        root.classList.add('gl');
        scan();
        start();
    });

    window.addEventListener('pointermove', function (event) {
        mouse.x = event.clientX;
        mouse.y = event.clientY;
        mouse.inside = true;
    }, { passive: true });
    function leave(event) {
        if (event.type !== 'pointerup' || event.pointerType !== 'mouse') mouse.inside = false;
    }
    document.documentElement.addEventListener('pointerleave', leave);
    window.addEventListener('pointerup', leave, { passive: true });
    window.addEventListener('pointercancel', leave, { passive: true });
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) stop();
        else start();
    });
    /* A back-forward restore keeps the page; make sure the loop is running. */
    window.addEventListener('pageshow', start);
    document.addEventListener('pjax:swap', scan);
})();
