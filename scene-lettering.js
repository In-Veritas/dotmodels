/* Species lettering is part of the WebGL frame, including canvas PNG exports.
 * No viewer controls, DOM labels, web fonts or independent animation timers. */
"use strict";
window.DotmodelsLettering = class {
  constructor(gl) {
    this.gl = gl;
    this.canvas = document.createElement("canvas");
    this.context = this.canvas.getContext("2d");
    const sources = [
      `#version 300 es
      uniform vec4 bounds;
      uniform vec2 viewport;
      out vec2 uv;
      void main() {
        uv = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
        vec2 p = bounds.xy + uv * bounds.zw;
        gl_Position = vec4(p.x/viewport.x*2.-1., 1.-p.y/viewport.y*2., 0., 1.);
      }`,
      `#version 300 es
      precision highp float;
      uniform sampler2D lettering;
      in vec2 uv;
      out vec4 fragColor;
      void main() { fragColor = texture(lettering, uv); }`
    ];
    this.program = gl.createProgram();
    const shaders = sources.map((source, i) => {
      const shader = gl.createShader(i === 0 ? gl.VERTEX_SHADER : gl.FRAGMENT_SHADER);
      gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(this.program, shader);
      return shader;
    });
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.program));
    shaders.forEach(shader => gl.deleteShader(shader));
    this.boundsUniform = gl.getUniformLocation(this.program, "bounds");
    this.viewportUniform = gl.getUniformLocation(this.program, "viewport");
    this.vao = gl.createVertexArray();
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    for (const parameter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, parameter, gl.LINEAR);
    for (const parameter of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, parameter, gl.CLAMP_TO_EDGE);
  }

  draw(model, reveal, width, height, dpr, delay, interval, layout) {
    const { gl, context: ctx, canvas } = this;
    const complete = reveal.elapsed >= reveal.duration;
    const typed = (full, start) => {
      const deferred=Number.isFinite(reveal.letteringElapsed);
      const age = deferred ? (complete?reveal.letteringElapsed-start:-1) : reveal.elapsed-start;
      const count = complete && !deferred ? full.length : age <= 0 ? 0 : Math.min(full.length, 1 + Math.floor(age / interval));
      return { full, text: full.slice(0, count), cursor: count > 0 && count < full.length };
    };
    const scientific = typed(model.scientificName, delay);
    // The common name follows the finished Latin name, like a second line
    // entered in a terminal. Both use the exact same clock as the mesh wave.
    const common = typed(model.subtitle||model.name, delay + model.scientificName.length * interval + .20);
    const margin = layout?.x ?? (width < 600 ? 20 : 34);
    let scientificSize = layout?.scientificSize ?? Math.max(20, Math.min(32, width * .037));
    let commonSize = layout?.commonSize ?? Math.max(11, Math.min(13, width * .019));
    const scientificFont = size => `${layout?.scientificStyle ?? 'italic'} ${size}px ${layout?.scientificFamily ?? 'Georgia, "Times New Roman", serif'}`;
    const commonFont = size => `${size}px ui-monospace, "SFMono-Regular", Consolas, monospace`;
    const measure = (text, font) => { ctx.font = font; return ctx.measureText(text).width; };
    const naturalWidth = Math.max(measure(scientific.full, scientificFont(scientificSize)), measure(common.full, commonFont(commonSize))) + 18;
    const scale = Math.min(1, Math.max(1, layout?.maxWidth ?? width - 2 * margin) / naturalWidth);
    scientificSize *= scale; commonSize *= scale;
    scientific.font = scientificFont(scientificSize);
    common.font = commonFont(commonSize);
    const scientificY = 5 + scientificSize, commonY = scientificY + commonSize * 2.1;
    scientific.baseline = scientificY; common.baseline = commonY;
    const textureWidth = Math.ceil(naturalWidth * scale);
    const textureHeight = Math.ceil(commonY + commonSize * .4 + 4);
    const bounds = { x: margin, y: layout?.y ?? height - 42 - textureHeight, width: textureWidth, height: textureHeight };
    this.frame = { scientific, common, bounds };
    const key = JSON.stringify([scientific, common, textureWidth, textureHeight, dpr]);
    if (key !== this.key) {
      this.key = key;
      canvas.width = Math.ceil(textureWidth * dpr); canvas.height = Math.ceil(textureHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.textBaseline = "alphabetic";
      const line = (entry, y, size, color) => {
        ctx.font = entry.font; ctx.fillStyle = color;
        ctx.fillText(entry.text, 2, y);
        if (entry.cursor) ctx.fillRect(4 + ctx.measureText(entry.text).width, y - size * .8, size * .40, size);
      };
      line(scientific, scientificY, scientificSize, "#eeeeee");
      line(common, commonY, commonSize, "#aaaaaa");
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    }
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.program); gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform4f(this.boundsUniform, bounds.x, bounds.y, bounds.width, bounds.height);
    gl.uniform2f(this.viewportUniform, width, height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true);
  }
};
