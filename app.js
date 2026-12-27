// =====================================================
//  エツナギ  — 絵だけで しりとりを つなごう！
//  ・1台を回して遊ぶモード（1本のしりとりを手わたしで）
//  ・みんなのスマホで遊ぶモード（全員が同時に描いて、絵をとなりに回す／Firebase Realtime Database）
// =====================================================
// ---- 名前（ここを変えると、画面の名前が変わります）----
const GAME = "エツナギ";
const GAME_TAG = "絵だけで しりとりを つなごう！";
const LS = "et_";                 // この端末に保存するときの名前の頭
const CHANNEL = "etsunagi";       // おためしモードの通信の名前

const $ = id => document.getElementById(id);
const app = $("app");
const MIN_PLAYERS = 2;
const MAX_ONLINE = 10;
const MAX_PASS = 10;
const WMAX = 12;                  // ことばの長さ（文字）

// 1台：何周？  オンライン：しりとり1本に何まい？（0 ＝ 全員1回ずつ）
const LAP_OPTS = [1,2,3];
const lapsLabel = l => `${l}周`;
const LEN_OPTS = [3,5,0];
const lenLabel = l => l ? `${l}まい` : "全員1回ずつ";
const lenOf = (l,n) => l || n;
// 描く時間（0 ＝ なし）
const TIME_OPTS = [0,90,60];
const timeLabel = t => t ? `${t}秒` : "のんびり";

// ---- プレイヤーのアイコン（顔＋色）----
const ART = window.ART || {};
const EMOJI_ICONS = ["🐶","🐱","🐰","🐻","🐼","🦊","🐯","🦁","🐸","🐵","🐨","🐷","🐮","🐔","🐧","🐙","🦄","🐳","🐢","🦉","🐝","🦖","🐹","🐞"];
const ICONS = (ART.avatars && ART.avatars.length) ? ART.avatars.slice() : EMOJI_ICONS;
const icHTML = ic => /^img\//.test(String(ic||"")) ? `<img src="${esc(ic)}" alt="">` : esc(ic||"🐶");
const PIN_WORD = (ART.avatars&&ART.avatars.length) ? "顔" : "どうぶつ";
const COLS = ["#e63946","#1d6fd8","#2a9d55","#f08c00","#8e44ad","#e84393","#0a9396","#7a4e2d","#b08900","#34495e","#ff7a59","#5c7cfa"];
const colOf = c => COLS[(+c||0)%COLS.length];
const pickFree = (all,used) => { const u=new Set(used); const f=all.filter(a=>!u.has(a)); return shuffle(f.length?f:all)[0]; };
const avaHTML = (p,cls="") => `<span class="ava ${cls}" style="--c:${colOf(p.col)}">${icHTML(p.ic)}</span>`;

function showIconPicker(cur, usedIc, usedCol, onPick){
  const bg=document.createElement("div"); bg.className="modal-bg";
  let ic=cur.ic, col=+cur.col||0;
  const draw=()=>{
    bg.innerHTML=`<div class="modal"><h2>アイコンをえらぶ</h2>
      <div class="pickprev">${avaHTML({ic,col},"big")}</div>
      <p class="muted" style="margin:4px 0 6px">${PIN_WORD}</p>
      <div class="icgrid">${ICONS.map(a=>`<button data-ic="${esc(a)}" class="${a===ic?"on":""}" ${usedIc.includes(a)&&a!==cur.ic?"disabled":""}>${icHTML(a)}</button>`).join("")}</div>
      <p class="muted" style="margin:10px 0 6px">色</p>
      <div class="colgrid">${COLS.map((c,i)=>`<button data-col="${i}" class="${i===col?"on":""}" style="background:${c}" ${usedCol.includes(i)&&i!==+cur.col?"disabled":""}></button>`).join("")}</div>
      <div class="gap"></div><button class="btn" id="okIc">これにする</button>
      <div class="gap"></div><button class="btn ghost small" id="closeIc">やめる</button></div>`;
  };
  draw(); document.body.appendChild(bg);
  bg.addEventListener("click",e=>{
    const a=e.target.closest("[data-ic]"), c=e.target.closest("[data-col]");
    if(a && !a.disabled){ ic=a.dataset.ic; draw(); return; }
    if(c && !c.disabled){ col=+c.dataset.col; draw(); return; }
    if(e.target.id==="okIc"){ bg.remove(); onPick({ic,col}); return; }
    if(e.target===bg||e.target.id==="closeIc") bg.remove();
  });
}

// ===================== 共通 =====================
const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const shuffle = a => { a=a.slice(); for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; };
const mod = (a,n) => ((a%n)+n)%n;
const store = {
  get(k,d){ try{ const v=localStorage.getItem(LS+k); return v===null?d:JSON.parse(v); }catch(e){ return d; } },
  set(k,v){ try{ localStorage.setItem(LS+k,JSON.stringify(v)); }catch(e){} }
};
function toast(msg){ const t=document.createElement("div"); t.className="toast"; t.textContent=msg; document.body.appendChild(t); setTimeout(()=>t.remove(),2400); }
function scrollTop(){ window.scrollTo(0,0); }
function scrollToFocus(){ const f=$("rfocus"); if(f && f.scrollIntoView) f.scrollIntoView({block:"center",behavior:"smooth"}); }
// 描く時間のタイマー（画面がかわったら止める）
let TICK=null;
function stopTick(){ if(TICK){ clearInterval(TICK); TICK=null; } }

function confetti(){
  const colors=["#f4b400","#e63946","#1d6fd8","#ffffff","#2a9d55","#ff8fab"];
  for(let i=0;i<70;i++){
    const c=document.createElement("div"); c.className="confetti";
    c.style.left=Math.random()*100+"vw"; c.style.background=colors[i%colors.length];
    c.style.animationDuration=(2+Math.random()*2)+"s"; c.style.animationDelay=(Math.random()*.6)+"s";
    c.style.borderRadius=Math.random()<.4?"50%":"2px";
    document.body.appendChild(c); setTimeout(()=>c.remove(),5000);
  }
}
function askYesNo(html,yes,no){
  return new Promise(res=>{
    const bg=document.createElement("div"); bg.className="modal-bg";
    bg.innerHTML=`<div class="modal"><p style="font-weight:900;font-size:17px;line-height:1.6;margin:0 0 14px">${html}</p>
      <button class="btn" id="ynYes">${yes}</button><div class="gap"></div><button class="btn ghost" id="ynNo">${no}</button></div>`;
    document.body.appendChild(bg);
    bg.querySelector("#ynYes").onclick=()=>{ bg.remove(); res(true); };
    bg.querySelector("#ynNo").onclick=()=>{ bg.remove(); res(false); };
  });
}

// =====================================================
//  ことば（しりとりのきまり）
// =====================================================
// カタカナ→ひらがな、空白をとる
const toHira = s => String(s||"").normalize("NFKC").replace(/[\s　]+/g,"").replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60)).replace(/[〜~－−―‐-]/g,"ー");
const isKana = w => /^[ぁ-ゖー]+$/.test(w) && /[ぁ-ゖ]/.test(w);
const SMALL = {"ぁ":"あ","ぃ":"い","ぅ":"う","ぇ":"え","ぉ":"お","っ":"つ","ゃ":"や","ゅ":"ゆ","ょ":"よ","ゎ":"わ","ゕ":"か","ゖ":"け"};
const big = c => SMALL[c] || c;
// 最後の字（「ー」はとばす、小さい字は大きくする）
function lastKana(w){
  const a=[...toHira(w)].filter(c=>c!=="ー");
  return a.length ? big(a[a.length-1]) : "";
}
const firstKana = w => { const a=[...toHira(w)].filter(c=>c!=="ー"); return a.length?big(a[0]):""; };
// ゛と゜はつけてもとってもOK（を→お）
const baseKana = c => { if(c==="を") return "お"; return (c||"").normalize("NFD")[0]||""; };
const sameKana = (a,b) => !!a && !!b && baseKana(a)===baseKana(b);
// 「前のことば」→「つぎのことば」がしりとりになっている？
const links = (prev,next) => sameKana(lastKana(prev), firstKana(next));
const sameWord = (a,b) => { const x=toHira(a), y=toHira(b); return !!x && x===y; };
// 「〇」から → 表示用（゛つきなら「か（が）」のように）
function letterLabel(c){
  const b=baseKana(c);
  return b && b!==c ? `${b}（${c}）` : c;
}

