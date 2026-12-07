'use strict';

/* Home page background: an animated galaxy behind the content. It follows the
   light/dark theme, rests while a game is open or the tab is hidden, draws a
   still frame for reduced-motion visitors, and uses fewer particles on phones
   and low-power machines. */
(function () {
  var LIGHT = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900
    || (navigator.hardwareConcurrency || 8) <= 4;
  var DENSITY = LIGHT ? .35 : 1;

  var TAU = Math.PI * 2;

  function noise(n) { var x = Math.sin(n * 91.73) * 43758.5453; return x - Math.floor(x); }
  function rgba(c, a) { return 'rgba(' + c + ',' + a + ')'; }

  var THEMES = {
    dark: { accent: '184,255,61', ink: '242,245,249', blue: '79,132,255', amber: '255,178,74', pink: '255,93,140', strength: 1 },
    light: { accent: '63,125,0', ink: '30,45,25', blue: '40,90,200', amber: '176,100,0', pink: '190,50,100', strength: 1.15 }
  };

  /* A living spiral galaxy on the graphics card. Every particle is moved
     each frame: disc stars orbit faster near the centre, while gas and young
     stars are born in the arms, flow ahead of them and fade, so the arms keep
     their shape without being a spinning picture. */
  var GALAXY_VS = [
    'attribute vec4 a;',   // radius, angle, height, kind
    'attribute vec3 b;',   // size, seed, alpha
    'attribute vec3 col;',
    'uniform float t, scale, dark, fade;',
    'uniform vec2 view, centre, look;',
    'uniform float radius, lean;',
    'varying vec4 vColor;',
    'varying float vKind, vSeed;',
    'varying vec2 vDrift;',
    'void main() {',
    '  float r = a.x, ang = a.y, h = a.z, kind = a.w, seed = b.y;',
    '  float alpha = b.z, size = b.x;',
    '  vec2 pos; float depth = 0.0;',
    '  if (kind > 6.5 && kind < 7.5) {',                       // distant sky
    '    pos = vec2(fract(r + t * 0.0012 * (1.0 + seed * 3.0)), ang) * view + look * (4.0 + seed * 22.0);',
    '    alpha *= 0.55 + 0.45 * sin(t * (0.8 + seed * 3.0) + seed * 40.0);',
    '  } else if (kind > 7.5) {',                              // shooting star
    '    float cycle = floor(t / 5.0), age = mod(t, 5.0) / 1.1;',
    '    float rx = fract(sin(cycle * 12.9898) * 43758.5453), ry = fract(sin(cycle * 78.233) * 24634.6345);',
    '    pos = view * vec2(0.08 + rx * 0.7, ry * 0.5) + view.x * 0.26 * age * vec2(1.0, 0.55) - seed * 190.0 * vec2(0.876, 0.482);',
    '    alpha *= age < 1.0 ? sin(age * 3.14159) * (1.0 - seed) : 0.0;',
    '  } else {',
    '    if (kind < 0.5) {',                                   // disc star
    '      ang += t * 0.11 / (r + 0.15);',
    '      h += 0.004 * sin(t * 0.9 + seed * 50.0);',
    '    } else if (kind < 3.5) {',                            // 1 arm star, 2 gas, 3 dust
    '      float life = kind < 1.5 ? 7.0 + seed * 9.0 : 16.0 + seed * 14.0;',
    '      float age = fract(t / life + seed * 7.31);',
    '      float travel = kind < 1.5 ? 0.85 : 0.45;',
    '      ang += t * 0.045 + (age - 0.4) * travel / (r * 1.6 + 0.45);',
    '      r *= 1.0 + 0.045 * (age - 0.5);',
    '      alpha *= smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(0.65, 1.0, age));',
    '    } else if (kind < 4.5) {',                            // bulge swarm
    '      ang += t * (0.22 + seed * 0.5) / (r * 5.0 + 0.5);',
    '      h *= cos(t * (0.3 + seed) + seed * 30.0);',
    '    } else if (kind < 5.5) {',                            // twinkling giant
    '      ang += t * 0.045;',
    '      alpha *= pow(0.5 + 0.5 * sin(t * (0.7 + seed * 2.0) + seed * 60.0), 3.0);',
    '    }',                                                   // 6: core glow
    '    float el = 0.50 + 0.07 * sin(t * 0.06) + look.y * 0.12;',
    '    ang += look.x * 0.12;',
    '    float x = r * cos(ang), z = r * sin(ang);',
    '    float y = z * sin(el) - h * cos(el);',
    '    depth = z * cos(el) + h * sin(el);',
    '    float persp = 2.7 / (2.7 - depth);',
    '    vec2 q = vec2(x, y) * persp;',
    '    float c = cos(lean), s = sin(lean);',
    '    pos = centre + vec2(q.x * c - q.y * s, q.x * s + q.y * c) * radius;',
    '    size *= persp * radius / 700.0;',
    '    if (kind < 5.5 && (kind < 1.5 || kind > 3.5)) alpha *= 0.75 + 0.25 * sin(t * (1.0 + seed * 4.0) + seed * 90.0);',
    '  }',
    '  gl_Position = vec4(pos.x / view.x * 2.0 - 1.0, 1.0 - pos.y / view.y * 2.0, 0.0, 1.0);',
    '  gl_PointSize = max(1.0, size * scale);',
    '  vec3 tone = dark > 0.5 ? col : col * col * 0.62;',
    '  vColor = vec4(tone, alpha * fade);',
    '  vKind = kind; vSeed = seed;',
    '  vDrift = 2.2 * vec2(sin(t * 0.045 + seed * 6.28), cos(t * 0.033 + seed * 6.28));',
    '}'
  ].join('\n');

  var GALAXY_FS = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'varying vec4 vColor;',
    'varying float vKind, vSeed;',
    'varying vec2 vDrift;',
    'float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    'float value(vec2 p) {',
    '  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
    '}',
    'void main() {',
    '  vec2 p = gl_PointCoord * 2.0 - 1.0;',
    '  float d = length(p), a;',
    '  if (vKind > 1.5 && vKind < 3.5) {',                     // billowing cloud
    '    vec2 q = p * 2.1 + vSeed * 17.0 + vDrift;',
    '    float n = value(q) * 0.62 + value(q * 2.3 - vDrift * 1.7) * 0.38;',
    '    a = (1.0 - smoothstep(0.1, 1.0, d)) * smoothstep(0.28, 0.82, n);',
    '  } else if (vKind > 4.5 && vKind < 5.5) {',              // star with rays
    '    float rays = max(0.0, 1.0 - abs(p.x) * 14.0) * (1.0 - abs(p.y)) + max(0.0, 1.0 - abs(p.y) * 14.0) * (1.0 - abs(p.x));',
    '    a = min(1.0, rays * 0.7 + (1.0 - smoothstep(0.0, 0.3, d)));',
    '  } else if (vKind > 5.5 && vKind < 6.5) {',
    '    a = pow(max(0.0, 1.0 - d), 2.2);',
    '  } else {',
    '    a = 1.0 - smoothstep(0.35, 1.0, d);',
    '  }',
    '  a *= vColor.a;',
    '  gl_FragColor = vec4(vColor.rgb * a, a);',
    '}'
  ].join('\n');

  var sky = null; // one WebGL context, reused across resizes
  var pointer = [0, 0];
  window.addEventListener('pointermove', function (event) {
    pointer[0] = event.clientX / window.innerWidth - .5;
    pointer[1] = event.clientY / window.innerHeight - .5;
  }, { passive: true });

  function buildGalaxy() {
    var canvas = document.createElement('canvas');
    var gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, failIfMajorPerformanceCaveat: true });
    if (!gl) return null;
    var program = gl.createProgram();
    [[gl.VERTEX_SHADER, GALAXY_VS], [gl.FRAGMENT_SHADER, GALAXY_FS]].forEach(function (part) {
      var shader = gl.createShader(part[0]);
      gl.shaderSource(shader, part[1]);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    canvas.addEventListener('webglcontextlost', function () { sky = null; }); // rebuilt on the next frame
    var data = [], groups = {}, seed = 1;
    var rand = function () { return noise(seed++); };
    var bell = function () { return (rand() + rand() + rand() - 1.5) / 1.5; };
    var BLUE = [.42, .62, 1], ICE = [.82, .9, 1], WHITE = [1, .97, .92], GOLD = [1, .76, .38], PINK = [1, .38, .66], RED = [1, .55, .36], VIOLET = [.62, .45, 1];
    function put(r, angle, height, kind, size, alpha, color) {
      data.push(r, angle, height, kind, size, rand(), alpha, color[0], color[1], color[2]);
    }
    function group(name, count, make) {
      var first = data.length / 10;
      if (count > 200) count = Math.round(count * DENSITY);
      for (var i = 0; i < count; i++) make(i);
      groups[name] = [first, data.length / 10 - first];
    }
    // Two major arms and two fainter ones, trailing behind the rotation.
    function armAngle(i, r) { var n = i % 10 < 7 ? i % 2 : 2 + i % 2; return [0, Math.PI, Math.PI * .5, Math.PI * 1.5][n] - Math.log(r / .12) * 2.55; }
    var young = function (r) { var k = rand(); return r < .26 ? GOLD : k > .9 ? PINK : k > .5 ? BLUE : k > .2 ? ICE : WHITE; };

    group('sky', 2200, function () {
      var big = rand() > .985;
      data.push(rand(), rand(), 0, 7, big ? 3.2 : .8 + rand() * 1.3, rand(), .15 + rand() * .55);
      Array.prototype.push.apply(data, rand() > .8 ? (rand() > .5 ? BLUE : GOLD) : WHITE);
    });
    group('gas', 1900, function (i) {
      var r = .13 + Math.pow(rand(), .85) * .84;
      put(r, armAngle(i, r) + bell() * .22, bell() * .012, 2, 34 + rand() * 62, .2 * (1.2 - r * .7),
        r < .27 ? GOLD : rand() > .8 ? VIOLET : rand() > .88 ? PINK : BLUE);
    });
    group('disc', 42000, function () {
      var r = .06 + Math.pow(rand(), .8) * .98;
      put(r, rand() * TAU, bell() * .035 * (1.1 - r), 0, .7 + rand() * rand() * 1.5, .34 * (1.1 - r * .7), r < .35 ? GOLD : rand() > .7 ? RED : ICE);
    });
    group('arms', 68000, function (i) {
      var r = .12 + Math.pow(rand(), .9) * .87;
      put(r, armAngle(i, r) + bell() * bell() * .75 + bell() * .09, bell() * .022 * (1.15 - r), 1,
        rand() > .992 ? 3.6 : .8 + rand() * 1.5, .92 - r * .42, young(r));
    });
    group('dust', 1500, function (i) {
      var r = .15 + rand() * .66;
      put(r, armAngle(i, r) + .27 + bell() * .1, bell() * .008, 3, 12 + rand() * 34, .55 * (1 - r * .45), [0, 0, 0]);
    });
    group('knots', 5200, function (i) {
      var n = Math.floor(i / 52), at = .22 + noise(n + 77) * .68;
      var angle = armAngle(n % 2, at) + (noise(n + 99) - .5) * .12;
      if (i % 52 === 0) put(at, angle, 0, 2, 38 + noise(n) * 30, .75, PINK);
      else put(at + bell() * .022, angle + bell() * .05, bell() * .006, 1, .9 + rand() * 1.7, 1, rand() > .4 ? ICE : PINK);
    });
    group('bulge', 24000, function () {
      var r = Math.pow(rand(), 2.2) * .3;
      put(r, rand() * TAU, bell() * (.014 + r * .22) * (1 - r * 2.4), 4, .7 + rand() * 1.3, .52, rand() > .72 ? WHITE : rand() > .2 ? GOLD : RED);
    });
    group('core', 4, function (i) {
      put(0, 0, 0, 6, [330, 170, 80, 34][i], [.3, .55, .85, 1][i], [GOLD, [1, .85, .6], [1, .94, .8], [1, 1, 1]][i]);
    });
    group('giants', 150, function (i) {
      var r = .15 + rand() * .8;
      put(r, armAngle(i, r) + bell() * .2, bell() * .02, 5, 12 + rand() * 20, 1, rand() > .5 ? ICE : rand() > .5 ? BLUE : WHITE);
    });
    group('comet', 70, function (i) {
      data.push(0, 0, 0, 8, 3.2 - i * .035, i / 70, .95, 1, .97, .9);
    });

    var buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    [['a', 4, 0], ['b', 3, 16], ['col', 3, 28]].forEach(function (spec) {
      var at = gl.getAttribLocation(program, spec[0]);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, spec[1], gl.FLOAT, false, 40, spec[2]);
    });
    var u = {};
    ['t', 'scale', 'dark', 'fade', 'view', 'centre', 'look', 'radius', 'lean'].forEach(function (name) { u[name] = gl.getUniformLocation(program, name); });

    var eased = [0, 0];

    return {
      canvas: canvas,
      render: function (t, W, H, dark) {
        var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        var pw = Math.round(W * dpr), ph = Math.round(H * dpr);
        if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
        eased[0] += (pointer[0] - eased[0]) * .05;
        eased[1] += (pointer[1] - eased[1]) * .05;
        gl.viewport(0, 0, pw, ph);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.uniform1f(u.t, t + 40);
        gl.uniform1f(u.scale, dpr);
        gl.uniform1f(u.dark, dark ? 1 : 0);
        gl.uniform2f(u.view, W, H);
        gl.uniform2f(u.look, eased[0], eased[1]);
        var glow = function () { gl.blendFunc(gl.ONE, dark ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); };
        var draw = function (name) { gl.drawArrays(gl.POINTS, groups[name][0], groups[name][1]); };
        function body(x, y, radius, lean, full) {
          gl.uniform1f(u.fade, full ? 1 : .2);
          gl.uniform2f(u.centre, x, y);
          gl.uniform1f(u.radius, radius);
          gl.uniform1f(u.lean, lean);
          glow();
          draw('gas'); draw('disc'); draw('arms');
          gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); // dust only takes light away
          draw('dust');
          glow();
          draw('knots'); draw('bulge'); draw('core');
          if (full) draw('giants');
        }
        glow();
        gl.uniform1f(u.fade, 1);
        draw('sky');
        body(W * .13, H * .18, Math.max(W, H) * .07, .75, false);
        body(W * .66, H * .43, Math.max(W, H) * .5, -.38, true);
        draw('comet');
      }
    };
  }

  var galaxy = {
    name: 'Galaxy',
    fps: LIGHT ? 30 : 60,
    init: function () {
      if (sky === null) sky = buildGalaxy() || false;
      return {};
    },
    draw: function (ctx, s, t, dt, W, H, c) {
      if (sky === null) sky = buildGalaxy() || false;
      if (!sky) return;
      var dark = c === THEMES.dark;
      [[W * .1, H * .82, c.pink, .09], [W * .96, H * .1, c.blue, .12], [W * .66, H * .43, c.blue, .08]].forEach(function (cloud) {
        var size = Math.max(W, H) * .35;
        var g = ctx.createRadialGradient(cloud[0], cloud[1], 0, cloud[0], cloud[1], size);
        g.addColorStop(0, rgba(cloud[2], cloud[3]));
        g.addColorStop(1, rgba(cloud[2], 0));
        ctx.fillStyle = g;
        ctx.fillRect(cloud[0] - size, cloud[1] - size, size * 2, size * 2);
      });
      sky.render(t, W, H, dark);
      ctx.globalAlpha = (dark ? 1 : .85) * (W < 900 ? .6 : 1);
      ctx.drawImage(sky.canvas, 0, 0, W, H);
      ctx.globalAlpha = 1;
      // Dim the left side so the headline and introduction stay easy to read.
      var veil = ctx.createLinearGradient(0, 0, W * .52, 0);
      veil.addColorStop(0, 'rgba(0,0,0,.62)');
      veil.addColorStop(.65, 'rgba(0,0,0,.45)');
      veil.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, W * .52, H);
      ctx.globalCompositeOperation = 'source-over';
    }
  };

  var canvas = document.createElement('canvas');
  var ctx = canvas.getContext('2d');
  if (!ctx) return;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var W = 0, H = 0, last = 0, clock = 12;

  function paint(dt) {
    ctx.clearRect(0, 0, W, H);
    var light = document.documentElement.getAttribute('data-theme') === 'light';
    galaxy.draw(ctx, null, clock, dt, W, H, THEMES[light ? 'light' : 'dark']);
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(0);
  }

  var running = false, queued = false;

  function onResize() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(function () { queued = false; resize(); });
  }

  function motion() {
    if (calm.matches) running = false;
    else if (!running) { running = true; window.requestAnimationFrame(tick); }
  }

  function tick(now) {
    if (!running) return;
    window.requestAnimationFrame(tick);
    if (now - last < 1000 / galaxy.fps - 2) return;
    var dt = Math.min(.1, (now - last) / 1000);
    last = now;
    var player = document.getElementById('player');
    if ((player && !player.hidden) || document.getElementById('intro') && !document.documentElement.classList.contains('no-intro')) return;
    clock += dt;
    paint(dt);
  }

  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:-1;pointer-events:none';
  document.body.insertBefore(canvas, document.body.firstChild);
  galaxy.init();
  resize();
  window.addEventListener('resize', onResize);
  new MutationObserver(function () { paint(0); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (calm.addEventListener) calm.addEventListener('change', motion);
  motion();
})();
