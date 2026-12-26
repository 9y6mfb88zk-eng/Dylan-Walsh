// Is there a graphics card doing the drawing? Without one (some virtual machines, remote desktops, missing drivers) the
// browser draws WebGL and live blur on the processor. That can use every core, and SABLE's own checks and answers then
// wait behind the pictures. So with Settings → Performance → Graphics quality on Auto, SABLE draws simply from the first
// frame: the 2D core, solid panels and a still start picture. Any other choice there is respected.
import { liquidGlass } from "./glass.js";
let known = null;
export function graphics() {
  if (known) return known;
  try {
    const c = document.createElement("canvas"), gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return (known = { api: null, name: null, software: true });
    const ext = gl.getExtension("WEBGL_debug_renderer_info"), gpu = String((ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || "GPU");
    // "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11)" → "NVIDIA GeForce RTX 3060 Laptop GPU"
    const inner = gpu.replace(/^ANGLE \((.*)\)$/, "$1"), parts = inner.split(", ");
    const name = (parts.length >= 2 ? parts[1] : inner).replace(/\s*\(0x[0-9a-f]+\)\)?/ig, "").replace(/\s*(Direct3D\S*|vs_\S+|ps_\S+)/g, "").trim().slice(0, 70);
    known = { api: "WebGL2RenderingContext" in window && gl instanceof WebGL2RenderingContext ? "WebGL 2" : "WebGL", name, software: /SwiftShader|llvmpipe|Software|Basic Render/i.test(gpu) };
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch (e) { known = { api: null, name: null, software: true, error: e.message }; }
  return known;
}
/** True when SABLE should draw simply: nothing else was chosen, and there's no graphics card. */
export const drawSimply = (settings = {}) => (settings.appearance?.quality || "auto") === "auto" && graphics().software;
/** Tells the style sheet. Called when settings load and whenever they change. */
export function applyGraphics(settings) {
  const simple = drawSimply(settings), low = ["low", "2d"].includes(settings?.appearance?.quality);
  document.documentElement.classList.toggle("simple-graphics", simple);
  liquidGlass(!simple && !low);
}
