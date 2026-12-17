(() => {
  const $ = selector => document.querySelector(selector);
  const stage = $('.landscape');
  const sky = $('.sky');
  const course = $('.course');
  const plane = $('.aircraft');
  const play = $('.play');
  const motion = $('.motion');
  const flight = $('.flight');
  const result = $('.result');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clock = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  function localTime() { $('#local-time').textContent = clock.format(new Date()); }
  localTime();
  setInterval(localTime, 30000);
  $('.views').hidden = false;
  $('.views').addEventListener('click', event => {
    const choice = event.target.closest('button');
    if (!choice) return;
    $('.projects').classList.toggle('list', choice.dataset.layout === 'list');
    document.querySelectorAll('.views button').forEach(btn => btn.setAttribute('aria-pressed', btn === choice));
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

  if (!sky.getContext('2d') || !course.getContext('2d')) return;
  const tau = Math.PI * 2;
  let w, h, compact;
  const fit = canvas => {
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(3200000 / (w * h)));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    return ctx;
  };

  // Static landscape painted at the display resolution. Only the little plane
  // and its propeller move until a visitor starts a flight.
  function landscape() {
    w = stage.clientWidth;
    h = stage.clientHeight;
    compact = matchMedia('(max-width:740px)').matches;
    const c = fit(sky);
    const sx = w * (compact ? .79 : .805), sy = h * (compact ? .747 : .656);
    const s = Math.min(h, w * 1.23);
    const lake = compact ? .855 : .81;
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
    rect(stops(c.createLinearGradient(0,0,0,sy + h*.12),[
      [0,'#0b172b'],[.31,'#223858'],[.55,'#5d6383'],[.71,'#bf7f7e'],[.88,'#ff9f64'],[1,'#ffcc80']
    ]),0,0,w,h);
    circle(glow(sx,sy,s*.78,[[0,'#fff191'],[.18,'#ffaf51bb'],[.52,'#ff82451a'],[1,'#ff604000']]),sx,sy,s*.78);
    for (let i=0; i<w*.18; i++) {
      const x=rand()*w, y=rand()*sy*.78;
      c.globalAlpha = (.25+rand()*.72)*(1-y/sy);
      const size = rand()*.93+.3;
      circle('#fffce5',x,y,size);
      if (i%15===0) {
        rect('#fff8d0',x-.5,y-3,.8,6);
        rect('#fff8d0',x-3,y-.5,6,.8);
      }
    }
    c.globalAlpha = 1;
    circle('#fff5bd',sx,sy,s*.111);
    // Long, broken bands of clouds catch the last light.
    for (let i=0; i<35; i++) {
      const x=rand()*w, y=sy*(.58 + rand()*.49);
      const a=s*(.06 + rand()*.33);
      const depth = Math.max(.05,(y/sy-.52)*1.4);
      c.globalAlpha=depth*.74;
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
        const y=h*(base + (compact ? (1-base)*.24 : 0)) + noise;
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
    ridge([.63,.58,.67,.61,.69,.58,.65,.67,.73,.69,.74,.7,.61,.67], '#b66660',3);
    ridge([.72,.68,.59,.64,.7,.72,.65,.72,.77,.74,.78,.76,.7,.69,.64], '#87505b',2.6);
    ridge([.68,.58,.65,.63,.73,.77,.74,.78,.79,.81,.78,.75,.68], '#503d56',2.1,6);
    rect(stops(c.createLinearGradient(0,h*lake,0,h),[[0,'#e48365'],[.32,'#805570'],[1,'#1c263b']]),0,h*lake,w,h);
    for (let i=0;i<680;i++) {
      const p=rand(), x=sx+(rand()-.5)*(.12+p*.5)*w;
      c.globalAlpha=rand()*.78;
      rect(Math.abs(x-sx)<s*.087?'#ffe599':'#f99370',x,h*lake+h*p*.17,rand()*23+2,1.2);
    }
    c.globalAlpha=1;
    ridge([.54,.56,.63,.68,.67,.756,.741,.8,.84,.9,.94,.94,.91,.85,.77], '#2d304a',1.65,11);
    ridge([.58,.62,.74,.72,.8,.797,.83,.864,.89,.93,1,1,.93,.906,.8], '#1a273c',1.1,15);
    // Keep the near bank dark behind the lettering.
    rect(stops(c.createLinearGradient(0,0,compact?0:w*.8,compact?h*.75:0),
      [[0,'#091627ed'],[.32,'#0e1c32de'],[.6,'#141e36a1'],[.91,'#0d183000']]),0,0,w,h);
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
      const z=(.022+rand()**2*.12)*s*(.42+Math.abs(x/w-.6)*1.65);
      pine(x,(top+(compact?(1-top)*.24:0))*h+10,z);
    }
    // Subtle paper grain keeps the sky from banding.
    const grain=document.createElement('canvas');
    grain.width=grain.height=144;
    const g=grain.getContext('2d'), pixels=g.createImageData(144,144);
    for (let i=0;i<pixels.data.length;i+=4) {
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=rand()>.5?255:0;
      pixels.data[i+3]=rand()*12;
    }
    g.putImageData(pixels,0,0);
    rect(c.createPattern(grain,'repeat'),0,0,w,h);
    rect(stops(c.createLinearGradient(0,.91*h,0,h),[[0,'#0b111c00'],[1,'#0b111c']]),0,h*.91,w,h*.09);
    fit(course);
    if (!stage.classList.contains('playing')) trail();
  }
  function trail() {
    const c=course.getContext('2d');
    c.clearRect(0,0,w,h);
    c.save();
    c.translate(w*(compact ? .6 : .74),h*(compact ? .61 : .42));
    const u=plane.offsetWidth/300;
    c.scale(u,u);
    c.lineWidth=1.65;
    c.setLineDash([6,8]);
    c.lineCap='round';
    const fade=c.createLinearGradient(compact ? -465 : (w < 860 ? -247 : -310),0,-140,0);
    fade.addColorStop(0,'#ffedd100');
    fade.addColorStop(1,'#fff2ccda');
    c.strokeStyle=fade;
    c.beginPath();
    c.moveTo(-480,compact?70:-95);
    c.bezierCurveTo(-370,compact?80:-115,-295,84,-228,48);
    c.bezierCurveTo(-156,9,-245,-54,-255,3);
    c.bezierCurveTo(-267,66,-157,29,-119,21);
    c.stroke();
    c.restore();
  }

  const controls=$('.controls');
  const exit=$('.exit');
  const score=$('.score');
  const ctx=course.getContext('2d');
  const heights=[.51,.34,.55,.69,.45,.28,.48,.65];
  let frame, last, y, target, pitch, distance, passed, points, running;
  const keys=new Set();
  const sparks=[];
  const wake=[];
  const clampY = n => Math.max(.16, Math.min(.84, n));
  function updateScore() { score.textContent = points+' / '+heights.length+' rings'; }
  function fly(now) {
    if (!running) return;
    const dt = Math.min(.045,Math.max(0,(now-last)/1000));
    last=now;
    const speed = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
    target=clampY(target+speed*dt*.56);
    y+=(target-y)*(1-Math.exp(-dt*10));
    pitch+=(Math.max(-23,Math.min(23,(target-y)*210))-pitch)*(1-Math.exp(-dt*12));
    plane.style.transform = `translate(-50%,calc(${y*h}px - 50%)) rotate(${pitch}deg)`;
    ctx.clearRect(0,0,w,h);
    distance+=dt/(compact?2.7:2.45);
    const rx=w*.24, ry=y*h;
    const r=Math.min(h*.104,w*.138);
    const smoke=ctx.createLinearGradient(0,0,rx,0);
    smoke.addColorStop(0,'#ffefce00');
    smoke.addColorStop(1,'#fff8e1bb');
    wake.push({x:rx,y:ry});
    ctx.strokeStyle=smoke;
    ctx.lineWidth=2;
    ctx.beginPath();
    for(const point of wake) {
      ctx.lineTo(point.x,point.y);
      point.x-=w*dt*.65;
    }
    ctx.stroke();
    while(wake.length && wake[0].x<0) wake.shift();
    heights.forEach((level,i) => {
      const p=.73+i*.6-distance;
      if (p> .85 || p<-.35) return;
      const x=rx+w*p, cy=level*h;
      if (p<=0 && i===passed) {
        passed++;
        if(Math.abs(ry-cy)<r) {
          points++;
          updateScore();
          for(let j=0;j<24;j++) sparks.push({x,y:cy,a:j*tau/24,age:0});
        }
      }
      ctx.save();
      ctx.translate(x,cy);
      ctx.globalAlpha=Math.min(1,Math.max(0,1+p*5));
      ctx.beginPath();
      ctx.ellipse(0,0,r*.34,r,0,0,tau);
      ctx.lineWidth=10;
      ctx.strokeStyle='#9e4119';
      ctx.stroke();
      ctx.strokeStyle='#ffbe48';
      ctx.lineWidth=7;
      ctx.stroke();
      ctx.lineWidth=3;
      ctx.strokeStyle='#fff8c5';
      ctx.setLineDash([r*.32,r*.21]);
      ctx.lineDashOffset=distance*120;
      ctx.stroke();
      ctx.restore();
    });
    for(let j=sparks.length-1;j>=0;j--) {
      const part=sparks[j];
      part.age+=dt*1.8;
      if (part.age>=1) { sparks.splice(j,1); continue; }
      const d=r*(.92+part.age*.88);
      ctx.fillStyle=j%2?'#fff5cf':'#ffb242';
      ctx.fillRect(part.x+Math.cos(part.a)*d,part.y+Math.sin(part.a)*d,6*(1-part.age),6*(1-part.age));
    }
    if(distance>.73+(heights.length-1)*.6+.29){
      running=false;
      controls.hidden=true;
      result.hidden=false;
      exit.hidden=true;
      $('.result h2').textContent=points+' of 8 rings';
      $('.replay').focus({preventScroll:true});
      return;
    }
    frame=requestAnimationFrame(fly);
  }
  function begin() {
    stage.scrollIntoView({block:'start',behavior:'instant'});
    stage.classList.add('playing');
    resize();
    flight.hidden=false;
    result.hidden=true;
    controls.hidden=exit.hidden=false;
    plane.disabled=true;
    y=target=.51;
    keys.clear();
    sparks.length=wake.length=0;
    distance=passed=points=pitch=0;
    updateScore();
    exit.focus({preventScroll:true});
    running=true;
    last=performance.now();
    fly(last);
  }
  function leave(event) {
    cancelAnimationFrame(frame);
    running=false;
    flight.hidden=true;
    stage.classList.remove('playing');
    resize();
    plane.disabled=false;
    plane.style.transform='';
    trail();
    if (event?.type !== 'focusin') play.focus({preventScroll:true});
  }
  [play,plane,$('.replay')].forEach(button=>button.addEventListener('click',begin));
  [exit,$('.finish')].forEach(button=>button.addEventListener('click',leave));
  document.addEventListener('focusin',event=>{
    if (!flight.hidden && !flight.contains(event.target)) leave(event);
  });
  document.addEventListener('keydown',event=>{
    if(flight.hidden) return;
    if(event.key==='Escape') leave();
    if(running && ['ArrowUp','ArrowDown'].includes(event.key)) {
      event.preventDefault();
      keys.add(event.key);
    }
  });
  document.addEventListener('keyup',event=>keys.delete(event.key));
  window.addEventListener('blur',()=>keys.clear());
  function steer(event) {
    if(!running || event.target.closest('button')) return;
    target=clampY((event.clientY-stage.getBoundingClientRect().top)/h);
  }
  flight.addEventListener('pointerdown',steer);
  flight.addEventListener('pointermove',steer);
  function setStill(still) {
    stage.classList.toggle('still',still);
    motion.setAttribute('aria-label',still?'Resume animation':'Pause animation');
  }
  setStill(reduced.matches);
  reduced.addEventListener('change',()=>setStill(reduced.matches));
  motion.addEventListener('click',()=>setStill(!stage.classList.contains('still')));
  play.hidden=plane.hidden=motion.hidden=false;
  landscape();
  const resize = () => {
    if(stage.clientWidth!==w || stage.clientHeight!==h) landscape();
  };
  window.addEventListener('resize',resize);
})();
