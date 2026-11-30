// One vertex per particle. "position" is the constellation (T0); aT1..aT4 are the four chapter shapes.
uniform float uProgress; // 0 constellation, 1 Hire, 2 Deploy, 3 Pay, 4 Comply, 5 one point
uniform float uBurst; // 0..1, the opening burst
uniform float uSettle; // 0..1, burst settles into the constellation
uniform float uTime;
uniform vec3 uMouse; // xy on the z = 0 plane in object space, z = strength
uniform float uTheme; // 0 dark, 1 light
uniform float uSize;
uniform float uPixelRatio;

attribute vec3 aT1;
attribute vec3 aT2;
attribute vec3 aT3;
attribute vec3 aT4;
attribute vec3 aSeed; // burst direction and reach
attribute float aRandom;
attribute float aLead;

varying float vAlpha;
varying float vGlow;
varying float vStretch;
varying float vLead;
varying vec2 vDir;

const float PI = 3.14159265;

// ABC flow: divergence-free like curl noise, for six trig calls instead of a noise field.
vec3 flow(vec3 p, float t) {
  return vec3(
    sin(p.z * 1.7 + t) + cos(p.y * 1.3 - t),
    sin(p.x * 1.5 + t * 0.8) + cos(p.z * 1.9 + t),
    sin(p.y * 1.6 - t * 0.9) + cos(p.x * 1.2 + t)
  );
}

void main() {
  // Each particle starts its morph a little late (aRandom), so a change sweeps across the shape.
  float seg = min(floor(uProgress), 4.0);
  float t = smoothstep(0.0, 1.0, clamp((uProgress - seg - aRandom * 0.25) / 0.75, 0.0, 1.0));
  float mid = sin(t * PI);
  vec3 scatter = aSeed * 0.07 * mid;
  vec3 p;

  if (seg < 0.5) {
    // Hire: funnel through a narrowing ring, then resolve into the grid of people.
    float a = atan(position.y, position.x) + t * 1.6;
    vec3 ring = vec3(cos(a), sin(a), 0.0) * (0.3 + aRandom * 0.12);
    p = mix(mix(position, ring, smoothstep(0.0, 0.55, t)), aT1, smoothstep(0.45, 1.0, t));
  } else if (seg < 1.5) {
    // Deploy: travel on an arc whose control point is lifted differently for each particle.
    vec3 control = (aT1 + aT2) * 0.5 + vec3(0.0, 0.7 + aRandom * 1.3, aSeed.z * 0.25);
    float u = 1.0 - t;
    p = u * u * aT1 + 2.0 * u * t * control + t * t * aT2;
  } else if (seg < 2.5) {
    p = mix(aT2, aT3, t) + scatter;
  } else if (seg < 3.5) {
    p = mix(aT3, aT4, t) + scatter;
  } else {
    // Outro: everything falls into one point.
    p = mix(aT4, aSeed * 0.004, t);
  }

  // Opening: burst out of the point (expo out, 8% overshoot, a slight swirl), then settle.
  float e = 1.0 - pow(2.0, -10.0 * uBurst);
  float swirl = 0.44 * (1.0 - e);
  vec3 burst = aSeed * e * (1.0 + 0.08 * sin(PI * uBurst));
  burst.xy = mat2(cos(swirl), sin(swirl), -sin(swirl), cos(swirl)) * burst.xy;
  p = mix(burst, p, uSettle);
  float live = clamp(uSettle, 0.0, 1.0);
  vStretch = (1.0 - e) * (1.0 - live) * step(0.0005, uBurst);

  // Alive: drift, breathe (6 s), and step back from the cursor.
  p += flow(p + aRandom * 6.28, uTime * 0.4) * 0.02 * live;
  p *= 1.0 + 0.015 * sin(uTime * 1.0472) * live;
  vec2 away = p.xy - uMouse.xy;
  float push = (1.0 - smoothstep(0.0, 0.6, length(away))) * uMouse.z;
  p.xy += normalize(away + 0.0001) * push * 0.3;
  p.z += push * 0.25;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  // Lead nodes are brightest in the constellation and calm down inside the shapes.
  vLead = aLead * live * (1.0 - 0.6 * clamp(uProgress, 0.0, 1.0));
  float twinkle = 0.82 + 0.18 * sin(uTime * (0.8 + aRandom * 2.4) + aRandom * 50.0);
  gl_PointSize = uSize * uPixelRatio * (CAM_Z / -mv.z) * (1.0 + vLead * 1.6) * (1.0 + uTheme * 0.2)
    * (1.0 + vStretch * 1.4) * twinkle;

  // Pay: a highlight sweeps left to right across the payslip rows.
  float atPay = clamp(1.0 - abs(uProgress - 3.0) * 1.8, 0.0, 1.0);
  float row = (aT3.x - ROW_X0) / ROW_W;
  float sweep = fract(uTime * 0.3) * 1.5 - 0.25;
  vGlow = atPay * step(0.0, row) * smoothstep(0.2, 0.0, abs(row - sweep)) * 1.6;
  // One soft flash as the burst leaves the point.
  vGlow += pow(1.0 - e, 3.0) * (1.0 - live);

  vAlpha = 0.6 + 0.4 * vLead;
  vDir = normalize(aSeed.xy + 0.0001);
}