// はじまりのことば（「ん」でおわらない、描きやすいもの）
const START_WORDS = ["しりとり","りんご","すいか","ねこ","たまご","くるま","とけい","うさぎ","かめ","さくら","めがね","ごりら","たいこ","ぞう","はさみ","こあら","ほし","いちご","ばなな","だるま","とまと","ひこうき","つくえ","ふね","やま","ゆき","もも","からす","くつした","おにぎり","かさ","でんしゃ","きつね","さかな","たこ","くま","いえ","かぶとむし","ろけっと","ぶどう"].filter(w=>lastKana(w)!=="ん");
// 「思いつかない！」のときの おたすけ（゛゜はまとめて同じ字のなかま）
const HINT_WORDS = ("あめ あひる あり あたま あし あさがお いぬ いちご いか いす いえ いるか うさぎ うし うみ うちわ うま うきわ えんぴつ えび えき えのぐ えほん えだまめ おにぎり おばけ おかし おに おの おにぎり かめ かさ かき かに かぎ かえる がっこう がいこつ きつね きりん きのこ きって きゅうり ぎゅうにゅう くま くつ くり くるま くじら ぐんて けむし けーき けしごむ げた こあら こま こっぷ こけし こうもり ごりら ごみばこ ごはん さる さかな さくら さいふ さつまいも ざりがに ざる しか しまうま しんごう しろ しゃつ じてんしゃ じゃがいも すいか すし すいとう すべりだい すずめ ずぼん せみ せんぷうき せっけん せーたー ぜりー そり そば そふとくりーむ そうじき ぞう たこ たぬき たまご たいこ たいやき だるま だんご ちょう ちず ちくわ ちーず ちゅーりっぷ つくえ つき つみき つばめ つり てがみ てぶくろ てれび てんとうむし でんしゃ でんわ とけい とまと とり とんぼ とら どーなつ どんぐり なす なべ なわとび なし なまず にわとり にじ にんぎょう にく ぬいぐるみ ぬりえ ねこ ねずみ ねぎ ねくたい ねっくれす のり のこぎり のーと はさみ はな はと はし はぶらし はーと ばなな ばす ばった ばけつ ぱんだ ぱいなっぷる ぱらしゅーと ひこうき ひよこ ひまわり ひつじ ひとで びすけっと ぴあの ぴざ ふね ふくろう ふえ ふく ぶた ぶどう ぶらんこ ぷーる へび へりこぷたー へちま へるめっと べっど べんとう ほし ほうき ほたる ほね ぼうし ぼーる ぽすと まど まくら まつ まめ まいく みみ みず みのむし みつばち みこし むし むぎわらぼうし むささび めがね めだか めだまやき もも もぐら もち もみじ やま やぎ やさい やきいも ゆき ゆびわ ゆきだるま ゆかた ゆうれい よっと よーよー よだれかけ らっぱ らくだ らじお らけっと りんご りす りゅっく るーぺ るびー るーれっと れいぞうこ れたす れっしゃ ろけっと ろうそく ろぼっと ろば わに わなげ わたあめ わし わごむ").split(" ").filter(w=>w && lastKana(w)!=="ん");
const hintsFor = c => shuffle([...new Set(HINT_WORDS.filter(w=>sameKana(firstKana(w),c)))]).slice(0,4);

function showRules(){
  const bg=document.createElement("div"); bg.className="modal-bg";
  bg.innerHTML=`<div class="modal">
    <h2>🖍️ あそびかた</h2>
    <ol>
      <li>前の人の<b>絵だけ</b>を見て、「なんの絵かな？」と考える。<br><span class="muted">さいしょの人は「はじまりのことば」から。</span></li>
      <li>その<b>最後の字</b>からはじまるものを決めて、こっそり絵を描く。<br><span class="muted">例：「すいか」に見えた → 「か」→ からす を描く</span></li>
      <li>絵を次の人にわたす（ことばは見せない）。これをくり返して、絵のしりとりをつなぐ。</li>
      <li>さいごに<b>答え合わせ</b>！絵を1まいずつ開いて、「ほんとうは何だった？」を発表します。</li>
    </ol>
    <h2>📏 きまり</h2>
    <ul class="rlist">
      <li>文字や数字を絵に書くのはなし！</li>
      <li>「ん」でおわることばはえらべません。</li>
      <li>「ー」はとばして、その前の字でつなぎます（ケーキー → き）。小さい字は大きくします（きしゃ → や）。</li>
      <li>゛や゜はつけても、とってもOK（は・ば・ぱ はなかま）。</li>
    </ul>
    <h2>🎯 得点</h2>
    <table class="pt-table">
      <tr><td>ぴったり！</td><td>次の人の読みが、ほんとうのことばと同じ</td><td>描いた人も読んだ人も 2点</td></tr>
      <tr><td>セーフ！</td><td>読みはちがったけど、しりとりはつながった</td><td>2人とも 1点</td></tr>
    </table>
    <p class="muted">${"みんなのスマホで"}遊ぶときは、全員が同時に描いて、絵をとなりの人に回します。人数ぶんのしりとりが同時にすすみます。</p>
    <button class="btn ghost" id="closeR">とじる</button>
  </div>`;
  document.body.appendChild(bg);
  bg.addEventListener("click",e=>{ if(e.target===bg||e.target.id==="closeR") bg.remove(); });
}

// =====================================================
//  お絵かき
// =====================================================
const PENS = ["#222222","#e63946","#1d6fd8","#2a9d55","#f4b400","#f08c00","#8b5a2b","#ff8fab"];
const SIZES = [[6,"ほそ"],[13,"ふつう"],[26,"ふと"]];
const PAD = 600;      // 描くときの大きさ
const OUT = 360;      // 保存する絵の大きさ
const Pen = { c: store.get("pen","#222222"), s: store.get("size",13), er:false };
function padHTML(){
  return `<div class="padwrap"><canvas id="pad" class="pad" width="${PAD}" height="${PAD}" role="img" aria-label="お絵かきするところ"></canvas></div>
  <div class="tools">
    <div class="pens">${PENS.map(c=>`<button class="pen ${!Pen.er&&Pen.c===c?"on":""}" data-pen="${c}" style="--pc:${c}" aria-label="色"></button>`).join("")}
      <button class="pen er ${Pen.er?"on":""}" data-er="1" aria-label="けしゴム">けす</button></div>
    <div class="sizes">${SIZES.map(([s,l])=>`<button class="sz ${Pen.s===s?"on":""}" data-sz="${s}"><i style="width:${Math.max(6,s/2)}px;height:${Math.max(6,s/2)}px"></i>${l}</button>`).join("")}
      <button class="sz act" id="undo">↶ もどす</button><button class="sz act" id="clear">ぜんぶ消す</button></div>
  </div>`;
}
// 描く板（もどす・ぜんぶ消す・絵にする）
function bindPad(){
  const cv=$("pad"); if(!cv) return null;
  let ctx=null; try{ ctx=cv.getContext && cv.getContext("2d"); }catch(e){ ctx=null; }
  const strokes=[]; let cur=null;
  const paint=(st)=>{
    if(!ctx || !st.p.length) return;
    ctx.strokeStyle=st.c; ctx.fillStyle=st.c; ctx.lineWidth=st.w; ctx.lineCap="round"; ctx.lineJoin="round";
    if(st.p.length===1){ ctx.beginPath(); ctx.arc(st.p[0][0],st.p[0][1],st.w/2,0,Math.PI*2); ctx.fill(); return; }
    ctx.beginPath(); ctx.moveTo(st.p[0][0],st.p[0][1]);
    for(let i=1;i<st.p.length-1;i++){ const mx=(st.p[i][0]+st.p[i+1][0])/2, my=(st.p[i][1]+st.p[i+1][1])/2; ctx.quadraticCurveTo(st.p[i][0],st.p[i][1],mx,my); }
    const l=st.p[st.p.length-1]; ctx.lineTo(l[0],l[1]); ctx.stroke();
  };
  const redraw=()=>{ if(!ctx) return; ctx.fillStyle="#ffffff"; ctx.fillRect(0,0,PAD,PAD); strokes.forEach(paint); };
  redraw();
  const pos=e=>{ const r=cv.getBoundingClientRect(); const w=r.width||PAD, h=r.height||PAD; return [Math.round((e.clientX-r.left)*PAD/w), Math.round((e.clientY-r.top)*PAD/h)]; };
  const start=e=>{ cur={c:Pen.er?"#ffffff":Pen.c, w:Pen.er?Pen.s*2.2:Pen.s, p:[pos(e)]}; paint(cur); };
  const move=e=>{ if(!cur) return; const p=pos(e), l=cur.p[cur.p.length-1]; if(Math.abs(p[0]-l[0])+Math.abs(p[1]-l[1])<2) return; cur.p.push(p);
    if(ctx){ ctx.strokeStyle=cur.c; ctx.lineWidth=cur.w; ctx.lineCap="round"; ctx.lineJoin="round"; ctx.beginPath(); ctx.moveTo(l[0],l[1]); ctx.lineTo(p[0],p[1]); ctx.stroke(); } };
  const end=()=>{ if(!cur) return; strokes.push(cur); cur=null; redraw(); };
  if(window.PointerEvent){
    cv.addEventListener("pointerdown",e=>{ e.preventDefault(); try{ cv.setPointerCapture(e.pointerId); }catch(_){} start(e); });
    cv.addEventListener("pointermove",e=>{ if(cur){ e.preventDefault(); move(e); } });
    cv.addEventListener("pointerup",end); cv.addEventListener("pointercancel",end); cv.addEventListener("lostpointercapture",end);
  } else {
    cv.addEventListener("touchstart",e=>{ e.preventDefault(); start(e.touches[0]); },{passive:false});
    cv.addEventListener("touchmove",e=>{ e.preventDefault(); move(e.touches[0]); },{passive:false});
    cv.addEventListener("touchend",end); cv.addEventListener("mousedown",start); cv.addEventListener("mousemove",move); window.addEventListener("mouseup",end);
  }
  app.querySelectorAll("[data-pen]").forEach(b=>b.onclick=()=>{ Pen.c=b.dataset.pen; Pen.er=false; store.set("pen",Pen.c); mark(); });
  app.querySelectorAll("[data-er]").forEach(b=>b.onclick=()=>{ Pen.er=true; mark(); });
  app.querySelectorAll("[data-sz]").forEach(b=>b.onclick=()=>{ Pen.s=+b.dataset.sz; store.set("size",Pen.s); mark(); });
  const mark=()=>{
    app.querySelectorAll("[data-pen]").forEach(b=>b.classList.toggle("on",!Pen.er&&b.dataset.pen===Pen.c));
    app.querySelectorAll("[data-er]").forEach(b=>b.classList.toggle("on",Pen.er));
    app.querySelectorAll("[data-sz]").forEach(b=>b.classList.toggle("on",+b.dataset.sz===Pen.s));
  };
  $("undo").onclick=()=>{ strokes.pop(); redraw(); };
  $("clear").onclick=async()=>{ if(!strokes.length) return; if(await askYesNo("ぜんぶ消しますか？","消す","やめる")){ strokes.length=0; redraw(); } };
  return {
    empty:()=>strokes.length===0,
    stop:()=>{ end(); cur=null; },
    image(){
      try{
        const o=document.createElement("canvas"); o.width=OUT; o.height=OUT;
        const x=o.getContext("2d"); x.fillStyle="#ffffff"; x.fillRect(0,0,OUT,OUT); x.drawImage(cv,0,0,OUT,OUT);
        const u=o.toDataURL("image/jpeg",0.72);
        return /^data:image\//.test(u)?u:"";
      }catch(e){ return ""; }
    }
  };
}
const picHTML = (img,cls="") => img ? `<img class="pic ${cls}" src="${esc(img)}" alt="絵">` : `<div class="pic blank ${cls}">（まっしろ）</div>`;

