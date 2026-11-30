uniform vec3 uTint;
uniform vec3 uInk;
uniform float uTheme;
uniform float uLine; // base opacity, at most 0.12
uniform vec3 uPing; // x = segment index, y = how far the ping has travelled (0..1), z = strength

varying float vEnd;
varying float vSeg;

void main() {
  // A "deployment ping": one segment brightens and a short dash travels along it.
  float hit = step(abs(vSeg - uPing.x), 0.5) * uPing.z;
  float head = smoothstep(0.3, 0.0, abs(vEnd - uPing.y)) * hit;
  float alpha = (uLine * (1.0 + hit) + head * 0.8) * step(0.001, uLine);
  vec3 glow = mix(uTint, vec3(1.0), head * 0.6);
  vec3 ink = mix(uInk, uTint, 0.4 + head * 0.6);
  // Same premultiplied trick as the particles: adds on dark, lays over on light.
  gl_FragColor = vec4(mix(glow, ink, uTheme) * alpha, alpha * uTheme);
}
