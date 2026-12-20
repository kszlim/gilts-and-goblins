// Use the same hand-drawn type and pose atlas on both web entry points.
// The HTML and static artwork stay usable while the optional sheets load.
const sheet = path => new URL(path, import.meta.url).href;
const type = {
  B: [17,1,10], G: [97,1,11], I: [129,1,5], L: [177,1,10],
  N: [209,1,11], O: [225,1,11], S: [33,17,10], T: [49,17,11],
  '&': [161,17,13], ' ': [0,0,3],
};
async function image(path) {
  const texture = new Image();
  texture.src = sheet(path);
  await texture.decode();
  return texture;
}

async function titleType(title) {
  const text = title.textContent.trim().toUpperCase().replace(/\s+/g, ' ');
  if (text !== 'GILTS & GOBLINS') return;
  const atlas = await image('assets/fonts/diecast.png?v=4f6fe87c2ec60ae721f2');
  if (!title.isConnected) return;
  if (atlas.naturalWidth !== 256 || atlas.naturalHeight !== 48) return;
  const ink = document.createElement('canvas');
  const brush = ink.getContext('2d');
  if (!brush) return;
  ink.setAttribute('aria-hidden','true');
  ink.className = 'letterpress';
  const launch = !!title.closest('.notice');
  const width = row => Array.from(row).reduce((sum,c)=>sum+type[c][2]+1,-1);
  let previous = '';
  function fit() {
    const available = title.clientWidth;
    if (!available) return;
    const short = launch && innerHeight <= 510 && innerWidth > innerHeight;
    const compact = (launch || innerWidth < 731) && available >= width(text)*1.85;
    const rows = compact ? [text] : ['GILTS &','GOBLINS'];
    const w = Math.max(...rows.map(width)), h = rows.length*17-3;
    const max = launch ? (short ? 35 : 80) : innerWidth<731 ? 90 : 218;
    const ratio = devicePixelRatio || 1;
    const step = Math.max(1, Math.floor(Math.min(available/w,max/h)*ratio))/ratio;
    const key = [compact,step,innerWidth < 731].join('/');
    if (key===previous) return;
    previous=key;
    ink.width=w;
    ink.height=h;
    brush.imageSmoothingEnabled=false;
    for (const [i,row] of rows.entries()) {
      let x = launch || innerWidth < 731 ? Math.floor((w-width(row))/2) : 0;
      for (const c of row) {
        const [u,v,n] = type[c];
        if (c!==' ') {
          brush.drawImage(atlas,u,v,n,14,x,i*17,n,14);
          brush.globalCompositeOperation='source-in';
          // Tint just this letter, never the transparent counters or its neighbors.
          brush.save();
          brush.beginPath();
          brush.rect(x,i*17,n,14);
          brush.clip();
          brush.fillStyle=c==='&'?'#fff6da':'#ffe47f';
          brush.fillRect(x,i*17,n,14);
          brush.restore();
          brush.globalCompositeOperation='source-over';
        }
        x+=n+1;
      }
    }
    ink.style.width=(w*step)+'px';
    ink.style.height=(h*step)+'px';
  }
  const name=document.createElement('span');
  name.className='typed-name';
  name.textContent='Gilts & Goblins';
  title.replaceChildren(name,ink);
  title.classList.add('stamped');
  fit();
  const size = new ResizeObserver(fit);
  size.observe(title);
  window.addEventListener('resize', fit, {passive:true});
  title.closest('#intro')?.addEventListener('enter-game', () => {
    size.disconnect();
    window.removeEventListener('resize', fit);
  }, {once:true});
}

async function weighmaster(container) {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  if (navigator.connection?.saveData || !Element.prototype.animate) return;
  const poses=await image('assets/art/menu/aster-motion-v1.png?v=f3f57ee600c1f232464f');
  if (!container.isConnected) return;
  if (poses.naturalWidth!==648 || poses.naturalHeight!==648) return;
  // Bird chirp, a tipping balance, an incredulous blink and a flash on
  // the star. Hold the individual drawings for their authored durations.
  const exposure=[[0,2100],[1,95],[2,145],[1,95],[3,105],[4,125],
    [5,240],[0,1300],[6,85],[7,115],[8,140],[0,1800]];
  const duration=exposure.reduce((sum,pair)=>sum+pair[1],0);
  let time=0;
  const keyframes=exposure.map(([frame,hold])=>{
    const position=(frame%3*50)+'% '+(Math.floor(frame/3)*50)+'%';
    const key={offset:time/duration,backgroundPosition:position,easing:'steps(1, end)'};
    time+=hold;
    return key;
  });
  keyframes.push({...keyframes[0],offset:1});
  const layer=document.createElement('span');
  layer.className='assayer-cels';
  layer.style.backgroundImage='url("'+poses.src+'")';
  container.append(layer);
  const motion=layer.animate(keyframes,{iterations:Infinity,duration});
  let visible=true;
  const update=()=>{
    if (reduced.matches || document.hidden || !visible) motion.pause();
    else motion.play();
    layer.hidden=reduced.matches;
    container.classList.toggle('moving',!layer.hidden);
  };
  const eye=new IntersectionObserver(entries=>{
    visible=entries.some(entry=>entry.isIntersecting);
    update();
  });
  eye.observe(container);
  reduced.addEventListener('change',update);
  document.addEventListener('visibilitychange',update);
  container.closest('#intro')?.addEventListener('enter-game', () => {
    eye.disconnect();
    motion.cancel();
    reduced.removeEventListener('change', update);
    document.removeEventListener('visibilitychange', update);
    layer.remove();
    container.classList.remove('moving');
  }, {once:true});
  update();
}

if ('ResizeObserver' in window && !matchMedia('(forced-colors: active)').matches) {
  for (const title of document.querySelectorAll('[data-pixel-title]')) {
    titleType(title).catch(()=>{});
  }
}
if ('IntersectionObserver' in window) {
  for (const scene of document.querySelectorAll('[data-weighmaster]')) {
    weighmaster(scene).catch(()=>{});
  }
}