// ---- 1回の番：前の絵を読む → 描くものを決める ----
// prev：{img} か null（さいしょ）  start：はじまりのことば  d：下書き {guess,word}
function readHTML(prev, start, d){
  const letter = prev ? lastKana(d.guess) : lastKana(start);
  return `${prev?`<div class="card center">
      <p class="lead">まえの人の絵</p>${picHTML(prev.img,"big")}
      <p class="qq">この絵は なに？</p>
      <input class="field ans" id="gs" maxlength="${WMAX}" placeholder="ひらがなで（例：すいか）" value="${esc(d.guess)}" autocomplete="off" autocapitalize="off">
      <p class="muted" style="margin:2px 0 0">見えたとおりに書いてね（答え合わせで発表されます）</p>
    </div>`:`<div class="card center">
      <p class="lead">はじまりのことば</p>
      <div class="startw">${esc(start)}</div>
      <p class="muted" style="margin:0">あなたが さいしょの1まいを描きます</p>
    </div>`}
  <div class="card center" id="wcard">
    <p class="lead">つぎは</p>
    <div class="letter" id="lt">${letter?`「${esc(letterLabel(letter))}」`:"「？」"}</div>
    <p class="lead">から はじまるものを描こう</p>
    <input class="field ans" id="wd" maxlength="${WMAX}" placeholder="なにを描く？（ひらがな）" value="${esc(d.word)}" autocomplete="off" autocapitalize="off">
    <button class="btn ghost small" id="help">💡 思いつかない！</button>
    <div class="hints" id="hints"></div>
  </div>
  <div class="sticky-btn"><button class="btn" id="go">これを描く！</button></div>`;
}
function bindRead(prev, start, d, onDone){
  const gs=$("gs"), wd=$("wd");
  const need=()=>prev ? lastKana(d.guess) : lastKana(start);
  const upd=()=>{ const c=need(); $("lt").textContent=c?`「${letterLabel(c)}」`:"「？」"; $("hints").innerHTML=""; };
  if(gs) gs.addEventListener("input",()=>{ d.guess=gs.value; upd(); });
  wd.addEventListener("input",()=>{ d.word=wd.value; });
  [gs,wd].forEach(x=>x&&x.addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); x.blur(); } }));
  $("help").onclick=()=>{
    const c=need();
    if(!c){ toast(prev?"さきに「この絵はなに？」を書いてね":"…"); return; }
    if(c==="ん"){ toast("「ん」でおわっちゃった！ほかの読み方にしてね"); return; }
    const hs=hintsFor(c);
    $("hints").innerHTML=hs.length?hs.map(w=>`<button class="hint" data-h="${esc(w)}">${esc(w)}</button>`).join(""):`<p class="muted">「${esc(c)}」は むずかしい！じぶんで考えてみてね</p>`;
    app.querySelectorAll("[data-h]").forEach(b=>b.onclick=()=>{ wd.value=b.dataset.h; d.word=b.dataset.h; });
  };
  $("go").onclick=()=>{
    if(prev){
      const g=toHira(d.guess);
      if(!g){ toast("「この絵は なに？」を書いてね"); gs.focus(); return; }
      if(!isKana(g)){ toast("「この絵は なに？」は ひらがなで書いてね"); gs.focus(); return; }
      if(lastKana(g)==="ん"){ toast("「ん」でおわっちゃった！ほかの読み方にしてね"); gs.focus(); return; }
    }
    const w=toHira(d.word), c=need();
    if(!w){ toast("描くものを書いてね"); wd.focus(); return; }
    if(!isKana(w)){ toast("ひらがなで書いてね"); wd.focus(); return; }
    if(!sameKana(firstKana(w),c)){ toast(`「${baseKana(c)}」から はじまることばにしてね`); wd.focus(); return; }
    if(lastKana(w)==="ん"){ toast("「ん」でおわると しりとりが おわっちゃう！"); wd.focus(); return; }
    if(prev && sameWord(w,d.guess)){ toast("同じことばはだめ！"); wd.focus(); return; }
    onDone({guess:prev?toHira(d.guess):null, word:w});
  };
}
// ---- 描く ----
function drawHTML(word, secs){
  return `<div class="qbanner draw"><small>こっそり描いてね（文字はなし！）</small><div class="qt">「${esc(word)}」</div>
    ${secs?`<div class="timer"><i id="tbar"></i><span id="tsec">${secs}</span></div>`:""}</div>
  ${padHTML()}
  <div class="sticky-btn"><button class="btn" id="done">描けた！</button></div>`;
}
function bindDraw(secs, onDone){
  stopTick();
  const pad=bindPad();
  let sent=false;
  const finish=()=>{ if(sent) return; sent=true; stopTick(); if(pad) pad.stop(); onDone(pad?pad.image():""); };
  $("done").onclick=async()=>{
    if(pad && pad.empty() && !(await askYesNo("まだ何も描いていません。このまま出しますか？","出す","描く"))) return;
    finish();
  };
  if(secs){
    const end=Date.now()+secs*1000;
    TICK=setInterval(()=>{
      const left=Math.max(0,Math.ceil((end-Date.now())/1000));
      const s=$("tsec"), b=$("tbar");
      if(!s){ stopTick(); return; }
      s.textContent=left; b.style.width=(left/secs*100)+"%";
      if(left<=10) s.parentNode.classList.add("hurry");
      if(left<=0){ toast("時間です！"); finish(); }
    },250);
  }
}

// =====================================================
//  答え合わせ
// =====================================================
// chain：{start, entries:[{by, guess, word, img, skip}]}
// つながり：絵 k と、それを読んだ次の人 j
function chainLinks(ch){
  const E=ch.entries||[], out=[];
  let prev=null;   // ひとつ前の、本当に描いた絵
  E.forEach((e,j)=>{
    if(!e || e.skip) return;
    if(prev!==null){
      const p=E[prev], exact=sameWord(e.guess,p.word), ok=links(p.word,e.word);
      out.push({from:prev,to:j,exact,ok,kind:exact?"exact":ok?"safe":"miss"});
    }
    prev=j;
  });
  return out;
}
function chainPoints(ch){
  const pts={}, E=ch.entries||[];
  chainLinks(ch).forEach(l=>{
    const v=l.exact?2:l.ok?1:0; if(!v) return;
    [E[l.from].by,E[l.to].by].forEach(k=>pts[k]=(pts[k]||0)+v);
  });
  return pts;
}
const realIdx = ch => (ch.entries||[]).map((e,i)=>e&&!e.skip?i:-1).filter(i=>i>=0);
// 開く回数：はじまり1回 ＋ 絵ごとに2回（絵と読み → ほんとうは）
const revealLen = ch => realIdx(ch).length*2;
function revealBtnLabel(ch, step, lastChain){
  const n=realIdx(ch).length;
  if(step>=revealLen(ch)) return lastChain ? "🏆 結果発表へ" : "つぎのしりとりへ";
  if(step===0) return "1まいめの絵を見る";
  if(step%2===1) return (Math.floor(step/2)===n-1) ? "ほんとうは…？" : "ほんとうは…？";
  return `${Math.floor(step/2)+1}まいめの絵へ`;
}
const LINKTXT = {exact:["ぴったり！","+2"],safe:["セーフ！","+1"],miss:["つながらなかった！",""]};
// step：0=はじまりだけ、2k+1=k番目の絵と次の人の読み、2k+2=k番目のほんとうのことば
function chainRevealHTML(ch, step, who, title){
  const R=realIdx(ch), E=ch.entries, L=chainLinks(ch), done=step>=revealLen(ch);
  const shown=Math.ceil(step/2);             // 開いた絵の数
  let html=`<div class="card chainhead">${title?`<small>${title}</small>`:""}<div class="startb"><span>はじまり</span>${esc(ch.start)}</div></div>`;
  R.forEach((i,k)=>{
    if(k>=shown) return;
    const e=E[i], w=who(e.by), truth=step>=2*k+2, focus=!done && k===shown-1;
    const lk=L.find(l=>l.from===i), nx=lk?E[lk.to]:null, nw=nx?who(nx.by):null;
    // 間にぬけた人（おやすみ）
    const skipped=E.slice(R[k-1]!=null?R[k-1]+1:0,i).filter(x=>x&&x.skip).map(x=>who(x.by).name);
    html+=`${skipped.length?`<p class="skipnote">（${esc(skipped.join("・"))}さんはおやすみ）</p>`:""}
    <div class="card rcard ${focus?"focus":""} ${focus&&step%2===1?"new":""}" ${focus?`id="rfocus"`:""}>
      <div class="rby">${avaHTML(w.p,"sm")}<b>${esc(w.name)}</b>さんの絵<span class="no">${k+1}まいめ</span></div>
      ${picHTML(e.img)}
      ${nx?`<div class="readby">${avaHTML(nw.p,"sm")}<b>${esc(nw.name)}</b>さんには <span class="gw">「${esc(nx.guess)}」</span> に見えた</div>`:
        (truth?"":`<div class="readby last">さいごの絵！ なんの絵かな？ みんなで当ててみて</div>`)}
      ${truth?`<div class="truth ${focus?"new":""}">ほんとうは <b>「${esc(e.word)}」</b></div>
        ${lk?`<div class="lres ${lk.kind} ${focus?"new":""}">${lk.kind==="exact"&&ART.stamp?`<img class="stamp" src="${esc(ART.stamp)}" alt="">`:""}${LINKTXT[lk.kind][0]}${lk.kind==="miss"?`<small>「${esc(e.word)}」の「${esc(lastKana(e.word))}」→「${esc(nx.word)}」</small>`:lk.kind==="safe"?`<small>読みはちがったけど「${esc(lastKana(e.word))}」でつながった</small>`:""}${LINKTXT[lk.kind][1]?`<em>${esc(w.name)}・${esc(nw.name)} ${LINKTXT[lk.kind][1]}</em>`:""}</div>`:""}`:""}
    </div>`;
  });
  if(done) html+=chainSumHTML(ch, who);
  return html;
}
// 1本のしりとりのまとめ
function chainSumHTML(ch, who, compact){
  const R=realIdx(ch), E=ch.entries, L=chainLinks(ch);
  const allOk=L.length>0 && L.every(l=>l.ok);
  const words=[`<span class="sw0">${esc(ch.start)}</span>`].concat(R.map(i=>{ const lk=L.find(l=>l.to===i); return `${lk?`<i class="ar ${lk.kind}">${lk.kind==="miss"?"✕":"→"}</i>`:`<i class="ar">→</i>`}<span>${esc(E[i].word)}</span>`; }));
  return `<div class="card csum">${compact?"":`<h2>${allOk?"🎉 かんぺき！ぜんぶつながった！":"このしりとり"}</h2>`}
    <div class="wline">${words.join("")}</div>
    ${compact?`<div class="thumbs">${R.map(i=>`<div class="th">${picHTML(E[i].img,"sm")}<span>${esc(who(E[i].by).name)}</span></div>`).join("")}</div>`:""}
  </div>`;
}

