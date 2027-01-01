// Adapted from ximiao H3 Toolbox settings_panel.js (GPL-3.0).
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function ratioGlyph(long, short, portrait) {
    const box = el("span", "ahs-glyph");
    const shape = el("i");
    const max = 28;
    let w = max, h = max * short / long;
    if (portrait) [w, h] = [h, w];
    if (h > 20) { w = w * 20 / h; h = 20; }
    shape.style.width = `${w.toFixed(1)}px`;
    shape.style.height = `${h.toFixed(1)}px`;
    box.append(shape);
    return box;
}

const RATIO_HINTS = {
    "1:1": "方形",
    "4:3": "传统",
    "3:2": "相机",
    "16:9": "常用",
    "1.85:1": "电影",
    "21:9": "超宽",
    "2.39:1": "宽银幕",
};
// These helpers preserve the caller's controls, listeners and state.
export function heading(node,title){
 const h=el("h4");
 h.append(el("span","ahs-title-dot"),el("span","",title));
 node.classList.add("ahs-head");
 node.querySelector(":scope > svg")?.remove();
 node.querySelector(":scope > span")?.remove();
 node.prepend(h);
}
export function quantity(input,unit,minus,plus){
 const box=el("div","ahs-input-unit is-aligned");
 input.classList.add("ahs-unit-input");
 box.append(input,el("span","ahs-unit-tag",unit));
 const pair=el("div","ahs-step-group");
 for(const b of [minus,plus]){
   b.classList.add("ahs-step-btn");
   pair.append(b);
 }
 return {box,pair}
}
export function parameter(title,hint,controls){
 const line=el("div","ahs-param-row"),label=el("div","ahs-param-label");
 label.append(el("strong","",title));
 if(hint)label.append(el("small","",hint));
 const group=el("div","ahs-param-controls");group.append(...controls);
 line.append(label,group);return line
}
export function ratios(grid,checks){
 grid.className="ahs-ratios";grid.setAttribute("role","group");grid.setAttribute("aria-label","画幅比例");
 const names=["1:1","5:4","4:3","3:2","16:9","1.85:1","2:1","21:9","2.39:1","自定义"];
 [...grid.children].forEach((b,i)=>{
  const name=names[i],custom=name==="自定义";
  const caption=b.lastElementChild;
  caption.className="ahs-ratio-name";b.classList.add("ahs-ratio");
  const [w,h]=custom?[4,3]:name.split(":").map(Number);
  b.replaceChildren(ratioGlyph(w,h,false),caption,el("small","",RATIO_HINTS[name]||(custom?"宽 × 高":"\u00a0")));
  if(custom)b.firstChild.firstChild.style.borderStyle="dashed";
  let last="";
  checks.push(()=>{
    const text=caption.textContent;
    if(last===text)return;
    last=text;
    if(!custom)b.firstChild.replaceWith(ratioGlyph(w,h,text!==name));
    b.setAttribute("aria-label",text);
  });
 })
}
export function metrics(hud){
 hud.className="ahs-hud";
 for(const cell of hud.children){
  cell.classList.add("ahs-hud-cell");
  cell.firstElementChild.classList.add("ahs-hud-label");
  cell.lastElementChild.classList.add("ahs-hud-val")
 }
 hud.firstElementChild.classList.add("is-hero")
}

export {ratioGlyph,RATIO_HINTS};
