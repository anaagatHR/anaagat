// Faint lines between lead nodes of the constellation. Each end moves exactly like its node.
uniform float uSettle;
uniform float uTime;
uniform vec3 uMouse;

attribute float aEnd; // 0 at one end of the segment, 1 at the other
attribute float aSeg; // segment index
attribute float aRandom; // the node's aRandom

varying float vEnd;
varying float vSeg;

// Keep in step with particles.vert.glsl.
vec3 flow(vec3 p, float t) {
  return vec3(
    sin(p.z * 1.7 + t) + cos(p.y * 1.3 - t),
    sin(p.x * 1.5 + t * 0.8) + cos(p.z * 1.9 + t),
    sin(p.y * 1.6 - t * 0.9) + cos(p.x * 1.2 + t)
  );
}

void main() {
  float live = clamp(uSettle, 0.0, 1.0);
  vec3 p = position;
  p += flow(p + aRandom * 6.28, uTime * 0.4) * 0.02 * live;
  p *= 1.0 + 0.015 * sin(uTime * 1.0472) * live;
  vec2 away = p.xy - uMouse.xy;
  float push = (1.0 - smoothstep(0.0, 0.6, length(away))) * uMouse.z;
  p.xy += normalize(away + 0.0001) * push * 0.3;
  p.z += push * 0.25;

  vEnd = aEnd;
  vSeg = aSeg;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