// ---- 得点 ----
function ranked(list){
  const arr=list.slice().sort((a,b)=>b.score-a.score);
  let rank=0,prev=null; arr.forEach((p,k)=>{ if(p.score!==prev){rank=k+1;prev=p.score;} p.rank=rank; });
  return arr;
}
function scoreTableHTML(r){
  return `<table class="sc">${r.map(p=>`<tr class="${p.rank===1?"lead":""}"><td><span class="rkb ${p.rank<=3?"g"+p.rank:""}">${p.rank}</span>${avaHTML(p.p)}${esc(p.name)}${p.note?` <span class="muted">${p.note}</span>`:""}</td><td class="p">${p.score}<span style="font-size:13px">点</span></td></tr>`).join("")}</table>`;
}
function podiumHTML(r){
  const top=[1,0,2].map(k=>r[k]).filter(Boolean);
  return `<div class="hero" style="padding:16px 0 4px"><div class="logo" style="font-size:34px">🏆 最終結果</div></div>
  <div class="podium">${top.map(p=>`<div class="pod p${Math.min(p.rank,3)}"><div class="nm">${p.rank===1?"👑":""}${avaHTML(p.p,"pav")}<br>${esc(p.name)}</div><div class="blk">${p.rank}<small>${p.score}点</small></div></div>`).join("")}</div>
  <div class="card">${scoreTableHTML(r)}</div>`;
}
function totalPoints(chains){
  const pts={}; chains.forEach(ch=>Object.entries(chainPoints(ch)).forEach(([k,v])=>pts[k]=(pts[k]||0)+v)); return pts;
}
// 賞：つたわり名人（描いた絵がぴったり読まれた数）・よみとり名人（ぴったり読んだ数）
function awardsHTML(chains, who){
  const dr={}, rd={};
  chains.forEach(ch=>chainLinks(ch).forEach(l=>{ if(!l.exact) return; const E=ch.entries; dr[E[l.from].by]=(dr[E[l.from].by]||0)+1; rd[E[l.to].by]=(rd[E[l.to].by]||0)+1; }));
  const best=o=>{ const ks=Object.keys(o); if(!ks.length) return null; ks.sort((a,b)=>o[b]-o[a]); return ks[0]; };
  const all=chains.reduce((n,ch)=>n+chainLinks(ch).length,0), ok=chains.reduce((n,ch)=>n+chainLinks(ch).filter(l=>l.ok).length,0);
  const aw=[]; const a=best(dr), b=best(rd);
  if(a) aw.push([a,"🎨 つたわり名人","ぴったり読んでもらえた絵",`${dr[a]}まい`]);
  if(b) aw.push([b,"🔍 よみとり名人","ぴったり読めた絵",`${rd[b]}まい`]);
  return `<div class="card awards">
    ${all?`<div class="aw big"><div><small>🔗 みんなのつながり</small><b>${ok} / ${all}</b><span class="muted">しりとりがつながったところ</span></div></div>`:""}
    ${aw.map(([k,t,d,n])=>{ const w=who(k); return `<div class="aw">${avaHTML(w.p)}<div><small>${t}</small><b>${esc(w.name)}</b><span class="muted">${d} ${n}</span></div></div>`; }).join("")}
  </div>`;
}
// ---- じぶんのつなぎ（その人が見たもの・描いたものを、数珠つなぎで）----
// chains の中から、pid が描いたものを回の順に
function entriesOf(chains, pid){
  const out=[];
  chains.forEach(ch=>{ const L=chainLinks(ch); (ch.entries||[]).forEach((e,r)=>{ if(e && !e.skip && e.by===pid){ const lk=L.find(l=>l.from===r); out.push({r,guess:e.guess,start:ch.start,word:e.word,img:e.img,kind:lk?lk.kind:null}); } }); });
  return out.sort((a,b)=>a.r-b.r);
}
const BEADTAG = {exact:"ぴったり",safe:"セーフ",miss:"✕"};
function beadsHTML(list, opt){
  opt=opt||{};
  if(!list.length) return "";
  return `<div class="beads">${list.map((b,k)=>`${k?`<i class="str"></i>`:""}<div class="bead ${opt.newest&&k===list.length-1?"now":""}">
      <div class="saw">${b.guess?`👀「${esc(b.guess)}」`:`はじまり「${esc(b.start||"")}」`}</div>
      <div class="ball">${b.img?`<img src="${esc(b.img)}" alt="絵">`:`<span>？</span>`}${opt.marks&&b.kind?`<em class="${b.kind}">${BEADTAG[b.kind]}</em>`:""}</div>
      <div class="bw">「${esc(b.word)}」</div>
    </div>`).join("")}</div>`;
}
// 最終結果：みんなの（あなたが先頭）
function myBeadsHTML(chains, ids, who, me){
  const ord=me&&ids.includes(me)?[me].concat(ids.filter(k=>k!==me)):ids;
  const rows=ord.map(k=>{ const l=entriesOf(chains,k); if(!l.length) return ""; const w=who(k);
    return `<div class="brow ${k===me?"me":""}"><div class="bname">${avaHTML(w.p,"sm")}<b>${esc(w.name)}</b>${k===me?`<span class="tag me">あなた</span>`:""}</div>${beadsHTML(l,{marks:true})}</div>`; }).join("");
  return rows?`<div class="card"><h2>📿 じぶんのつなぎ</h2><p class="muted" style="margin:0 0 6px">見えたもの（👀）と、描いたもの。横にスクロールできます</p>${rows}</div>`:"";
}
function albumHTML(chains, who){
  return `<div class="card"><h2>📒 しりとりアルバム</h2>${chains.map(ch=>chainSumHTML(ch,who,true)).join("")}</div>`;
}

// ===================== ホーム =====================
function viewHome(){
  stopTick(); scrollTop();
  app.innerHTML=`
  <div class="hero">
    ${ART.hero?`<img class="hero-img" src="${esc(ART.hero)}" alt="">`:`<div class="hero-chain"><span class="hp">🍎</span><i>→</i><span class="hp">🦍</span><i>→</i><span class="hp">🎺</span><i>→</i><span class="hp q">？</span></div>`}
    ${ART.logo?`<img class="logo-img" src="${esc(ART.logo)}" alt="${GAME}">`:`<div class="logo">${GAME}</div>`}
    <div class="tag">${GAME_TAG}</div>
  </div>
  <button class="mode" id="mOnline"><span class="ic">${ART.online?`<img src="${esc(ART.online)}" alt="">`:"📱"}</span><div><b>みんなのスマホで</b><span>全員が同時に描いて、絵をとなりに回す（${MIN_PLAYERS}〜${MAX_ONLINE}人）</span></div></button>
  <button class="mode" id="mPass"><span class="ic">${ART.pass?`<img src="${esc(ART.pass)}" alt="">`:"🤝"}</span><div><b>1台を回して遊ぶ</b><span>スマホ1台を手わたしで、1本のしりとりをつなぐ（${MIN_PLAYERS}〜${MAX_PASS}人）</span></div></button>
  <button class="btn ghost" id="rules">あそびかた</button>`;
  $("mOnline").onclick=()=>viewOnlineEntry("");
  $("mPass").onclick=P.viewSetup;
  $("rules").onclick=showRules;
}
function segHTML(opts,cur,label,attr){
  return `<div class="seg">${opts.map(v=>`<button data-${attr}="${v}" class="${cur===v?"on":""}">${label(v)}</button>`).join("")}</div>`;
}

