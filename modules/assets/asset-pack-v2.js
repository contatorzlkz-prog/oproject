(function (global) {
  "use strict";

  // RONIN Asset Pack V2 — art overrides only. The original public API remains
  // untouched; this module replaces 11 existing records inside its registry.
  const pack = global.RoninAssetPack;
  const internals = pack && pack.__editorInternals;
  if (!pack || !internals || !internals.SPRITE_MAP || !internals.SPRITE_LIST) {
    console.error("[RONIN Asset Pack V2] Asset Pack V1 registry unavailable.");
    return;
  }

  const P = {
    ink:"#0f131c",
    w0:"#18141a",w1:"#2b2124",w2:"#43312d",w3:"#5f453b",w4:"#7e5d4c",w5:"#9e7c64",
    r0:"#261118",r1:"#4b1920",r2:"#782428",r3:"#a33332",r4:"#c94c42",
    s0:"#141923",s1:"#252e3b",s2:"#3c4757",s3:"#566476",s4:"#758597",s5:"#97a7b6",
    m0:"#111d1c",m1:"#1d342d",m2:"#2c503f",m3:"#427151",m4:"#629265",
    p0:"#2b1929",p1:"#542c44",p2:"#874863",p3:"#b86d86",p4:"#dfa3b3",p5:"#f2cfd6",
    b0:"#241d17",b1:"#4a3e28",b2:"#7a683b",b3:"#ab9452",
    f0:"#b84a27",f1:"#e38b34",f2:"#f7d47c",t0:"#2e261d",t1:"#594a36",t2:"#877353",t3:"#b39d76",
    c0:"#7b8594",c1:"#cfd6df"
  };
  const KEYS = Object.keys(P);
  const IDS = Object.fromEntries(KEYS.map((key, i) => [key, i + 1]));
  const RGBA = [[0,0,0,0], ...KEYS.map(key => {
    const hex = P[key].slice(1);
    return [parseInt(hex.slice(0,2),16), parseInt(hex.slice(2,4),16), parseInt(hex.slice(4,6),16), 255];
  })];

  class PB {
    constructor(w,h) { this.width=w; this.height=h; this.grid=new Uint8Array(w*h); }
    px(x,y,key) {
      x=Math.floor(x); y=Math.floor(y);
      if(x<0||y<0||x>=this.width||y>=this.height) return;
      this.grid[y*this.width+x] = key == null ? 0 : (IDS[key] || 0);
    }
    rect(x,y,w,h,key) {
      for(let yy=0;yy<h;yy++) for(let xx=0;xx<w;xx++) this.px(x+xx,y+yy,key);
    }
    hline(x,y,len,key) { this.rect(x,y,len,1,key); }
    vline(x,y,len,key) { this.rect(x,y,1,len,key); }
    line(x0,y0,x1,y1,key) {
      let x=Math.floor(x0),y=Math.floor(y0),ex=Math.floor(x1),ey=Math.floor(y1);
      const dx=Math.abs(ex-x),dy=Math.abs(ey-y),sx=x<ex?1:-1,sy=y<ey?1:-1;
      let err=dx-dy;
      while(true){this.px(x,y,key);if(x===ex&&y===ey)break;const e2=2*err;if(e2>-dy){err-=dy;x+=sx;}if(e2<dx){err+=dx;y+=sy;}}
    }
    poly(points,key) {
      let minY=this.height,maxY=0;
      for(const p of points){minY=Math.min(minY,Math.floor(p[1]));maxY=Math.max(maxY,Math.ceil(p[1]));}
      minY=Math.max(0,minY);maxY=Math.min(this.height-1,maxY);
      for(let y=minY;y<=maxY;y++){
        const nodes=[];let j=points.length-1;
        for(let i=0;i<points.length;i++){
          const yi=points[i][1],yj=points[j][1],xi=points[i][0],xj=points[j][0];
          if((yi<y+0.5&&yj>=y+0.5)||(yj<y+0.5&&yi>=y+0.5)) nodes.push(xi+((y+0.5-yi)/(yj-yi))*(xj-xi));
          j=i;
        }
        nodes.sort((a,b)=>a-b);
        for(let i=0;i<nodes.length;i+=2){
          if(i+1>=nodes.length)break;
          const a=Math.max(0,Math.ceil(nodes[i]-0.5)),b=Math.min(this.width-1,Math.floor(nodes[i+1]-0.5));
          for(let x=a;x<=b;x++)this.px(x,y,key);
        }
      }
    }
    ellipse(cx,cy,rx,ry,key) {
      for(let y=Math.floor(cy-ry);y<=Math.ceil(cy+ry);y++)
        for(let x=Math.floor(cx-rx);x<=Math.ceil(cx+rx);x++){
          const dx=(x-cx)/rx,dy=(y-cy)/ry;if(dx*dx+dy*dy<=1)this.px(x,y,key);
        }
    }
    cluster(cx,cy,rx,ry,key,phase=0,jagged=0.17) {
      for(let y=Math.floor(cy-ry-2);y<=Math.ceil(cy+ry+2);y++)
        for(let x=Math.floor(cx-rx-2);x<=Math.ceil(cx+rx+2);x++){
          const dx=(x-cx)/rx,dy=(y-cy)/ry,a=Math.atan2(dy,dx);
          const wobble=1+jagged*Math.sin(a*3+phase)+(jagged*.6)*Math.cos(a*5-phase*1.7);
          if(dx*dx+dy*dy<=wobble*wobble)this.px(x,y,key);
        }
    }
    selOutline(dark="ink",light="ink") {
      const copy=new Uint8Array(this.grid);
      for(let y=0;y<this.height;y++)for(let x=0;x<this.width;x++){
        const i=y*this.width+x;if(copy[i])continue;
        const top=y>0&&copy[(y-1)*this.width+x],left=x>0&&copy[y*this.width+x-1];
        const bottom=y+1<this.height&&copy[(y+1)*this.width+x],right=x+1<this.width&&copy[y*this.width+x+1];
        if(top||left)this.grid[i]=IDS[dark];else if(bottom||right)this.grid[i]=IDS[light];
      }
    }
    toCanvas() {
      const c=document.createElement("canvas");c.width=this.width;c.height=this.height;
      const ctx=c.getContext("2d"),img=ctx.createImageData(this.width,this.height),d=img.data;
      for(let i=0;i<this.grid.length;i++){const col=RGBA[this.grid[i]],o=i*4;d[o]=col[0];d[o+1]=col[1];d[o+2]=col[2];d[o+3]=col[3];}
      ctx.putImageData(img,0,0);return c;
    }
  }

  function torii(frame=0) {
    const b=new PB(96,104);
    b.poly([[24,13],[30,13],[29,94],[22,94]],"r2");b.vline(24,14,79,"r3");b.vline(23,35,58,"r4");b.vline(29,14,79,"r1");b.vline(28,30,63,"r1");
    b.poly([[65,13],[71,13],[73,94],[66,94]],"r2");b.vline(66,14,79,"r3");b.vline(65,14,40,"r4");b.vline(71,14,79,"r1");b.vline(72,42,51,"r0");
    for(let y=84;y<=93;y++){b.px(23,y,"r1");b.px(28,y,"w1");b.px(67,y,"r1");b.px(72,y,"w1");}
    b.rect(22,90,2,4,"m2");b.rect(71,89,2,5,"m1");
    b.rect(14,24,68,6,"r2");b.hline(14,24,68,"r4");b.hline(14,25,68,"r3");b.hline(14,29,68,"r0");
    [21,30,63,72].forEach(x=>b.rect(x,23,2,8,"w1"));
    b.rect(44,14,8,10,"r1");b.rect(45,15,6,8,"w0");b.vline(44,14,10,"r3");b.px(47,16,"b3");b.px(48,17,"b2");b.px(47,19,"b3");b.px(48,20,"b2");
    b.poly([[9,8],[86,8],[82,13],[13,13]],"r2");b.hline(10,8,76,"r3");b.hline(13,13,70,"r0");b.rect(15,13,66,2,"r1");
    b.poly([[4,2],[16,4],[80,4],[91,2],[89,7],[78,8],[17,8],[6,7]],"s1");
    b.line(5,2,16,4,"s4");b.hline(16,4,64,"s4");b.line(80,4,90,2,"s3");b.hline(10,5,76,"s2");b.rect(4,3,2,3,"b2");b.rect(90,3,2,3,"b1");
    for(let x=31;x<=64;x++){const sag=Math.round(Math.sin(((x-31)/33)*Math.PI)*3),y=30+sag;b.px(x,y,"t3");b.px(x,y+1,"t2");if(x>40&&x<55)b.px(x,y+2,"t0");if(x%3===0)b.px(x,y,"t1");}
    const sway=frame===1?1:frame===2?-1:0;
    [37,47,57].forEach((sx,i)=>{const y=i===1?33:32;b.rect(sx,y,2,2,"c1");b.rect(sx+1+sway,y+2,2,2,"c1");b.px(sx+sway,y+2,"c0");b.rect(sx+sway,y+4,2,2,"c1");b.px(sx+1+sway,y+6,"c0");});
    b.rect(21,94,9,4,"s2");b.hline(21,94,9,"s4");b.rect(19,98,13,5,"s1");b.hline(19,98,13,"s4");b.vline(19,98,5,"s3");b.rect(28,99,4,4,"s0");b.rect(20,100,3,2,"m2");
    b.rect(65,94,9,4,"s2");b.hline(65,94,9,"s4");b.rect(63,98,13,5,"s1");b.hline(63,98,13,"s4");b.vline(63,98,5,"s3");b.rect(72,99,4,4,"s0");b.rect(71,100,4,2,"m1");
    b.selOutline("ink","w1");b.hline(19,103,13,"ink");b.hline(63,103,13,"ink");return b.toCanvas();
  }

  function toroLantern(frame=0) {
    const b=new PB(32,56);
    b.rect(15,2,2,2,"s4");b.rect(14,4,4,3,"s2");b.px(14,4,"s5");b.px(17,5,"s1");
    b.poly([[12,7],[19,7],[28,14],[28,16],[24,16],[7,16],[3,16],[3,14]],"s2");
    b.poly([[12,7],[15,7],[13,15],[4,15]],"s3");b.line(12,7,4,14,"s5");b.hline(4,15,11,"s4");
    b.poly([[18,7],[19,7],[27,14],[20,15]],"s1");b.hline(15,16,13,"s0");
    b.rect(21,11,3,2,"m2");b.px(22,10,"m3");b.rect(7,13,2,2,"m2");
    b.rect(9,17,14,11,"s1");b.rect(9,17,2,11,"s3");b.vline(9,17,11,"s4");b.rect(21,17,2,11,"s1");b.hline(9,17,14,"s2");b.hline(9,27,14,"s2");
    b.rect(11,18,10,9,"s0");const g=frame===1?1:0;b.rect(12-g,20,8+g*2,6,"f0");b.rect(13,20-(frame===2?1:0),6,5,"f1");b.rect(14,21,4,3,"f2");b.vline(15,18,9,"s1");
    b.poly([[7,28],[24,28],[21,32],[10,32]],"s2");b.hline(7,28,17,"s4");b.hline(8,29,9,"s3");b.hline(10,32,12,"s0");
    b.rect(12,33,8,15,"s2");b.vline(12,33,15,"s4");b.vline(13,33,15,"s3");b.vline(18,33,15,"s1");b.vline(19,33,15,"s0");
    b.rect(11,39,10,2,"s3");b.hline(11,39,10,"s5");b.hline(11,41,10,"s0");b.rect(17,43,3,5,"m1");b.px(18,42,"m2");
    b.rect(9,48,14,3,"s2");b.hline(9,48,14,"s4");b.rect(6,51,20,4,"s1");b.hline(6,51,20,"s4");b.vline(6,51,4,"s3");b.rect(19,52,7,3,"s0");b.rect(7,52,3,2,"m2");
    b.selOutline("ink","s1");b.hline(6,55,20,"ink");return b.toCanvas();
  }

  function bambooCluster(frame=0) {
    const b=new PB(56,96),sway=frame===1?1:0;
    function culm(baseX,topX,topY,bottomY,width,step){
      for(let y=topY;y<=bottomY;y++){const t=(y-topY)/(bottomY-topY),cx=Math.round(topX+(baseX-topX)*t),node=(bottomY-y)%step===0;
        for(let dx=0;dx<width;dx++){let c="m2";if(dx===0)c="m4";else if(dx===1&&width>=3)c="m3";else if(dx===width-1)c="m1";b.px(cx+dx,y,c);}
        if(node&&y>topY+3&&y<bottomY-3){b.hline(cx-1,y,width+2,"m0");b.hline(cx,y-1,width,"m4");}
      }
    }
    function leaf(x,y,dx,dy,len,tone){for(let i=0;i<len;i++){const lx=Math.round(x+dx*i),ly=Math.round(y+dy*i+i*i*.04);b.px(lx,ly,tone);if(i>1&&i<len-2)b.px(lx,ly+1,tone==="m4"?"m3":"m1");}}
    culm(27,25+sway,46,94,2,13);culm(39,43+sway,18,93,3,15);culm(15,11+sway,24,93,3,14);culm(21,18+sway,6,93,4,16);culm(31,34+sway,2,94,4,17);
    [[19+sway,22,-1,-.5,9],[21+sway,38,1,-.4,8],[34+sway,18,1,-.5,10],[33+sway,35,-1,-.4,9],[13+sway,40,-1,-.3,8],[41+sway,33,1,-.3,8]].forEach(([x,y,dx,dy,l])=>b.line(x,y,x+dx*l,y+dy*l,"m1"));
    [[11+sway,16,-1],[25+sway,12,1],[39+sway,10,1],[44+sway,24,1],[9+sway,31,-1],[28+sway,28,-1],[16+sway,46,1],[38+sway,42,-1]].forEach(([x,y,d])=>{
      leaf(x,y+2,d*1.1,.4,8,"m1");leaf(x-d,y+3,-d*.8,.6,6,"m0");leaf(x,y,d*1.2,.1,9,"m2");leaf(x,y-1,d*.9,-.4,8,"m3");leaf(x-1,y-2,d*.7,-.7,7,"m4");
    });
    b.cluster(28,92,14,3.5,"w1",.4,.2);b.cluster(26,91,11,2.5,"m1",1.1,.25);b.cluster(23,90,6,1.8,"m3",.2,.2);
    b.poly([[11,94],[12,85],[13,94]],"m3");b.px(12,84,"m4");b.selOutline("ink","m0");b.hline(14,95,28,"ink");return b.toCanvas();
  }

  function sakuraTree(frame=0) {
    const b=new PB(88,88);
    b.cluster(54,28,22,14,"p0",.5,.18);b.cluster(28,30,18,13,"p1",1.2,.18);b.cluster(44,18,21,12,"p1",2.1,.16);
    b.poly([[30,86],[38,79],[41,86]],"w1");b.poly([[46,79],[57,86],[49,86]],"w0");b.poly([[37,86],[42,77],[47,86]],"w2");b.line(32,85,39,79,"w4");b.line(39,85,42,78,"w3");
    b.poly([[39,82],[38,66],[36,52],[41,40],[46,40],[43,53],[46,67],[47,82]],"w2");b.line(38,81,36,52,"w4");b.line(39,80,37,53,"w3");b.vline(41,58,14,"w0");b.vline(44,62,16,"w1");b.vline(46,66,15,"w0");
    b.poly([[37,52],[22,38],[24,36],[39,48]],"w2");b.line(22,38,37,50,"w4");b.poly([[42,44],[58,33],[60,35],[45,47]],"w1");b.line(43,44,58,33,"w3");b.poly([[40,42],[41,26],[44,26],[44,42]],"w2");b.vline(41,27,14,"w3");
    [[21,34,13,9,"p2",.3],[35,25,15,10,"p2",1.4],[53,23,15,10,"p2",2.2],[66,33,12,8,"p1",.8],[46,35,13,8,"p2",1.9]].forEach(([x,y,rx,ry,c,p])=>b.cluster(x,y,rx,ry,c,p,.17));
    [[18,31,9,6,"p3",.5],[16,29,5,3.5,"p4",.9],[32,21,11,7,"p3",1.1],[29,18,6,4,"p4",1.5],[27,17,3,2,"p5",1.8],[49,19,10,6.5,"p3",2],[46,16,6,3.5,"p4",2.4],[44,15,3,2,"p5",2.7],[63,30,8,5.5,"p3",.4],[61,28,4.5,3,"p4",.8],[43,32,8,5,"p3",1.6]].forEach(([x,y,rx,ry,c,p])=>b.cluster(x,y,rx,ry,c,p,.18));
    b.rect(35,84,3,2,"m2");b.rect(47,84,3,2,"m1");b.px(26,86,"p3");b.px(27,86,"p4");b.px(54,86,"p3");b.px(61,86,"p4");
    if(frame===1){b.px(24,52,"p4");b.px(62,48,"p3");}else if(frame===2){b.px(22,60,"p4");b.px(64,56,"p3");}
    b.selOutline("ink","p1");b.hline(30,87,28,"ink");return b.toCanvas();
  }

  function bushSmall() {
    const b=new PB(36,24);
    b.rect(12,20,12,3,"w1");b.vline(15,18,4,"w2");b.vline(20,18,4,"w1");
    b.cluster(11,15,7,5.5,"m1",.3,.22);b.cluster(25,15,7,5.5,"m0",1.4,.22);b.cluster(18,12,9,6.5,"m1",2.1,.2);
    b.cluster(10,13,5.5,4,"m2",.8,.22);b.cluster(23,13,5.5,4,"m2",1.9,.22);b.cluster(17,10,7.5,5,"m3",.5,.2);
    b.cluster(14,8,4.5,3,"m4",1.1,.24);b.cluster(9,11,3,2,"m4",2.3,.25);
    b.px(16,4,"m4");b.px(11,6,"m3");b.px(22,6,"m3");b.px(5,12,"m3");b.px(30,13,"m2");b.px(12,10,"t3");b.px(19,9,"p4");b.px(24,12,"t3");
    b.selOutline("ink","m1");b.hline(9,23,18,"ink");return b.toCanvas();
  }

  function hokoraShrine() {
    const b=new PB(48,58);
    b.line(17,3,24,12,"w3");b.line(18,3,25,12,"w4");b.line(30,3,23,12,"w2");b.line(29,3,22,12,"w1");
    b.rect(12,24,24,24,"w2");b.rect(12,24,3,24,"w3");b.vline(12,24,24,"w4");b.rect(33,24,3,24,"w1");
    b.rect(17,28,14,18,"w0");b.rect(19,30,10,14,"r1");b.rect(22,33,4,4,"b2");b.rect(23,34,2,2,"b3");b.vline(20,29,16,"w3");b.vline(27,29,16,"w2");b.hline(17,45,14,"w3");
    b.hline(14,25,20,"t2");b.hline(16,26,16,"t3");b.rect(17,27,2,3,"c1");b.rect(29,27,2,3,"c1");
    b.poly([[23,8],[24,8],[44,22],[44,24],[3,24],[3,22]],"w1");
    b.poly([[23,8],[23,23],[4,23],[4,22]],"w3");
    for(let row=11;row<=21;row+=3){const span=Math.round(((row-8)/14)*19);b.hline(23-span,row,span,"w4");b.hline(24,row,span,"w0");}
    b.hline(17,9,14,"w4");b.rect(19,7,2,3,"b2");b.rect(23,7,2,3,"b3");b.rect(27,7,2,3,"b1");b.rect(31,16,4,2,"m2");b.rect(34,18,4,2,"m1");
    b.rect(9,48,30,4,"s2");b.hline(9,48,30,"s4");b.rect(33,49,6,3,"s1");b.rect(6,52,36,5,"s1");b.hline(6,52,36,"s4");b.vline(6,52,5,"s3");b.rect(35,53,7,4,"s0");b.rect(11,46,4,2,"s4");b.px(12,46,"c1");b.rect(7,54,4,2,"m2");b.rect(36,54,4,2,"m1");
    b.selOutline("ink","w1");b.hline(6,57,36,"ink");return b.toCanvas();
  }

  function woodenFence() {
    const b=new PB(64,36);
    b.line(11,26,51,12,"w1");b.line(11,27,51,13,"w0");
    b.rect(3,10,58,4,"w2");b.hline(3,10,58,"w4");b.hline(3,13,58,"w0");
    b.rect(3,26,58,4,"w2");b.hline(3,26,58,"w3");b.hline(3,29,58,"w0");
    [13,19,25,31,37,43,48].forEach((x,i)=>{const top=[7,8,7,9,7,8,7][i],h=33-top;b.rect(x,top,4,h,"w2");b.vline(x,top,h,"w4");b.vline(x+3,top,h,"w1");b.hline(x,top,4,"w5");b.px(x+1,11,"s1");b.px(x+1,27,"s1");b.vline(x+2,top+4,6,"w1");});
    b.rect(14,25,5,2,"m2");b.rect(36,25,6,2,"m1");b.px(38,24,"m3");
    [5,52].forEach(x=>{b.rect(x,4,7,31,"w2");b.vline(x,4,31,"w4");b.vline(x+1,4,31,"w3");b.vline(x+5,4,31,"w1");b.vline(x+6,4,31,"w0");b.hline(x+1,3,5,"w5");b.rect(x,7,7,2,"s1");b.hline(x,7,3,"s4");b.rect(x-1,32,9,3,"w1");b.rect(x,31,4,3,"m2");});
    b.selOutline("ink","w1");b.hline(4,35,9,"ink");b.hline(51,35,9,"ink");return b.toCanvas();
  }

  function woodCrate() {
    const b=new PB(32,30);
    b.rect(3,6,26,22,"w2");
    [6,12,18,23].forEach((y,i)=>{b.hline(6,y,20,"w4");b.hline(6,y+1,20,"w3");if(i>0)b.hline(6,y-1,20,"w0");b.hline(8+i*2,y+2,7,"w1");b.hline(14-i,y+3,5,"w1");});
    b.hline(3,6,26,"w0");b.hline(6,7,20,"w1");
    for(let i=0;i<=18;i++){const x=6+i,y=25-i;b.rect(x,y,2,2,"w3");b.px(x,y,"w4");b.px(x+1,y+2,"w0");}
    b.rect(8,8,3,3,"r2");b.px(9,9,"r3");b.rect(2,6,4,22,"w2");b.vline(2,6,22,"w4");b.vline(5,6,22,"w0");b.rect(26,6,4,22,"w1");b.vline(26,6,22,"w3");b.vline(29,6,22,"w0");
    b.rect(2,6,5,3,"s2");b.hline(2,6,5,"s4");b.px(4,7,"s5");b.rect(2,25,5,3,"s1");b.hline(2,25,5,"s3");b.px(4,26,"s4");
    b.rect(25,6,5,3,"s1");b.hline(25,6,4,"s3");b.px(27,7,"s4");b.rect(25,25,5,3,"s0");b.hline(25,25,4,"s2");b.px(27,26,"s3");
    b.rect(2,2,28,4,"w3");b.hline(2,2,28,"w5");b.hline(2,3,28,"w4");b.hline(2,5,28,"w1");
    b.selOutline("ink","w1");b.hline(2,29,28,"ink");return b.toCanvas();
  }

  function woodenPost() {
    const b=new PB(20,44);
    b.poly([[9,2],[10,2],[13,5],[6,5]],"w3");b.line(9,2,6,5,"w5");b.line(10,2,13,5,"w1");
    b.rect(6,5,8,37,"w2");b.vline(6,5,37,"w4");b.vline(7,5,37,"w3");b.vline(12,5,37,"w1");b.vline(13,5,37,"w0");
    b.rect(5,8,10,2,"s2");b.hline(5,8,10,"s4");b.hline(5,10,10,"w0");b.rect(5,11,2,3,"s3");b.px(6,12,"ink");
    b.rect(8,15,4,15,"w3");b.vline(8,15,15,"w1");b.hline(8,15,4,"w1");b.hline(9,18,2,"w0");b.vline(10,21,3,"w0");b.hline(9,26,2,"w0");
    b.vline(9,32,7,"w0");b.rect(4,40,12,3,"w1");b.rect(5,38,4,4,"m2");b.px(6,37,"m3");b.rect(11,39,4,3,"m1");
    b.selOutline("ink","w1");b.hline(4,43,12,"ink");return b.toCanvas();
  }

  function stonePlatform() {
    const b=new PB(64,24);
    b.poly([[4,14],[59,14],[52,20],[43,22],[20,22],[11,20]],"s1");
    b.poly([[6,14],[32,14],[28,21],[13,19]],"s2");b.rect(16,21,6,2,"s0");b.rect(28,21,8,2,"s1");b.rect(40,21,6,2,"s0");
    [[2,16,"s3"],[17,33,"s2"],[34,49,"s2"],[50,61,"s1"]].forEach(([x0,x1,c])=>{const w=x1-x0+1;b.rect(x0,6,w,8,c);b.hline(x0,6,w,"s4");b.vline(x0,6,8,"s4");b.vline(x1,6,8,"s0");b.hline(x0,14,w,"s0");});
    b.line(22,7,24,11,"s0");b.line(41,9,39,13,"s0");
    b.rect(1,1,62,5,"s3");b.hline(1,1,62,"s5");b.hline(1,2,62,"s4");b.hline(1,5,62,"s0");b.vline(19,1,4,"s1");b.vline(42,1,4,"s1");
    b.rect(7,1,9,3,"m2");b.hline(7,1,9,"m4");b.rect(9,4,4,3,"m1");b.px(10,7,"m2");b.rect(44,1,8,2,"m2");b.hline(44,1,7,"m3");b.rect(46,3,3,2,"m1");
    b.selOutline("ink","s1");b.hline(18,23,28,"ink");return b.toCanvas();
  }

  function woodPlatform() {
    const b=new PB(64,20);
    b.poly([[11,11],[16,11],[23,18],[18,18]],"w1");b.line(11,11,18,18,"w3");b.poly([[47,11],[52,11],[45,18],[40,18]],"w1");b.line(47,11,40,18,"w2");
    b.rect(17,16,30,3,"w1");b.hline(17,16,30,"w2");
    b.rect(3,6,58,6,"w2");b.hline(3,6,58,"w0");b.hline(3,7,58,"w3");b.hline(3,11,58,"w0");b.hline(10,9,18,"w1");b.hline(36,9,16,"w1");
    [13,48].forEach(x=>{b.rect(x,5,3,7,"t2");b.vline(x,5,7,"t3");b.px(x+1,7,"t0");b.px(x+1,10,"t0");});
    b.rect(1,1,62,5,"w3");b.hline(1,1,62,"w5");b.hline(1,2,62,"w4");b.hline(1,5,62,"w1");
    for(let x=8;x<60;x+=8){b.vline(x,1,4,"w1");b.px(x-2,3,"s1");b.px(x+2,3,"s1");}
    b.rect(4,7,3,2,"m2");b.rect(57,7,3,2,"m1");b.selOutline("ink","w1");b.hline(17,19,30,"ink");return b.toCanvas();
  }

  const definitions = [
    {id:"arch_torii_gate",category:"JAPANESE ARCHITECTURE",width:96,height:104,anchorX:48,groundAnchorY:104,topSurfaceY:null,frameRate:2,description:"Torii Myojin em laca desgastada, shimenawa com shide e bases de pedra.",build:()=>[torii(0),torii(1),torii(2)]},
    {id:"arch_toro_lantern",category:"JAPANESE ARCHITECTURE",width:32,height:56,anchorX:16,groundAnchorY:56,topSurfaceY:null,frameRate:4,description:"Lanterna Toro em granito, musgo e chama interna oscilante.",build:()=>[toroLantern(0),toroLantern(1),toroLantern(2)]},
    {id:"veg_bamboo_cluster",category:"VEGETATION",width:56,height:96,anchorX:28,groundAnchorY:96,topSurfaceY:null,frameRate:2,description:"Touceira de cinco colmos de bambu com nos marcados e folhas lanceoladas.",build:()=>[bambooCluster(0),bambooCluster(1)]},
    {id:"veg_sakura_tree_small",category:"VEGETATION",width:88,height:88,anchorX:44,groundAnchorY:88,topSurfaceY:null,frameRate:2,description:"Cerejeira retorcida com raizes expostas e copa em clusters de sakura.",build:()=>[sakuraTree(0),sakuraTree(1),sakuraTree(2)]},
    {id:"veg_bush_small",category:"VEGETATION",width:36,height:24,anchorX:18,groundAnchorY:24,topSurfaceY:null,frameRate:0,description:"Arbusto de sub-bosque com folhas recortadas e base lenhosa.",build:()=>[bushSmall()]},
    {id:"prop_hokora_shrine",category:"OBJECTS & PROPS",width:48,height:58,anchorX:24,groundAnchorY:58,topSurfaceY:null,frameRate:0,description:"Santuario Hokora de madeira sobre degraus de pedra com shimenawa.",build:()=>[hokoraShrine()]},
    {id:"arch_wooden_fence",category:"JAPANESE ARCHITECTURE",width:64,height:36,anchorX:32,groundAnchorY:36,topSurfaceY:null,frameRate:0,description:"Cerca modular de cedro com travessas, contraventamento e musgo.",build:()=>[woodenFence()]},
    {id:"prop_wood_crate",category:"OBJECTS & PROPS",width:32,height:30,anchorX:16,groundAnchorY:30,topSurfaceY:2,frameRate:0,description:"Caixa de cedro com travessa diagonal e cantoneiras de ferro.",build:()=>[woodCrate()]},
    {id:"arch_wooden_post",category:"JAPANESE ARCHITECTURE",width:20,height:44,anchorX:10,groundAnchorY:44,topSurfaceY:null,frameRate:0,description:"Poste de cedro com aro de ferro, entalhe e musgo na base.",build:()=>[woodenPost()]},
    {id:"terrain_platform_stone",category:"TERRAIN & TILES",width:64,height:24,anchorX:32,groundAnchorY:24,topSurfaceY:1,frameRate:0,description:"Plataforma de cantaria com laje superior, juntas e musgo.",build:()=>[stonePlatform()]},
    {id:"terrain_platform_wood",category:"TERRAIN & TILES",width:64,height:20,anchorX:32,groundAnchorY:20,topSurfaceY:1,frameRate:0,description:"Tabuleiro de cedro com pranchas, viga, cordas e maos-francesas.",build:()=>[woodPlatform()]}
  ];

  function opaqueBounds(frames,w,h) {
    let left=w,top=h,right=-1,bottom=-1;
    for(const canvas of frames){
      const data=canvas.getContext("2d",{willReadFrequently:true}).getImageData(0,0,w,h).data;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        if(data[(y*w+x)*4+3] <= 8)continue;
        if(x<left)left=x;if(y<top)top=y;if(x>right)right=x;if(y>bottom)bottom=y;
      }
    }
    if(right<left||bottom<top)return {left:0,top:0,right:w,bottom:h,width:w,height:h};
    return {left,top,right:right+1,bottom:bottom+1,width:right-left+1,height:bottom-top+1};
  }

  let replaced=0;
  for(const def of definitions){
    const current=internals.SPRITE_MAP.get(def.id);
    if(!current){console.warn("[RONIN Asset Pack V2] Missing asset id:",def.id);continue;}
    const frames=def.build();
    const colors=new Set();
    for(const canvas of frames){
      const data=canvas.getContext("2d",{willReadFrequently:true}).getImageData(0,0,def.width,def.height).data;
      for(let i=0;i<data.length;i+=4)if(data[i+3]>8)colors.add("#"+[data[i],data[i+1],data[i+2]].map(v=>v.toString(16).padStart(2,"0")).join(""));
    }
    Object.assign(current,{
      category:def.category,
      description:def.description,
      width:def.width,
      height:def.height,
      frameCount:frames.length,
      frameDurationMs:def.frameRate>0?Math.round(1000/def.frameRate):0,
      fps:def.frameRate||0,
      animated:frames.length>1,
      frames,
      palette:Array.from(colors),
      opaqueBounds:opaqueBounds(frames,def.width,def.height),
      anchorX:def.anchorX,
      groundAnchorY:def.groundAnchorY,
      topSurfaceY:def.topSurfaceY,
      artVersion:"2.0.0"
    });
    replaced++;
  }

  global.RoninAssetPack.artVersion = "2.0.0";
  global.RoninAssetPack.priorityOverrides = replaced;
  console.info("[RONIN Asset Pack V2] Replaced",replaced,"of",definitions.length,"priority sprites. Original API and remaining assets preserved.");
})(window);
