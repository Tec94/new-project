// The one shader: a slow shimmer like the neck of a pigeon, on the main button only.
// It moves while the button is hovered, focused or pressed. Without WebGL the plain gradient under it stays.
const VERT = 'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision mediump float;varying vec2 u;uniform float t,a;
void main(){vec2 p=vec2(u.x*a,u.y);
float w=sin(p.x*1.1+t*.9+sin(p.y*2.4+t*.7)*.9)+sin(p.x*.6-p.y*1.8-t*.5);
float m=smoothstep(-.6,1.5,w);
vec3 c=mix(vec3(.02,.44,.37),vec3(.36,.25,.74),m);
c=mix(c,vec3(.03,.33,.50),smoothstep(.5,1.,sin(w*2.6+t*.3)*.5+.5)*.55);
c+=.10*pow(max(0.,sin(p.x*1.7-p.y*2.2+t*1.3)),10.);
c*=.86+.20*u.y;gl_FragColor=vec4(c,1.);}`;

export function shine(button) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { antialias: false });
  if (!gl) return button;
  const part = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, part(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, part(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return button;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(prog, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const [T, A] = ['t', 'a'].map((n) => gl.getUniformLocation(prog, n));
  let time = 2, last = 0, frame = 0;
  const draw = () => {
    const w = button.clientWidth, h = button.clientHeight;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    gl.uniform1f(T, time); gl.uniform1f(A, w / Math.max(1, h));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const tick = (now) => {
    if (!button.isConnected || still.matches || !button.matches(':hover, :focus-visible, :active, .busy')) { frame = 0; return; }
    time += Math.min(50, now - last) / 1000; last = now;
    draw();
    frame = requestAnimationFrame(tick);
  };
  const go = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  for (const e of ['pointerenter', 'pointerdown', 'focus']) button.addEventListener(e, go);
  button.prepend(canvas);
  new ResizeObserver(draw).observe(button);
  button.shineGo = go;
  return button;
}