// =====================================================
//  1台を回して遊ぶモード
// =====================================================
const P = (()=>{
  const S = { names: store.get("names",["",""]), pins: store.get("pins",[]), laps: store.get("laps",2), secs: store.get("secs",0),
    players:[], chain:null, t:0, total:0, draft:{guess:"",word:""}, step:0 };
  if(!Array.isArray(S.names)) S.names=[];
  while(S.names.length<MIN_PLAYERS) S.names.push("");
  if(!Array.isArray(S.pins)) S.pins=[];
  if(!LAP_OPTS.includes(S.laps)) S.laps=2;
  if(!TIME_OPTS.includes(S.secs)) S.secs=0;
  const fixPins=()=>{
    S.pins.length=Math.min(S.pins.length,S.names.length);
    for(let i=0;i<S.names.length;i++){
      const others=S.pins.filter((_,k)=>k!==i);
      const p=S.pins[i];
      if(!p || !ICONS.includes(p.ic) || others.some(o=>o&&o.ic===p.ic)) S.pins[i]={ic:pickFree(ICONS,others.map(o=>o&&o.ic)),col:(p&&p.col!=null)?p.col:i%COLS.length};
    }
  };
  const K=i=>String(i);
  const who=k=>({name:S.players[+k].name,p:S.players[+k].p});
  const cur=()=>S.t % S.players.length;
  const header=()=>`<div class="bar"><span class="race">${S.t<S.total?`${S.t+1}まいめ / 全${S.total}まい`:"答え合わせ"}</span><button class="iconbtn" id="hrules">ルール</button></div>`;
  const bindHeader=()=>{ const h=$("hrules"); if(h) h.onclick=showRules; };

  function viewSetup(){
    stopTick(); scrollTop();
    fixPins();
    const rows=S.names.map((n,i)=>`
      <div class="player-row"><span class="num">${i+1}</span><button class="avbtn" data-pi="${i}">${avaHTML(S.pins[i])}</button>
        <input data-i="${i}" maxlength="8" placeholder="プレイヤー${i+1}" value="${esc(n)}">
        ${S.names.length>MIN_PLAYERS?`<button class="del" data-del="${i}">×</button>`:""}</div>`).join("");
    app.innerHTML=`
    <div class="bar"><span class="race">1台モード</span><button class="iconbtn" id="back">← もどる</button></div>
    <div class="card"><h2>プレイヤー（描く順）</h2>${rows}
      <p class="muted" style="margin:0 0 8px">左のアイコンをタップすると、${PIN_WORD}と色を変えられます。となりの人に回していく順にならべてね</p>
      ${S.names.length<MAX_PASS?`<button class="btn ghost small" id="add">＋ プレイヤーを追加</button>`:`<p class="muted center">最大${MAX_PASS}人です</p>`}</div>
    <div class="card"><h2>何周する？</h2>${segHTML(LAP_OPTS,S.laps,lapsLabel,"lap")}
      <p class="muted" style="margin:8px 0 0">絵が全部で ${S.laps*S.names.length}まい つながります（1人 ${S.laps}まい）</p></div>
    <div class="card"><h2>描く時間</h2>${segHTML(TIME_OPTS,S.secs,timeLabel,"sec")}
      <p class="muted" style="margin:8px 0 0">${S.secs?`1まい ${S.secs}秒。時間になると、そこまでの絵で次へ進みます`:"時間の制限なし"}</p></div>
    <button class="btn" id="start">スタート！</button>`;
    $("back").onclick=viewHome;
    app.querySelectorAll("input[data-i]").forEach(inp=>inp.oninput=()=>{S.names[+inp.dataset.i]=inp.value;});
    app.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{S.names.splice(+b.dataset.del,1);S.pins.splice(+b.dataset.del,1);viewSetup();});
    app.querySelectorAll("[data-pi]").forEach(b=>b.onclick=()=>{
      const i=+b.dataset.pi, others=S.pins.filter((_,k)=>k!==i);
      showIconPicker(S.pins[i],others.map(o=>o.ic),others.map(o=>o.col),v=>{ S.pins[i]=v; store.set("pins",S.pins); viewSetup(); });
    });
    const add=$("add"); if(add) add.onclick=()=>{S.names.push("");viewSetup(); const ins=app.querySelectorAll("input[data-i]"); ins[ins.length-1].focus();};
    app.querySelectorAll("[data-lap]").forEach(b=>b.onclick=()=>{S.laps=+b.dataset.lap;store.set("laps",S.laps);viewSetup();});
    app.querySelectorAll("[data-sec]").forEach(b=>b.onclick=()=>{S.secs=+b.dataset.sec;store.set("secs",S.secs);viewSetup();});
    $("start").onclick=()=>{
      const names=S.names.map((n,i)=>n.trim()||`プレイヤー${i+1}`);
      if(new Set(names).size!==names.length){ toast("同じ名前があります"); return; }
      S.names=names; store.set("names",names); store.set("pins",S.pins);
      S.players=names.map((n,i)=>({name:n,p:S.pins[i]}));
      startGame();
    };
  }
  function startGame(){
    S.total=S.laps*S.players.length; S.t=0; S.step=0;
    S.chain={start:shuffle(START_WORDS)[0], entries:[]};
    viewHandoff();
  }
  function viewHandoff(){
    stopTick(); scrollTop();
    const pl=S.players[cur()];
    app.innerHTML=`${header()}
    <div class="cover">${S.t===0?`<div class="who">さあ、はじめよう！</div>`:`<div class="who">描けました！</div>`}
      ${avaHTML(pl.p,"huge")}
      <p>画面をかくして、<br><b style="font-size:20px">${esc(pl.name)}</b> さんにわたしてね</p>
      <div class="gap"></div><button class="btn gold" id="open">${esc(pl.name)}さんです　ひらく</button></div>`;
    bindHeader();
    $("open").onclick=()=>{ S.draft={guess:"",word:""}; viewRead(); };
  }
  const prevEntry=()=>{ const E=S.chain.entries; return E.length?E[E.length-1]:null; };
  function viewRead(){
    scrollTop();
    const pl=S.players[cur()], prev=prevEntry();
    app.innerHTML=`${header()}<div class="mebar">${avaHTML(pl.p,"sm")}<b>${esc(pl.name)}</b>さんの番</div>${readHTML(prev,S.chain.start,S.draft)}`;
    bindHeader();
    bindRead(prev,S.chain.start,S.draft,r=>{ S.turn=r; viewDraw(); });
  }
  function viewDraw(){
    scrollTop();
    app.innerHTML=`${header()}${drawHTML(S.turn.word,S.secs)}`;
    bindHeader();
    bindDraw(S.secs,img=>{
      S.chain.entries.push({by:K(cur()),guess:S.turn.guess,word:S.turn.word,img});
      S.t++;
      if(S.t<S.total) viewHandoff(); else viewRevealCover();
    });
  }
  function viewRevealCover(){
    stopTick(); scrollTop();
    app.innerHTML=`${header()}
    <div class="cover"><div class="who">全員描けました！</div>
      <p>スマホをまん中に置いて、<br>みんなで画面を見てね</p>
      <div class="cover-theme">絵 ${S.chain.entries.length}まいの しりとり</div>
      <div class="gap"></div><button class="btn gold" id="open">答え合わせ！</button></div>`;
    bindHeader(); $("open").onclick=()=>{ S.step=0; scrollTop(); viewReveal(); };
  }
  function viewReveal(){
    const ch=S.chain, step=S.step, done=step>=revealLen(ch);
    app.innerHTML=`${header()}${chainRevealHTML(ch,step,who)}
    <div class="sticky-btn">${!done&&step>=1?`<button class="btn ghost small skip" id="all">のこりを全部開く</button>`:""}<button class="btn ${done?"gold":""}" id="next">${revealBtnLabel(ch,step,true)}</button></div>`;
    bindHeader();
    if(step>0 && !done) scrollToFocus();
    if(done && chainLinks(ch).length && chainLinks(ch).every(l=>l.ok)) confetti();
    $("next").onclick=()=>{ if(done){ viewFinal(); return; } S.step++; viewReveal(); };
    const a=$("all"); if(a) a.onclick=()=>{ S.step=revealLen(ch); viewReveal(); };
  }
  function viewFinal(){
    scrollTop();
    const pts=totalPoints([S.chain]);
    app.innerHTML=`${podiumHTML(ranked(S.players.map((p,i)=>({name:p.name,p:p.p,score:pts[K(i)]||0}))))}
    ${awardsHTML([S.chain],who)}
    ${myBeadsHTML([S.chain],S.players.map((_,i)=>K(i)),who,null)}
    ${albumHTML([S.chain],who)}
    <button class="btn" id="again">同じメンバーでもう一回</button><div class="gap"></div>
    <button class="btn ghost" id="setup">メンバーを変える</button><div class="gap"></div>
    <button class="btn ghost" id="home">タイトルへ</button>`;
    confetti();
    $("again").onclick=startGame;
    $("setup").onclick=viewSetup;
    $("home").onclick=viewHome;
  }
  return { viewSetup };
})();

