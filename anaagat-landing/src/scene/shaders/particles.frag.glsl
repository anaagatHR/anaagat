// A round, soft sprite. No textures.
uniform vec3 uTint;
uniform vec3 uInk;
uniform float uTheme;
uniform float uAlpha;

varying float vAlpha;
varying float vGlow;
varying float vStretch;
varying float vLead;
varying vec2 vDir;

void main() {
  // During the burst the sprite stretches along its direction of travel.
  vec2 c = gl_PointCoord - 0.5;
  vec2 dir = vec2(vDir.x, -vDir.y);
  vec2 q = vec2(dot(c, dir), dot(c, vec2(-dir.y, dir.x)) * (1.0 + vStretch * 3.0));
  float a = 1.0 - smoothstep(0.0, 0.5, length(q));
  a *= a;

  // Dark theme: a near-white core in a tinted halo. Light theme: ink with some of the tint.
  vec3 glow = mix(uTint, vec3(1.0), a * 0.8) * (1.0 + vGlow);
  vec3 ink = mix(uInk, uTint, min(0.3 + 0.4 * vLead + 0.5 * vGlow, 1.0));
  float alpha = a * vAlpha * uAlpha * mix(1.0, 1.7, uTheme);

  // Premultiplied output with blending ONE, ONE_MINUS_SRC_ALPHA: an alpha of 0 adds the colour to the
  // page (dark), an alpha equal to the coverage lays it over the page (light). One material does both,
  // and the theme switch can fade between them.
  gl_FragColor = vec4(mix(glow, ink, uTheme) * alpha, alpha * uTheme);
}
