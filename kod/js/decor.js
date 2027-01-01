(function () {
  'use strict';
  const P=window.PL, canvas=document.getElementById('snow'), ctx=canvas.getContext('2d');
  let frame=0, previous=0, width=0, height=0;
  const flakes=Array.from({length:38},()=>({x:Math.random(),y:Math.random(),r:.6+Math.random()*1.25,s:6+Math.random()*14}));
  function resize(){width=innerWidth;height=innerHeight;const dpr=Math.min(devicePixelRatio||1,2);canvas.width=width*dpr;canvas.height=height*dpr;canvas.style.width=width+'px';canvas.style.height=height+'px';ctx?.setTransform(dpr,0,0,dpr,0,0);}
  function animate(time){
    frame=0;if(!ctx||document.hidden||!P.state?.profile.decor||P.reducedMotion())return;
    const delta=Math.min((time-previous)/1000,.05);previous=time;ctx.clearRect(0,0,width,height);ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--snow');
    flakes.forEach(f=>{f.y+=f.s*delta/height;f.x+=Math.sin(time/3000+f.s)*delta*.004;if(f.y>1){f.y=0;f.x=Math.random();}ctx.globalAlpha=.18+f.r*.14;ctx.beginPath();ctx.arc(f.x*width,f.y*height,f.r,0,Math.PI*2);ctx.fill();});
    frame=requestAnimationFrame(animate);
  }
  function branch(){
    const root=document.getElementById('festive');
    // build.py may supply an embedded --vetka; no URL request when the asset is absent.
    const asset=getComputedStyle(document.documentElement).getPropertyValue('--vetka').trim();
    root.hidden=!asset || asset==='none';
    document.body.classList.toggle('has-vetka',!root.hidden && !!P.state?.profile.decor);
    root.classList.toggle('on-today',P.screen==='today');
  }
  P.decor={
    refresh(){
      const enabled=!!P.state?.profile.decor;document.body.classList.toggle('with-decor',enabled);
      document.querySelectorAll('.card').forEach((card,i)=>{
        let cap=card.querySelector('.snow-cap');if(!enabled){cap?.remove();return;}if(cap)return;
        const ns='http://www.w3.org/2000/svg';
        cap=document.createElementNS(ns,'svg');cap.setAttribute('class','snow-cap');cap.setAttribute('viewBox','0 0 400 20');cap.setAttribute('preserveAspectRatio','none');cap.setAttribute('aria-hidden','true');
        const thin=i%4===1, depth=thin?5:10;
        let d='M1 15 Q6 7 15 9';
        for(let x=15,j=0;x<375;x+=30,j++){
          const peak=thin?7+(j+i)%2:2+(j*7+i*3)%6;
          const y=thin?10:8+(j+i)%3;
          d+=` Q${x+8} ${peak-2} ${x+16} ${peak+2} Q${x+23} ${y+1} ${x+30} ${y}`;
        }
        d+=' Q395 9 399 16 Q387 12 374 14';
        for(let x=374,j=0;x>20;x-=34,j++) d+=` Q${x-12} ${depth+7+(j+i)%3} ${x-34} ${thin?13:14+(j+i)%3}`;
        d+=' Q9 13 1 17 Z';
        const defs=document.createElementNS(ns,'defs'),gradient=document.createElementNS(ns,'linearGradient');gradient.id=`snow-tone-${i}`;gradient.setAttribute('x2','0');gradient.setAttribute('y2','1');
        [['0%','#ffffff'],['48%','#f4f9ff'],['100%','#b5cada']].forEach(([offset,color])=>{const stop=document.createElementNS(ns,'stop');stop.setAttribute('offset',offset);stop.setAttribute('stop-color',color);gradient.append(stop);});defs.append(gradient);
        const path=document.createElementNS(ns,'path');path.setAttribute('d',d);path.setAttribute('fill',`url(#snow-tone-${i})`);cap.append(defs,path);cap.style.height=(thin?14:20)+'px';card.append(cap);

      });
      branch();if(frame)cancelAnimationFrame(frame);frame=0;if(enabled&&!document.hidden&&!P.reducedMotion()){previous=performance.now();frame=requestAnimationFrame(animate);}else ctx?.clearRect(0,0,width,height);
    },
    spark(button){
      if(P.reducedMotion()||button.getAttribute('aria-pressed')!=='true')return;
      const rect=button.getBoundingClientRect();for(let i=0;i<8;i++){const dot=P.el('i','spark'),angle=i*Math.PI/4;dot.style.left=rect.x+rect.width/2+'px';dot.style.top=rect.y+rect.height/2+'px';document.body.append(dot);const anim=dot.animate([{transform:'translate(-50%,-50%) scale(1)',opacity:1},{transform:`translate(${Math.cos(angle)*28}px,${Math.sin(angle)*28}px) scale(.2)`,opacity:0}],{duration:500,easing:'cubic-bezier(.1,.8,.2,1)'});anim.onfinish=()=>dot.remove();}
    },
    scatter(origin,targets){
      if(P.reducedMotion())return;const start=origin.getBoundingClientRect();targets.forEach((name,i)=>{const target=document.querySelector(`[data-card="${name}"]`);if(!target)return;const end=target.getBoundingClientRect(),dot=P.el('i','thought-flight');dot.style.left=start.x+start.width/2+'px';dot.style.top=start.y+start.height/2+'px';document.body.append(dot);const animation=dot.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:`translate(${end.x+end.width/2-start.x-start.width/2}px,${end.y+30-start.y-start.height/2}px) scale(.3)`,opacity:0}],{duration:650,delay:i*65,easing:'cubic-bezier(.4,0,.2,1)',fill:'both'});animation.onfinish=()=>dot.remove();});
    }
  };
  window.addEventListener('resize',resize);document.addEventListener('visibilitychange',()=>P.decor.refresh());matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',()=>P.decor.refresh());resize();
})();