// =====================================================
//  みんなのスマホで遊ぶモード
// =====================================================
function setPath(o,path,v){
  const ks=path.split("/"); let cur=o;
  for(let i=0;i<ks.length-1;i++){ if(cur[ks[i]]==null||typeof cur[ks[i]]!=="object") cur[ks[i]]={}; cur=cur[ks[i]]; }
  const last=ks[ks.length-1];
  if(v===null||v===undefined) delete cur[last]; else cur[last]=JSON.parse(JSON.stringify(v));
}
function makeBackend(){
  const c=window.FIREBASE_CONFIG||{};
  if(c.databaseURL && window.firebase){
    try{
      firebase.initializeApp(c);
      const db=firebase.database();
      return {
        demo:false,
        async get(id){ const s=await db.ref("rooms/"+id).get(); return s.val(); },
        set(id,v){ return db.ref("rooms/"+id).set(v); },
        update(id,p){ return db.ref("rooms/"+id).update(p); },
        listen(id,cb){ const r=db.ref("rooms/"+id); const h=s=>cb(s.val()); r.on("value",h); return ()=>r.off("value",h); },
        presence(id,pid){
          const con=db.ref(".info/connected"); const me=db.ref(`rooms/${id}/players/${pid}/online`);
          const h=s=>{ if(s.val()===true){ me.onDisconnect().set(false); me.set(true); } };
          con.on("value",h);
          return ()=>{ con.off("value",h); me.onDisconnect().cancel(); };
        }
      };
    }catch(e){ console.error(e); }
  }
  // ---- おためしモード（同じブラウザのタブ同士） ----
  const subs={}; const key=id=>LS+"room_"+id;
  const read=id=>{ try{ const v=localStorage.getItem(key(id)); return v===null?null:JSON.parse(v); }catch(e){ return null; } };
  const fire=id=>(subs[id]||[]).forEach(cb=>cb(read(id)));
  const bc=("BroadcastChannel" in window)?new BroadcastChannel(CHANNEL):null;
  if(bc) bc.onmessage=e=>fire(e.data);
  else window.addEventListener("storage",e=>{ if(e.key&&e.key.startsWith(LS+"room_")) fire(e.key.slice((LS+"room_").length)); });
  const write=(id,v)=>{ try{ if(v===null) localStorage.removeItem(key(id)); else localStorage.setItem(key(id),JSON.stringify(v)); }catch(e){ toast("おためしモードの保存がいっぱいです"); } if(bc) bc.postMessage(id); fire(id); };
  return {
    demo:true,
    async get(id){ return read(id); },
    async set(id,v){ write(id,v); },
    async update(id,p){ const o=read(id); if(!o) return; for(const [k,v] of Object.entries(p)) setPath(o,k,v); write(id,o); },
    listen(id,cb){ (subs[id]=subs[id]||[]).push(cb); setTimeout(()=>cb(read(id)),0); return ()=>{ subs[id]=(subs[id]||[]).filter(x=>x!==cb); }; },
    presence(id,pid){
      const mark=v=>{ const o=read(id); if(o&&o.players&&o.players[pid]){ o.players[pid].online=v; write(id,o); } };
      mark(true); const off=()=>mark(false);
      window.addEventListener("pagehide",off);
      return ()=>window.removeEventListener("pagehide",off);
    }
  };
}

const O = { be:null, id:null, pid:null, room:null, unsub:null, unpres:null, lastHTML:"", lastKey:"",
  L:{ tk:"", stage:"read", draft:{guess:"",word:""}, turn:null, editing:false, light:null, advKey:"", confKey:"" } };

const genId = (n,chars) => Array.from({length:n},()=>chars[Math.floor(Math.random()*chars.length)]).join("");
const CODE_CHARS="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function viewOnlineEntry(prefill){
  stopTick(); scrollTop();
  if(!O.be) O.be=makeBackend();
  const name=store.get("name","");
  app.innerHTML=`
  <div class="bar"><span class="race">みんなのスマホで</span><button class="iconbtn" id="back">← もどる</button></div>
  ${navigator.onLine===false?`<div class="demo-note">📵 いまはネットにつながっていません。みんなのスマホで遊ぶにはネットが必要です。電波がないときは「1台を回して遊ぶ」で遊べます。</div>`:""}
  ${O.be.demo?`<div class="demo-note">⚠️ いまは<b>おためしモード</b>です（オンラインの設定がまだです）。同じブラウザの別タブ同士でだけ遊べます。</div>`:""}
  <div class="card">
    <h2>あなたの名前</h2>
    <input class="field" id="nm" maxlength="8" placeholder="なまえ" value="${esc(name)}" style="font-size:20px;font-weight:900">
  </div>
  ${prefill?`
  <div class="card center">
    <p class="muted" style="margin:0">招待された部屋</p>
    <div class="code-big">${esc(prefill)}</div>
    <button class="btn" id="join">この部屋に入る</button>
  </div>
  <button class="btn ghost small" id="other">べつの部屋にする</button>`:`
  <button class="btn" id="create">🏠 部屋を作る</button>
  <div class="gap"></div>
  <div class="card">
    <h2>部屋に入る</h2>
    <input class="field code-input" id="code" maxlength="4" placeholder="ABCD" autocomplete="off">
    <button class="btn gold" id="join">入る</button>
  </div>`}`;
  $("back").onclick=()=>{ history.replaceState(null,"",location.pathname); viewHome(); };
  const getName=()=>{ const n=$("nm").value.trim(); if(!n){ toast("名前を入れてね"); $("nm").focus(); return null; } store.set("name",n); return n; };
  const offline=()=>{ if(navigator.onLine===false && !O.be.demo){ toast("ネットにつながっていません"); return true; } return false; };
  if(prefill){
    $("join").onclick=()=>{ const n=getName(); if(n && !offline()) joinRoom(prefill,n); };
    $("other").onclick=()=>{ history.replaceState(null,"",location.pathname); viewOnlineEntry(""); };
  } else {
    $("create").onclick=()=>{ const n=getName(); if(n && !offline()) createRoom(n); };
    $("join").onclick=()=>{ const n=getName(); if(!n||offline()) return; const c=$("code").value.trim().toUpperCase(); if(c.length<4){ toast("4文字の部屋番号を入れてね"); return; } joinRoom(c,n); };
  }
}

function myPid(id){
  const k=LS+"pid_"+id;
  try{ let v=sessionStorage.getItem(k); if(!v){ v=genId(10,"abcdefghijkmnopqrstuvwxyz23456789"); sessionStorage.setItem(k,v); } return v; }
  catch(e){ O._pids=O._pids||{}; return O._pids[id]=O._pids[id]||genId(10,"abcdefghijkmnopqrstuvwxyz23456789"); }
}
function setPid(id,pid){ try{ sessionStorage.setItem(LS+"pid_"+id,pid); }catch(e){ O._pids=O._pids||{}; O._pids[id]=pid; } }
const myPin = () => store.get("pin",null);
function freshPin(ps,excludePid){
  const others=Object.entries(ps||{}).filter(([k,p])=>k!==excludePid&&p.online!==false).map(([k,p])=>p);
  const usedIc=others.map(p=>p.ic), usedCol=others.map(p=>+p.col);
  const saved=myPin();
  const ic = saved && ICONS.includes(saved.ic) && !usedIc.includes(saved.ic) ? saved.ic : pickFree(ICONS,usedIc);
  const col = saved && !usedCol.includes(+saved.col) ? +saved.col : pickFree(COLS.map((_,i)=>i),usedCol);
  return {ic,col};
}

async function createRoom(name){
  try{
    let id=""; for(let i=0;i<6;i++){ id=genId(4,CODE_CHARS); if(!(await O.be.get(id))) break; }
    const pid=myPid(id);
    await O.be.set(id,{
      createdAt:Date.now(), host:pid, settings:{len:store.get("len",0),secs:store.get("osecs",90)},
      players:{[pid]:{name,...freshPin({},pid),joinedAt:Date.now(),online:true}},
      state:{phase:"lobby"}
    });
    enterRoom(id);
  }catch(e){ console.error(e); toast("部屋を作れませんでした"); }
}
async function joinRoom(id,name){
  try{
    const room=await O.be.get(id);
    if(!room){ toast("部屋が見つかりません"); return; }
    let pid=myPid(id);
    const ps=room.players||{};
    const same=Object.entries(ps).find(([k,p])=>k!==pid&&p.name===name);
    if(same){
      if(same[1].online===false || await askYesNo(`「${esc(name)}」さんは、もう部屋にいることになっています。<br>あなたですか？`,"はい、入りなおす","いいえ、名前を変える")){
        pid=same[0]; setPid(id,pid);
      } else return;
    }
    if(!ps[pid] && Object.keys(ps).length>=MAX_ONLINE){ toast(`満員です（${MAX_ONLINE}人まで）`); return; }
    const patch={};
    if(ps[pid]){ patch[`players/${pid}/name`]=name; patch[`players/${pid}/online`]=true; if(!ps[pid].ic){ const f=freshPin(ps,pid); patch[`players/${pid}/ic`]=f.ic; patch[`players/${pid}/col`]=f.col; } }
    else patch[`players/${pid}`]={name,...freshPin(ps,pid),joinedAt:Date.now(),online:true};
    await O.be.update(id,patch);
    enterRoom(id);
  }catch(e){ console.error(e); toast("部屋に入れませんでした"); }
}
function enterRoom(id){
  O.id=id; O.pid=myPid(id); O.lastHTML=""; O.lastKey=""; O.L.editing=false; O.L.light=null;
  history.replaceState(null,"","?room="+id);
  if(O.unsub) O.unsub(); if(O.unpres) O.unpres();
  O.unsub=O.be.listen(id,room=>{ O.room=room; renderOnline(); });
  O.unpres=O.be.presence(id,O.pid);
}
function leaveRoom(){
  stopTick();
  const R=O.room, id=O.id, pid=O.pid;
  if(O.unsub) O.unsub(); if(O.unpres) O.unpres(); O.unsub=O.unpres=null;
  if(R && R.players){
    const patch={[`players/${pid}`]:null};
    if(R.host===pid){
      const next=onlinePlayers(R).find(p=>p.id!==pid);
      if(next) patch.host=next.id;
    }
    const others=Object.keys(R.players).filter(k=>k!==pid);
    if(others.length===0) O.be.set(id,null); else O.be.update(id,patch);
  }
  O.id=null; O.room=null; O.L.editing=false; O.L.light=null;
  history.replaceState(null,"",location.pathname);
  viewOnlineEntry("");
}

