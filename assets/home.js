(() => {
  const $ = selector => document.querySelector(selector);
  const stage = $('.landscape');
  const sky = $('.sky');
  const plane = $('.aircraft');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit', second: '2-digit'
  });
  function localTime() {
    const now = new Date();
    const parts = Object.fromEntries(clock.formatToParts(now).map(p => [p.type,p.value]));
    const time = $('#local-time');
    const text = parts.hour + ':' + parts.minute + ' ' + parts.dayPeriod;
    if (time.textContent !== text) {
      time.textContent = text;
      time.dateTime = now.toISOString();
      $('#hour').setAttribute('transform', 'rotate(' + (parts.hour * 30 + parts.minute * .5) + ' 12 12)');
      $('#minute').setAttribute('transform', 'rotate(' + parts.minute * 6 + ' 12 12)');
    }
    $('#second').setAttribute('transform', 'rotate(' + parts.second * 6 + ' 12 12)');
  }
  localTime();
  setInterval(localTime, 1000);

  // Keep the clicked control still while the illustrations move to the new layout.
  const projects = $('.projects');
  const illustrations = [...projects.querySelectorAll('.poster')];
  $('.views').hidden = false;
  $('.views').addEventListener('click', event => {
    const choice = event.target.closest('button');
    if (!choice || choice.getAttribute('aria-pressed') === 'true') return;
    const before = illustrations.map(el => el.getBoundingClientRect());
    projects.classList.toggle('list', choice.dataset.layout === 'list');
    document.querySelectorAll('.views button').forEach(btn => btn.setAttribute('aria-pressed', btn === choice));
    if (reduced.matches || !Element.prototype.animate) return;
    const after = illustrations.map(el => el.getBoundingClientRect());
    illustrations.forEach((el, i) => {
      const a = before[i], b = after[i];
      if (Math.min(a.top,b.top) > innerHeight) return;
      const x = a.x - b.x, y = a.y - b.y;
      el.animate([
        { transform: `translate(${x}px,${y}px) scale(${a.width/b.width},${a.height/b.height})`, transformOrigin:'top left' },
        { transform: 'none', transformOrigin:'top left' }
      ], { duration: 310, easing:'cubic-bezier(.2,.78,.25,1)' });
    });
    projects.querySelectorAll('.description,.result-line,.chevron').forEach(el =>
      el.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],
        {duration:190, delay:100, fill:'backwards'}));
  });

  const theme = $('.theme');
  const root = document.documentElement;
  function themeLabel() {
    const night = root.classList.contains('night');
    theme.title = night ? 'Switch to daylight' : 'Switch to night';
    theme.setAttribute('aria-label', theme.title);
    $('meta[name="theme-color"]').content = night ? '#101216' : '#fafaf8';
  }
  themeLabel();
  theme.addEventListener('click', () => {
    const change = () => {
      const night = root.classList.toggle('night');
      try { localStorage.setItem('ap:night', night ? '1' : '0'); } catch { /* Storage is optional. */ }
      themeLabel();
      if (sky.getContext('2d')) landscape();
    };
    if (!reduced.matches && document.startViewTransition) document.startViewTransition(change);
    else change();
  });

  // Only load third-party players when a visitor opens the corresponding story.
  const feature = $('#feature');
  if (feature.showModal) {
    document.querySelectorAll('[data-embed]').forEach(link => {
      link.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const media = document.createElement('iframe');
        media.title = link.querySelector('h3').textContent;
        media.referrerPolicy = 'strict-origin-when-cross-origin';
        if (link.hostname === 'ualr.edu') {
          media.setAttribute('sandbox','allow-scripts allow-top-navigation-by-user-activation');
        } else {
          media.allow = 'encrypted-media; picture-in-picture; fullscreen';
        }
        media.src = link.dataset.embed;
        feature.querySelector('a').href = link.href;
        feature.append(media);
        feature.showModal();
      });
    });
    feature.querySelector('button').onclick = () => feature.close();
    feature.onclose = () => feature.querySelector('iframe')?.remove();
  }

  if (!sky.getContext('2d')) return;
  const tau = Math.PI * 2;
  let w, h;
  const fit = canvas => {
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(3200000 / (w * h)));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    return ctx;
  };

  // Paint the landscape and the plane’s trail together at display resolution.
  function landscape() {
    w = stage.clientWidth;
    h = stage.clientHeight;
    const night = root.classList.contains('night');
    const c = fit(sky);
    const sx = w * .806, sy = h * .619;
    const s = Math.min(h, w * 1.23);
    const lake = .81;
    let seed = 97651;
    function rand() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function stops(g, colors) {
      colors.forEach(([i,color]) => g.addColorStop(i,color));
      return g;
    }
    function rect(color,x,y,a,b) {
      c.fillStyle = color;
      c.fillRect(x,y,a,b);
    }
    function circle(color,x,y,r) {
      c.beginPath();
      c.arc(x,y,r,0,tau);
      c.fillStyle = color;
      c.fill();
    }
    const glow = (x,y,r,colors) => stops(c.createRadialGradient(x,y,0,x,y,r), colors);
    rect(stops(c.createLinearGradient(0,0,0,sy + h*.12), night ? [
      [0,'#080f27'],[.31,'#172752'],[.55,'#33487c'],[.71,'#686497'],[.88,'#ca7990'],[1,'#ffa979']
    ] : [
      [0,'#528fbb'],[.36,'#82bbd4'],[.62,'#f2d7b6'],[.83,'#ffbd88'],[1,'#ffb579']
    ]),0,0,w,h);
    if (!night) circle(glow(sx,sy,s*.78,[[0,'#fff191'],[.18,'#ffaf51bb'],[.52,'#ff82451a'],[1,'#ff604000']]),sx,sy,s*.78);
    for (let i=0; i<w*.18; i++) {
      const x=rand()*w, y=rand()*sy*.78;
      c.globalAlpha = (.25+rand()*.72)*(1-y/sy)*(night?1:0);
      const size = rand()*.93+.3;
      circle('#fffce5',x,y,size);
      if (i%15===0) {
        rect('#fff8d0',x-.5,y-3,.8,6);
        rect('#fff8d0',x-3,y-.5,6,.8);
      }
    }
    c.globalAlpha = 1;
    if (night) {
      const mx=.845*w, my=.23*h, r=.078*s;
      circle(glow(mx,my,r*4,[[0,'#a9cef370'],[1,'#9acdf300']]),mx,my,r*4);
      c.fillStyle='#fff7dc';
      c.beginPath();
      c.arc(mx,my,r,0,Math.PI*1.5);
      c.bezierCurveTo(mx-r*.27,my-r*.23,mx+r*.23,my+r*.27,mx+r,my);
      c.fill();
      const streak=c.createLinearGradient(.15*w,.085*h,.23*w,.23*h);
      streak.addColorStop(0,'#eee0ff00');
      streak.addColorStop(1,'#fbfaff');
      c.strokeStyle=streak;
      c.beginPath();
      c.moveTo(.15*w,.085*h);
      c.lineTo(.23*w,.23*h);
      c.stroke();
    } else {
      circle('#fff9d6',sx,sy,s*.114);
      // Layered cloud banks, shaded on their lower edges.
      for (const [px, py, width] of [[.08,.32,.56],[.28,.41,.22],[.95,.26,.49],[.83,.39,.2],[.44,.19,.14]]) {
        const x=px*w, y=py*h, a=width*s;
        const paint=stops(c.createLinearGradient(0,y-a*.25,0,y),[
          [0,'#fff9dc'],[.68,'#ffecd6'],[1,'#f5dbcf44']
        ]);
        c.save();
        c.beginPath();
        c.rect(0,0,w,y);
        c.clip();
        for(let j=-12;j<=12;j++) {
          const size = (1-Math.abs(j)/13)*a*(.13+.15*rand());
          circle(paint,x+j*a*.09,y+size*.12,size);
        }
        c.restore();
      }
    }
    // Keep terrain silhouettes identical across daylight and night.
    seed = 37639;
    // Long, broken bands of clouds catch the last light.
    for (let i=0; i<35; i++) {
      const x=rand()*w, y=sy*(.58 + rand()*.49);
      const a=s*(.06 + rand()*.33);
      const depth = Math.max(.05,(y/sy-.52)*1.4);
      c.globalAlpha=depth*(night ? .74 : .52);
      c.fillStyle = y < sy*.8 ? '#f9ada0' : '#ffbf7a';
      c.beginPath();
      c.moveTo(x-a,y);
      for (let k=-10;k<=10;k++) {
        const height = (1 - Math.abs(k/10))*(.015+rand()*.046);
        c.lineTo(x+a*k/10,y-a*height);
      }
      c.lineTo(x+a,y);
      c.fill();
      rect('#ffdd97',x-a,y,a*1.94,1.1);
      rect('#ffd197',x-a*1.33,y+4,a*.97,.8);
    }
    c.globalAlpha=1;
    // Mountain silhouettes are a series of ridges at increasing depth.
    function ridge(points, color, roughness, trees) {
      const contour=[];
      let noise=0;
      for (let x=0;x<=w+2;x+=2) {
        const p=Math.min(.99999,x/w)*(points.length-1), index=Math.floor(p);
        const base=points[index]+(points[index+1]-points[index])*(p-index);
        noise=.88*noise + (rand()-.5)*roughness;
        const y=h*base + noise*.56;
        contour.push([x,y]);
      }
      c.fillStyle=color;
      c.beginPath();
      c.moveTo(0,h);
      for (const [x,y] of contour) c.lineTo(x,y);
      c.lineTo(w,h);
      c.closePath();
      c.fill();
      if (!trees) return;
      for (const [x,y] of contour) {
        if (rand()>.66) continue;
        const size=(.14+.86*rand()**3)*trees;
        c.beginPath();
        c.moveTo(x-size*.16,y+4);
        c.lineTo(x,y-size);
        c.lineTo(x+size*.16,y+4);
        c.fill();
      }
    }
    ridge([.63,.58,.67,.61,.69,.58,.65,.67,.73,.69,.74,.7,.61,.67], night?'#905678':'#da876b',3);
    ridge([.72,.68,.59,.64,.7,.72,.65,.72,.77,.74,.78,.76,.7,.69,.64], night?'#644a73':'#b7776a',2.6);
    ridge([.68,.58,.65,.63,.73,.77,.74,.78,.79,.81,.78,.75,.68], night?'#373761':'#695c6c',2.1,4);
    rect(stops(c.createLinearGradient(0,h*lake,0,h),night?[[0,'#ab87ab'],[.32,'#555582'],[1,'#1c263b']]:[[0,'#e48365'],[.32,'#805570'],[1,'#1c263b']]),0,h*lake,w,h);
    for (let i=0;i<680;i++) {
      const p=rand(), x=sx+(rand()-.5)*(.12+p*.5)*w;
      c.globalAlpha=rand()*.78;
      rect(night?'#b3a3d4':Math.abs(x-sx)<s*.087?'#ffe599':'#f99370',x,h*lake+h*p*.17,rand()*23+2,1.2);
    }
    c.globalAlpha=1;
    ridge([.54,.56,.63,.68,.67,.756,.741,.8,.84,.9,.94,.94,.91,.85,.77], night?'#2d304a':'#415267',1.65,7);
    ridge([.58,.62,.74,.72,.8,.797,.83,.864,.89,.93,1,1,.93,.906,.8], night?'#1a273c':'#233e52',1.1,9);
    // Evergreen branches silhouetted along the near bank.
    function pine(x,y,z) {
      rect('#0b111c',x-z*.014,y-z,z*.028,z*1.06);
      for(let j=0;j<13;j++) {
        const top=y-z+j*z*.061, a=z*(.036+j*.012);
        for(const sign of [-1,1]) {
          c.beginPath();
          c.moveTo(x,top);
          for(let k=1;k<=6;k++) {
            c.lineTo(x+sign*k*a/6,top+z*(k*.028 + rand()*.04));
            c.lineTo(x+sign*(k-1.2)*a/6,top+z*k*.027);
          }
          c.lineTo(x,top+z*.197);
          c.fill();
        }
      }
    }
    const bank=[.72,.84,.88,.895,.94,.96,.995,1.012,1.02,.95,.78];
    ridge(bank,'#0b111c',1.15,14);
    for(let x=-8;x<=w+18;x+=2+rand()*8) {
      const p=Math.max(0,Math.min(9.99,10*x/w)), j=Math.floor(p);
      const top=bank[j]+(bank[j+1]-bank[j])*(p-j);
      const z=(.055+rand()**2*.20)*s*(.42+Math.abs(x/w-.6)*1.65);
      pine(x,top*h+4,z);
    }
    // Subtle paper grain keeps the sky from banding.
    const grain=document.createElement('canvas');
    grain.width=grain.height=144;
    const g=grain.getContext('2d'), pixels=g.createImageData(144,144);
    for (let i=0;i<pixels.data.length;i+=4) {
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=rand()>.5?255:0;
      pixels.data[i+3]=rand()*13;
    }
    g.putImageData(pixels,0,0);
    rect(c.createPattern(grain,'repeat'),0,0,w,h);
    rect(stops(c.createLinearGradient(0,.91*h,0,h),[[0,'#0b111c00'],[1,'#0b111c']]),0,h*.91,w,h*.09);

    c.save();
    c.translate(w*.65,h*.35);
    const u=plane.offsetWidth/300;
    c.scale(u,u);
    c.lineWidth=2.75;
    c.setLineDash([9,10]);
    c.lineCap='round';
    const fade=c.createLinearGradient(-1040,0,-140,0);
    fade.addColorStop(0,'#ffedd100');
    fade.addColorStop(.55,'#fff8ddc9');
    fade.addColorStop(1,'#fff2ccda');
    c.strokeStyle=fade;
    c.beginPath();
    c.moveTo(-1110,67);
    c.bezierCurveTo(-920,115,-915,-59,-678,-48);
    c.bezierCurveTo(-480,-43,-319,92,-228,48);
    c.bezierCurveTo(-156,9,-245,-54,-255,3);
    c.bezierCurveTo(-267,66,-157,29,-119,21);
    c.stroke();
    c.restore();
  }

  landscape();
  const resize = () => {
    if(stage.clientWidth!==w || stage.clientHeight!==h) landscape();
  };
  window.addEventListener('resize',resize);
})();
