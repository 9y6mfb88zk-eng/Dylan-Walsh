// A small, safe Markdown renderer for SABLE documents (scripts, plans, design docs, research). Everything is escaped
// first; only headings, emphasis, inline code, links (http/https only), lists, quotes, tables, rules and fenced code
// are produced. No raw HTML from the text is ever inserted.
import { esc } from "../util.js";

const inline = (s) => esc(s)
  .replace(/`([^`]+)`/g, "<code>$1</code>")
  .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
  .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>")
  .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
  .replace(/\[(B-ROLL|ON SCREEN|SFX|MUSIC|CUT|VO)(:[^\]]*)?\]/g, '<span class="md-cue">[$1$2]</span>');

export function md(src = "") {
  const lines = String(src).replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) {
      const lang = l.slice(3).trim(); const buf = [];
      i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++; out.push(`<div class="md-codewrap"><div class="md-codebar"><span>${esc(lang || "code")}</span><button type="button" class="md-copy" data-md-copy>Copy</button></div><pre class="md-code"${lang ? ` data-lang="${esc(lang)}"` : ""}><code>${esc(buf.join("\n"))}</code></pre></div>`); continue;
    }
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (h) { out.push(`<h${h[1].length + 1} class="md-h">${inline(h[2])}</h${h[1].length + 1}>`); i++; continue; }
    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(l)) { out.push("<hr>"); i++; continue; }
    if (/^\|.*\|\s*$/.test(l) && /^\|?\s*:?-{2,}/.test(lines[i + 1] || "")) {
      const row = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = row(l); i += 2; const body = [];
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i])) body.push(row(lines[i++]));
      out.push(`<div class="md-table"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
      const ordered = /^\s*\d/.test(l); const items = [];
      while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*+]|\d+[.)])\s+/, ""));
      out.push(`<${ordered ? "ol" : "ul"}>${items.map((x) => `<li>${inline(x.replace(/^\[( |x)\]\s*/i, (m) => (/x/i.test(m) ? "✓ " : "☐ ")))}</li>`).join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }
    if (/^>\s?/.test(l)) { const buf = []; while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, "")); out.push(`<blockquote>${inline(buf.join(" "))}</blockquote>`); continue; }
    if (!l.trim()) { i++; continue; }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|\s*([-*+]|\d+[.)])\s+|>|\|)/.test(lines[i])) buf.push(lines[i++]);
    if (!buf.length) buf.push(lines[i++]);
    out.push(`<p>${inline(buf.join(" "))}</p>`);
  }
  return out.join("\n");
}
export const words = (s) => (String(s).match(/[A-Za-z0-9'’-]+/g) || []).length;

// One delegated handler for every code block's Copy button, wherever Markdown is shown.
if (typeof document !== "undefined" && !globalThis.__mdCopy) {
  globalThis.__mdCopy = true;
  document.addEventListener("click", async (e) => {
    const b = e.target.closest?.("[data-md-copy]"); if (!b) return;
    const code = b.closest(".md-codewrap")?.querySelector("code")?.textContent ?? "";
    try { await navigator.clipboard.writeText(code); b.textContent = "Copied"; } catch { b.textContent = "Couldn't copy"; }
    setTimeout(() => { if (b.isConnected) b.textContent = "Copy"; }, 1600);
  });
}