// ---- 部屋データのヘルパー ----
const allPlayers = R => Object.entries(R.players||{}).map(([id,p])=>({id,...p})).sort((a,b)=>a.joinedAt-b.joinedAt);
const onlinePlayers = R => allPlayers(R).filter(p=>p.online!==false);
const nameOf = (R,pid) => (R.players&&R.players[pid]&&R.players[pid].name) || "（退出した人）";
const pinOf = (R,pid) => { const p=R.players&&R.players[pid]; return p?{ic:p.ic||"🐶",col:+p.col||0}:{ic:"👤",col:9}; };
const isOnline = (R,pid) => !!(R.players&&R.players[pid]&&R.players[pid].online!==false);
const ST = R => R.state||{phase:"lobby"};
const arr = v => Array.isArray(v) ? v : Object.keys(v||{}).sort((a,b)=>a-b).map(k=>v[k]);
const orderOf = s => arr(s.order);
const inGame = R => { const p=ST(R).phase; return p && p!=="lobby" && p!=="final"; };
const whoOf = R => k => ({name:nameOf(R,k)+(k===O.pid?"（あなた）":""),p:pinOf(R,k)});
// r回目に、この人が描くしりとりの番号
const chainOf = (s,pid,r) => { const o=orderOf(s), i=o.indexOf(pid); return i<0?-1:mod(i-r,o.length); };
const picKey = (c,r) => `${c}_${r}`;
const picsOf = R => R.pics||{};
// しりとり c の、r回目より前で最後に描かれた絵
function prevPic(R,c,r){ const P=picsOf(R); for(let k=r-1;k>=0;k--){ const e=P[picKey(c,k)]; if(e && !e.skip) return e; } return null; }
function chainData(R,c){
  const s=ST(R), o=orderOf(s), P=picsOf(R), n=s.total||0;
  const entries=[]; for(let r=0;r<n;r++){ const e=P[picKey(c,r)]; entries.push(e&&!e.skip?e:{by:o[mod(c+r,o.length)],skip:true}); }
  return {start:arr(s.starts)[c]||"しりとり", entries};
}
const allChains = R => orderOf(ST(R)).map((_,c)=>chainData(R,c));
const doneThisRound = (R,pid) => { const s=ST(R), c=chainOf(s,pid,s.round); return c>=0 && !!picsOf(R)[picKey(c,s.round)]; };

function onlineHeader(R){
  const s=ST(R);
  const left = s.phase==="lobby" ? "ロビー" : s.phase==="final" ? "最終結果" : s.phase==="reveal" ? `答え合わせ ${(s.rc||0)+1} / ${orderOf(s).length}本` : `${s.round+1}まいめ / 全${s.total}まい`;
  return `<div class="bar"><span class="race">${left}<span class="online-badge">部屋 ${esc(O.id)}</span></span><button class="iconbtn" id="hrules">ルール</button></div>`;
}
function statusListHTML(R, list, has, doneTag, waitTag){
  return `<ul class="plist">${list.map(p=>`<li class="${isOnline(R,p)?"":"off"}"><span class="dot"></span>${avaHTML(pinOf(R,p))}${esc(nameOf(R,p))}${p===O.pid?`<span class="tag me">あなた</span>`:""}${has(p)?`<span class="tag ok">${doneTag}</span>`:isOnline(R,p)?`<span class="tag">${waitTag}</span>`:`<span class="tag">おやすみ</span>`}</li>`).join("")}</ul>`;
}

function renderOnline(){
  const R=O.room;
  if(!R){ stopTick(); O.L.editing=false; app.innerHTML=`<div class="card center"><h2>部屋がなくなりました</h2><button class="btn" id="bk">もどる</button></div>`; $("bk").onclick=()=>{ if(O.unsub) O.unsub(); O.unsub=null; history.replaceState(null,"",location.pathname); viewOnlineEntry(""); }; return; }
  if(!R.players||!R.players[O.pid]){ stopTick(); O.L.editing=false; if(O.unsub) O.unsub(); if(O.unpres) O.unpres(); O.unsub=O.unpres=null; toast("部屋から出ました"); history.replaceState(null,"",location.pathname); viewOnlineEntry(""); return; }
  const s=ST(R);
  const key=`${s.phase}|${s.round??""}|${s.gameId??""}`;
  autoAdvance(R);
  if(key!==O.lastKey){ O.L.editing=false; O.L.light=null; stopTick(); }
  if(O.L.editing){ if(O.L.light) O.L.light(R); return; } // 書いている・描いている間は書きかえない
  let v;
  switch(s.phase){
    case "draw":   v=vDraw(R); break;
    case "reveal": v=vReveal(R); break;
    case "final":  v=vFinal(R); break;
    default:       v=vLobby(R);
  }
  const outside = inGame(R) && !orderOf(s).includes(O.pid);
  const html=onlineHeader(R)+(outside?`<div class="card center" style="border:3px solid var(--gold)"><p style="margin:0;font-weight:900">いまはゲーム中なので、見ているだけになっています。<br>次のゲームから参加できます</p></div>`:"")+v.html;
  if(html===O.lastHTML && key===O.lastKey) return;
  const sameScreen = key===O.lastKey;
  const y=window.scrollY;
  app.innerHTML=html; O.lastHTML=html; O.lastKey=key;
  if(sameScreen) window.scrollTo(0,y); else scrollTop();
  const h=$("hrules"); if(h) h.onclick=showRules;
  if(v.bind) v.bind();
}
function rerender(){ O.lastHTML=""; O.L.editing=false; renderOnline(); }

// 全員描けたら次へ（ホストの端末が進める）
function advanceRound(R){
  const s=ST(R), r=s.round+1;
  if(r>=s.total) return O.be.update(O.id,{"state/phase":"reveal","state/rc":0,"state/rs":0});
  return O.be.update(O.id,{"state/round":r});
}
function autoAdvance(R){
  const s=ST(R);
  if(R.host!==O.pid || s.phase!=="draw") return;
  const need=orderOf(s).filter(p=>isOnline(R,p));
  const k=`${s.gameId}-${s.round}`;
  if(need.length && need.every(p=>doneThisRound(R,p)) && O.L.advKey!==k){
    O.L.advKey=k; setTimeout(()=>advanceRound(R),0);
  }
}

