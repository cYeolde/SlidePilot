import { tokenizeCodeLines } from "./codeHighlighter";
import { THEME_TOKENS, type Deck } from "./schema";
import type { AnnaHostClient } from "./hostClient";
import { slideCards } from "./pptxExporter";

const escapeHtml = (value = "") => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

export function svgImage(svg: string) {
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

export function buildShareHtml(deck: Deck, assets: {
  mermaidSvgs?: Record<string, string>; imageUrls?: Record<string, string>;
} = {}) {
  const t = THEME_TOKENS[deck.theme];
  const e = escapeHtml;
  const pages = deck.slides.map((s, i) => {
    if (s.layout === "freeform") {
      const items = (s.elements ?? []).map(el => {
        const left = (el.x / 1280 * 100).toFixed(3);
        const top = (el.y / 720 * 100).toFixed(3);
        const width = (el.w / 1280 * 100).toFixed(3);
        const height = (el.h / 720 * 100).toFixed(3);
        const radius = `${el.radius}px`;
        const fontPx = `calc(${(el.fontSize / 1280 * 100).toFixed(3)}vw)`;
        const baseStyle = `left:${left}%;top:${top}%;width:${width}%;height:${height}%;border-radius:${radius};text-align:${el.align}`;
        if (el.kind === "shape") {
          return `<div class="ff-el" style="${baseStyle};background:${e(el.fill ?? t.surface)};border:1px solid ${e(el.borderColor ?? t.border)}"></div>`;
        }
        if (el.kind === "image" && el.dataUrl && /^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(el.dataUrl)) {
          return `<img class="ff-el ff-img" alt="${e(el.alt ?? "图片")}" src="${e(el.dataUrl)}" style="${baseStyle}">`;
        }
        if (el.kind === "card") {
          const title = el.title ? `<b style="color:${e(el.color ?? t.accent)};display:block;margin-bottom:.35em">${e(el.title)}</b>` : "";
          return `<div class="ff-el ff-card" style="${baseStyle};background:${e(el.fill ?? t.surface)};border:1px solid ${e(el.borderColor ?? t.border)};color:${e(el.color ?? t.fg)};font-size:${fontPx};font-weight:${el.bold ? 700 : 400}">${title}<div>${e(el.text)}</div></div>`;
        }
        const bg = el.fill ? `;background:${e(el.fill)};padding:.35em .5em` : "";
        const bd = el.borderColor ? `;border:1px solid ${e(el.borderColor)}` : "";
        return `<div class="ff-el ff-text" style="${baseStyle};color:${e(el.color ?? t.fg)};font-size:${fontPx};font-weight:${el.bold ? 700 : 400}${bg}${bd}">${e(el.text)}</div>`;
      }).join("");
      return `<section class="freeform" ${i ? "hidden" : ""}><div class="ff-stage">${items}</div><aside hidden>${e(s.notes)}</aside></section>`;
    }
    const svg = s.layout === "architecture" && assets.mermaidSvgs?.[s.id];
    const image = s.image && (assets.imageUrls?.[s.id] ?? s.image.dataUrl);
    const photo = image && /^data:image\/(?:png|jpeg|webp|gif|svg\+xml)(?:;base64)?,/i.test(image)
      ? '<img class="photo" alt="' + e(s.image?.caption) + '" src="' + e(image) + '">' : "";
    let block = "";
    if (s.layout === "code" && s.code) {
      const code = s.code;
      const lines = tokenizeCodeLines(code.snippet, code.language);
      const highlighted = new Set(code.highlightLines);
      const body = lines.map((line, index) => {
        const number = String(index + 1).padStart(String(lines.length).length);
        const tokens = line.map(run => {
          const italic = run.italic ? ";font-style:italic" : "";
          const bold = run.bold ? ";font-weight:bold" : "";
          return `<span style="color:#${run.color}${italic}${bold}">${e(run.text)}</span>`;
        }).join("");
        const row = `<span class="ln">${number} </span>${tokens}`;
        return highlighted.has(index + 1) ? `<mark>${row}</mark>` : row;
      }).join("\n");
      block = `<pre class="source">${e(code.filename)}\n${body}</pre>`;
    } else if (svg) {
      block = '<img alt="Mermaid" src="' + e(svgImage(svg)) + '">';
    } else if (s.layout === "architecture" && s.mermaid) {
      block = '<pre>' + e(s.mermaid) + '</pre>';
    }
    const cards = slideCards(s).map(card => {
      const delta = "delta" in card ? '<small>' + e(card.delta) + '</small>' : "";
      return '<article><b>' + e(card.title) + '</b><div>' + e(card.body) + '</div>' + delta + '</article>';
    }).join("");
    return `<section class="${s.layout}" ${i ? "hidden" : ""}>
      <main><b>${e(s.eyebrow || s.layout)}</b><h1>${e(s.title)}</h1><p>${e(s.subtitle)}</p>
      <div class="body">${block}<div class="cards">${cards}</div></div>
      ${s.layout === "metrics" ? e(s.bullets?.join(" · ")) : ""}
      </main>${photo}<aside hidden>${e(s.notes)}</aside></section>`;
  }).join("");
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'">
<title>${e(deck.title)}</title><style>
*{box-sizing:border-box}body{margin:0;background:${t.bg};color:${t.fg};font:clamp(14px,1.6vw,26px) system-ui;overflow-wrap:anywhere}
section{display:flex;align-items:center;gap:3vw;min-height:94vh;padding:5vw}
[hidden],.embed footer{display:none}main{flex:1;min-width:0}b,small{color:${t.accent}}h1{font-size:2em;margin:.25em 0}
.cover h1{font-size:3em}p{color:${t.muted}}.body,.cards{display:flex;gap:1em}.cards{flex:1;flex-wrap:wrap}
article,pre,aside{background:${t.surface};border:1px solid ${t.border};border-radius:.7em;padding:1em;white-space:pre-wrap}
.source{white-space:pre;overflow-wrap:normal}.ln{color:#9AA4B2}mark{background:#163547;color:inherit}mark .ln{color:${t.accent}}article{flex:1 1 40%}article div{margin-top:.5em}.metrics article{flex-basis:18%}.metrics article div{font-size:1.6em;font-weight:bold}
img,pre{width:58%;object-fit:contain;max-height:65vh}pre{background:${t.codeBg};color:#f0f6fc;overflow:auto;font: .8em/1.5 monospace;margin:0}
.photo{width:22%}aside{position:fixed;bottom:6vh;left:5vw;right:5vw;max-height:40vh;overflow:auto}
section.freeform{padding:2vw;justify-content:center}.ff-stage{position:relative;width:min(96vw,calc(88vh * 16 / 9));aspect-ratio:16/9;background:${t.bg};border:1px solid ${t.border};border-radius:10px;overflow:hidden}.ff-el{position:absolute;overflow:hidden;white-space:pre-wrap;line-height:1.35}.ff-card{padding:1.2% 1.6%}.ff-img{width:auto;max-height:none;object-fit:contain}
footer{position:fixed;bottom:0;background:${t.bg};width:100%;display:flex;align-items:center;gap:1em;padding:.5em 5vw}
progress{flex:1;accent-color:${t.accent}}button{color:inherit;background:${t.surface};border:none;padding:.4em 1em}
@media(max-width:680px){section,.body{display:block}img,pre,.photo{width:100%}section{padding-bottom:4em}}
</style><body>${pages}<footer><button aria-label="上一页">←</button><span></span><progress></progress><button aria-label="下一页">→</button></footer>
<script>
const pages=document.querySelectorAll('section'),buttons=document.querySelectorAll('button');
let index=0,notes=false;
function show(step){
 index=Math.max(0,Math.min(pages.length-1,index+step));
 pages.forEach((page,i)=>{page.hidden=i!==index;page.querySelector('aside').hidden=!notes});
 document.querySelector('span').textContent=(index+1)+' / '+pages.length;
 const bar=document.querySelector('progress');bar.max=pages.length;bar.value=index+1;
 window.scrollTo(0,0);
}
buttons[0].onclick=()=>show(-1);buttons[1].onclick=()=>show(1);
document.onkeydown=e=>{
 if(e.key==='ArrowLeft')show(-1);
 else if(e.key==='ArrowRight'||e.key===' ')show(1);
 else if(e.key.toLowerCase()==='n'){notes=!notes;show(0)}
 else return;
 e.preventDefault();
};
if(new URLSearchParams(location.search).get('embed')==='1')document.body.classList.add('embed');
show(0);
</script></body></html>`;
}

export async function publishDeckShare(deck: Deck, host: AnnaHostClient, assets?: Parameters<typeof buildShareHtml>[1]) {
  const path = "shares/" + encodeURIComponent(deck.id) + "/index.html";
  if (deck.id === "." || deck.id === "..") throw new Error("项目编号无效");
  await host.uploadFileBytes(path, "text/html", new TextEncoder().encode(buildShareHtml(deck, assets)));
  return host.sharePublish({ paths: [path], entry: path, title: deck.title, description: deck.subtitle, pub_id: deck.share?.pubId });
}

export function revokeDeckShare(pubId: string, host: AnnaHostClient) {
  return host.shareRevoke(pubId);
}