// ---- ロビー ----
function vLobby(R){
  const ps=allPlayers(R), host=R.host===O.pid, st=R.settings||{}, len=st.len||0, secs=st.secs||0;
  const url=location.origin+location.pathname+"?room="+O.id;
  const hostOff=!isOnline(R,R.host);
  const few=ps.length<MIN_PLAYERS;
  return { html:`
  <div class="card center">
    <p class="muted" style="margin:0">部屋番号</p>
    <div class="code-big">${esc(O.id)}</div>
    <div class="share"><input id="url" readonly value="${esc(url)}"><button class="btn small gold" id="copy">コピー</button></div>
    <p class="muted" style="margin:8px 0 0">このURLをみんなに送ってね</p>
  </div>
  <div class="card">
    <h2>参加者（${ps.length}人）</h2>
    <ul class="plist">${ps.map(p=>`<li class="${p.online===false?"off":""}"><span class="dot"></span>${p.id===O.pid?`<button class="avbtn" id="mypin">${avaHTML(pinOf(R,p.id))}</button>`:avaHTML(pinOf(R,p.id))}${R.host===p.id?"👑":""}${esc(p.name)}${p.id===O.pid?`<span class="tag me">あなた</span>`:p.online===false?`<span class="tag">おやすみ</span>${host?`<button class="kick" data-kick="${p.id}">外す</button>`:""}`:""}</li>`).join("")}</ul>
    <p class="muted" style="margin:8px 0 0">自分のアイコンをタップすると、${PIN_WORD}と色を変えられます。絵はこの順番で、となりの人に回ります</p>
  </div>
  ${host?`
  <div class="card"><h2>しりとり1本に 絵は何まい？</h2>${segHTML(LEN_OPTS,len,lenLabel,"len")}
    <p class="muted" style="margin:8px 0 0">人数ぶん（${ps.length}本）のしりとりが同時にすすみます。1人 ${lenOf(len,ps.length)}まい描きます</p></div>
  <div class="card"><h2>描く時間</h2>${segHTML(TIME_OPTS,secs,timeLabel,"sec")}</div>
  <button class="btn" id="start" ${few?"disabled":""}>${few?`あと${MIN_PLAYERS-ps.length}人まってね（${MIN_PLAYERS}人から）`:"スタート！"}</button>`:`
  <div class="ctrl-wait">👑 ${esc(nameOf(R,R.host))}さんがスタートするのを待ってね<br>（絵 ${lenOf(len,ps.length)}まいずつ・${timeLabel(secs)}）</div>
  ${hostOff?`<div class="gap"></div><button class="btn gold small" id="takeover">ホストを引きつぐ</button>`:""}`}
  <div class="gap"></div><button class="btn ghost small" id="leave">部屋を出る</button>`,
  bind(){
    $("copy").onclick=async()=>{ try{ await navigator.clipboard.writeText(url); toast("コピーしました"); }catch(e){ $("url").select(); toast("長押しでコピーしてね"); } };
    $("leave").onclick=leaveRoom;
    $("mypin").onclick=()=>{
      const others=onlinePlayers(R).filter(p=>p.id!==O.pid);
      showIconPicker(pinOf(R,O.pid),others.map(p=>p.ic),others.map(p=>+p.col),v=>{ store.set("pin",v); O.be.update(O.id,{[`players/${O.pid}/ic`]:v.ic,[`players/${O.pid}/col`]:v.col}); });
    };
    const t=$("takeover"); if(t) t.onclick=()=>O.be.update(O.id,{host:O.pid});
    if(host){
      app.querySelectorAll("[data-len]").forEach(b=>b.onclick=()=>{ store.set("len",+b.dataset.len); O.be.update(O.id,{"settings/len":+b.dataset.len}); });
      app.querySelectorAll("[data-sec]").forEach(b=>b.onclick=()=>{ store.set("osecs",+b.dataset.sec); O.be.update(O.id,{"settings/secs":+b.dataset.sec}); });
      app.querySelectorAll("[data-kick]").forEach(b=>b.onclick=()=>O.be.update(O.id,{[`players/${b.dataset.kick}`]:null}));
      $("start").onclick=()=>{
        const order=allPlayers(R).map(p=>p.id);
        if(order.length<MIN_PLAYERS) return;
        const total=lenOf(len,order.length);
        const sw=shuffle(START_WORDS); const starts=order.map((_,i)=>sw[i%sw.length]);
        O.be.update(O.id,{
          state:{phase:"draw",round:0,total,order,starts,secs,gameId:Date.now()},
          pics:null
        });
      };
    }
  }};
}

// ---- 読んで、描く（全員いっしょに）----
function vDraw(R){
  const s=ST(R), me=O.pid, order=orderOf(s), P=picsOf(R);
  const doneN=order.filter(p=>doneThisRound(R,p)).length;
  const countTxt=R2=>{ const o=orderOf(ST(R2)); return `${o.filter(p=>doneThisRound(R2,p)).length} / ${o.length} 人が描きおわった`; };
  const c=chainOf(s,me,s.round);
  const tk=`${s.gameId}-${s.round}`;
  if(O.L.tk!==tk){ O.L.tk=tk; O.L.stage="read"; O.L.draft={guess:"",word:""}; O.L.turn=null; }
  if(c>=0 && !P[picKey(c,s.round)]){
    const prev=prevPic(R,c,s.round), start=arr(s.starts)[c]||"しりとり";
    const head=`<div class="mebar">${s.round===0?"さいしょの1まい":`${s.round+1}まいめ`}<span class="cnt" id="wcount">${countTxt(R)}</span></div>`;
    if(O.L.stage==="draw" && O.L.turn){
      return { html: head+drawHTML(O.L.turn.word,s.secs||0), bind(){
        O.L.editing=true; O.L.light=R2=>{ const e=$("wcount"); if(e) e.textContent=countTxt(R2); };
        bindDraw(s.secs||0,img=>{
          O.L.editing=false; O.L.light=null; O.L.stage="sent";
          O.be.update(O.id,{[`pics/${picKey(c,s.round)}`]:{by:me,guess:O.L.turn.guess,word:O.L.turn.word,img}}).catch(()=>toast("送れませんでした。もう一度ためしてね"));
          toast("送りました！");
        });
      }};
    }
    return { html: head+readHTML(prev,start,O.L.draft), bind(){
      O.L.editing=true; O.L.light=R2=>{ const e=$("wcount"); if(e) e.textContent=countTxt(R2); };
      bindRead(prev,start,O.L.draft,r=>{ O.L.turn=r; O.L.stage="draw"; rerender(); });
    }};
  }
  const mine=c>=0?P[picKey(c,s.round)]:null;
  const canForce=R.host===me && doneN>=1 && doneN<order.length;
  return { html:`
  ${mine?`<div class="card center"><p class="lead">あなたの絵「${esc(mine.word)}」</p>${picHTML(mine.img,"mid")}</div>`:""}
  ${mine&&s.round>0?`<div class="card"><p class="lead" style="margin:0 0 4px">📿 あなたのつなぎ</p>${beadsHTML(entriesOf(allChains(R),me),{newest:true})}</div>`:""}
  <div class="card wait"><span class="em">🖍️</span><p>${mine?"みんなが描きおわるのを待ってね":"見ているところです"}</p><p class="muted">${doneN} / ${order.length} 人が描きおわった</p></div>
  <div class="card">${statusListHTML(R,order,p=>doneThisRound(R,p),"✅ 描けた","✏️ 描いてる")}</div>
  ${canForce?`<button class="btn ghost small" id="force">待たずに次へ進む</button><p class="muted center" style="color:#fff">まだの人の分は「おやすみ」になります</p>`:""}`,
  bind(){
    const f=$("force"); if(f) f.onclick=async()=>{ if(await askYesNo("まだ描いていない人がいます。待たずに次へ進みますか？","進む","待つ")) advanceRound(O.room); };
  }};
}

// ---- 答え合わせ（1本ずつ）----
function vReveal(R){
  const s=ST(R), n=orderOf(s).length, rc=s.rc||0, step=s.rs||0, ch=chainData(R,rc), who=whoOf(R);
  const done=step>=revealLen(ch), last=rc>=n-1, host=R.host===O.pid;
  if(done && chainLinks(ch).length && chainLinks(ch).every(l=>l.ok)){ const ck=`${s.gameId}-${rc}`; if(O.L.confKey!==ck){ O.L.confKey=ck; setTimeout(confetti,100); } }
  const btn = host ? `${!done&&step>=1?`<button class="btn ghost small skip" id="all">のこりを全部開く</button>`:""}<button class="btn ${done?"gold":""}" id="next">${revealBtnLabel(ch,step,last)}</button>`
    : `<div class="ctrl-wait">⏳ 👑${esc(nameOf(R,R.host))}さんが開くのを待ってね</div>${!isOnline(R,R.host)?`<div class="gap"></div><button class="btn gold small" id="takeover">ホストを引きつぐ</button>`:""}`;
  return { html:`${chainRevealHTML(ch,step,who,`しりとり ${rc+1}本め / ${n}本`)}<div class="sticky-btn">${btn}</div>`,
  bind(){
    if(step>0 && !done) scrollToFocus();
    const a=$("all"); if(a) a.onclick=()=>O.be.update(O.id,{"state/rs":revealLen(ch)});
    const t=$("takeover"); if(t) t.onclick=()=>O.be.update(O.id,{host:O.pid});
    const b=$("next"); if(!b) return;
    b.onclick=()=>{
      if(!done){ O.be.update(O.id,{"state/rs":step+1}); return; }
      if(last) O.be.update(O.id,{"state/phase":"final"});
      else O.be.update(O.id,{"state/rc":rc+1,"state/rs":0});
    };
  }};
}

// ---- 最終結果 ----
function vFinal(R){
  const s=ST(R), host=R.host===O.pid;
  const fk="final-"+s.gameId;
  if(O.L.confKey!==fk){ O.L.confKey=fk; setTimeout(confetti,100); }
  const chains=allChains(R), pts=totalPoints(chains), who=k=>({name:nameOf(R,k),p:pinOf(R,k)});
  const r=ranked(orderOf(s).map(pid=>({name:nameOf(R,pid),p:pinOf(R,pid),score:pts[pid]||0,note:!isOnline(R,pid)?"(おやすみ)":""})));
  return { html:`
  ${podiumHTML(r)}
  ${awardsHTML(chains,who)}
  ${myBeadsHTML(chains,orderOf(s),who,O.pid)}
  ${albumHTML(chains,who)}
  ${host?`<button class="btn" id="again">もう一回あそぶ（ロビーへ）</button>`:`<div class="ctrl-wait">👑${esc(nameOf(R,R.host))}さんが「もう一回」を押すと、ロビーにもどります</div>`}
  <div class="gap"></div><button class="btn ghost small" id="leave">部屋を出る</button>`,
  bind(){
    const a=$("again"); if(a) a.onclick=()=>{ O.be.update(O.id,{state:{phase:"lobby"},pics:null}); };
    $("leave").onclick=leaveRoom;
  }};
}

// ===================== スタート =====================
// 電波がなくても遊べるように（ホーム画面に追加したときも）
if("serviceWorker" in navigator && location.protocol==="https:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}
// テスト用
window.__KANA={lastKana,firstKana,links,sameWord,toHira,baseKana};
(function boot(){
  const m=location.search.match(/[?&]room=([A-Za-z0-9]{4,8})/);
  if(m) viewOnlineEntry(m[1].toUpperCase());
  else viewHome();
})();
