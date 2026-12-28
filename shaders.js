// Shared shader pieces. Custom materials write display colours directly.
export const COMMON = `
uniform float uTime, uExp; uniform sampler2D uBg; uniform mat3 uP2U; uniform vec3 uEye; uniform vec3 uTint;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float hash3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float win(vec3 d,vec3 l,vec2 s,float e){vec3 u=normalize(cross(l,vec3(.01,.02,1.))),v=cross(u,l);float k=dot(d,l);vec2 p=vec2(dot(d,u),dot(d,v))/max(k,.001);vec2 a=smoothstep(s+e,s-e,abs(p));return k>0.?a.x*a.y:0.;}
// a small warm bar: ceiling glow, two soft lamps and a string of bulbs
vec3 env(vec3 d){
  float h=d.z;vec3 c=mix(vec3(.16,.11,.13),vec3(.62,.50,.44),smoothstep(-.3,1.,h));
  c+=vec3(3.4,3.1,2.7)*win(d,normalize(vec3(-.55,.45,.78)),vec2(.34,.22),.05);
  c+=vec3(1.5,1.1,1.3)*win(d,normalize(vec3(.80,.05,.5)),vec2(.16,.42),.06);
  float a=atan(d.y,d.x)*14./6.28318;vec2 q=vec2(fract(a)-.5,(h-.36-.05*cos(fract(a)*6.283))*5.);float b=smoothstep(.16,.05,length(q));
  c+=b*2.6*(.5+.5*cos(vec3(0.,2.1,4.2)+floor(a)*2.4)+.35);
  return c;}
vec3 bgAt(vec3 p,vec3 d){float t=d.z<-.04?p.z/-d.z:30.;vec2 q=p.xy+d.xy*min(t,5.);vec3 h=uP2U*vec3(q,1.);return texture2D(uBg,clamp(h.xy/h.z,.002,.998)).rgb;}
vec3 tone(vec3 c){c*=uExp*uTint;return c/(1.+max(c-.75,0.)*.75);}
`;
export const LIQUID_V = `
attribute vec4 aX; varying vec3 vW,vN,vL; varying vec4 vX;
void main(){vX=aX;vL=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
// aX: x = 1 on the free surface, y = distance from the wall 0..1, z = height 0..1, w = agitation
export const LIQUID_F = COMMON + `
uniform vec3 uTop,uLow,uFoam;uniform float uAlpha;uniform vec4 uKind; /* opacity, foam, fizz, slush */ varying vec3 vW,vN,vL;varying vec4 vX;
void main(){
  vec3 V=normalize(uEye-vW),N=normalize(vN);if(!gl_FrontFacing&&vX.x<.5)N=-N;
  float s=vX.x;vec3 n=N;float t=uTime;
  float slush=uKind.w;
  if(s>.5){vec2 g=vec2(vn(vec3(vL.xz*9.,t*1.7))-.5,vn(vec3(vL.zx*9.+7.,t*1.6))-.5)*(.14+.9*vX.w)*(1.-.6*slush);n=normalize(N+vec3(g.x,g.y,0.)*.9);}
  if(slush>0.){vec3 q=vL*17.;float e=.35;n=normalize(n+slush*.75*vec3(vn(q+vec3(e,0,0))-vn(q-vec3(e,0,0)),vn(q+vec3(0,e,0))-vn(q-vec3(0,e,0)),vn(q+vec3(0,0,e))-vn(q-vec3(0,0,e))));}
  float nv=clamp(abs(dot(n,V)),0.,1.),F=.03+.97*pow(1.-nv,5.);
  vec3 base=mix(uLow,uTop,smoothstep(.05,.95,vX.z+.08*(vn(vec3(vL.xz*3.,vL.y*2.-t*.12))-.5)));
  vec3 L=normalize(vec3(-.50,-.10,.86));float df=clamp(dot(n,L)*.5+.5,0.,1.);
  float back=pow(clamp(dot(-V,normalize(L*vec3(1.,1.,-.35)+n*.35)),0.,1.),2.);
  vec3 lit=base*(.52+.62*df)+base*base*(.35+.9*back)*(1.-slush*.7);
  // the paper and table seen through the drink
  vec3 rd=refract(-V,n,.75);vec3 bg=bgAt(vW,normalize(rd+vec3(0,0,-.05)));
  float thick=mix(.70,1.,pow(nv,.6));float op=clamp(uKind.x*mix(.72,1.,thick),0.,1.);
  vec3 col=mix(bg*mix(vec3(1.),base*1.7,.85)+base*.18,lit,op);
  if(uKind.z>0.&&s<.5){vec2 q=vec2(atan(vL.z,vL.x)*6.,vL.y*11.-t*1.6);vec2 c=floor(q);q=fract(q)-.5;float r=hash(c),b=smoothstep(.16*r+.03,.0,length(q-vec2(r-.5,hash(c+3.)-.5)*.6))*step(.45,hash(c+9.));col+=b*uKind.z*.55*vec3(1.,.97,.9);}
  float foam=0.;
  if(s>.5){float ring=smoothstep(.16,.02,vX.y);float cell=vn(vec3(vL.xz*22.,t*.3))*.6+vn(vec3(vL.xz*46.,2.+t*.3))*.4;foam=clamp(uKind.y*(.55+.75*ring+cell*.5)-.35+vX.w*.55*cell,0.,1.);foam=max(foam,ring*.22);}
  else foam=smoothstep(.965,1.,vX.z)*uKind.y*.9;
  col=mix(col,uFoam*(.70+.42*df),foam*.92);
  vec3 R=reflect(-V,n);R.z=abs(R.z);F=min(F,.38);col=mix(col,clamp(env(R),col*.75,vec3(1.5)),F*(1.-.55*slush)*(1.-foam*.75));
  col+=pow(clamp(dot(R,L),0.,1.),240.)*3.*(1.-slush)*(1.-foam)+slush*pow(vn(vL*60.+floor(t*1.5)*.0),14.)*2.2*step(.5,nv);
  gl_FragColor=vec4(tone(col),mix(uAlpha,1.,max(foam,pow(1.-nv,3.))));}`;
export const GLASS_V = `varying vec3 vW,vN;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
export const GLASS_F = COMMON + `uniform vec3 uCol;varying vec3 vW,vN;
void main(){vec3 V=normalize(uEye-vW),N=normalize(vN);if(dot(N,V)<0.)N=-N;float nv=dot(N,V),F=.045+.955*pow(1.-nv,4.2);vec3 R=reflect(-V,N),c=env(R);
  float edge=pow(1.-nv,2.2);vec3 bg=bgAt(vW,normalize(-V-N*.55));
  vec3 col=c*F*1.15+pow(clamp(dot(R,normalize(vec3(-.50,-.10,.86))),0.,1.),160.)*2.4+bg*uCol*edge*.55+uCol*.025;
  gl_FragColor=vec4(tone(col),clamp(edge*.62+F*.45,0.,.9));}`;
export const DROP_V = `attribute vec3 iCol;varying vec3 vW,vN,vC;void main(){vC=iCol;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vW=w.xyz;mat3 m=mat3(instanceMatrix);vN=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));gl_Position=projectionMatrix*viewMatrix*w;}`;
export const DROP_F = COMMON + `varying vec3 vW,vN,vC;void main(){vec3 V=normalize(uEye-vW),N=normalize(vN);float nv=clamp(dot(N,V),0.,1.),F=.03+.97*pow(1.-nv,5.);vec3 bg=bgAt(vW,normalize(-V-N*.6));
  vec3 L=normalize(vec3(-.50,-.10,.86)),R=reflect(-V,N);vec3 c=mix(bg*mix(vec3(1.),vC*1.7,.8),vC*(.55+.6*clamp(dot(N,L)*.5+.5,0.,1.)),.72)+vC*vC*.5*pow(1.-abs(dot(N,L)),2.);
  R.z=abs(R.z);c=mix(c,max(env(R),c*.7),min(F,.55))+pow(clamp(dot(R,L),0.,1.),90.)*2.6;gl_FragColor=vec4(tone(c),1.);}`;
// a puddle: soft blobs that merge, lit as a glossy film and refracting the real paper beneath
export const PUDDLE_V = `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const PUDDLE_F = COMMON + `uniform vec3 uB[14];uniform vec3 uCol;uniform float uOpq;varying vec3 vW;
void main(){float f=0.;vec2 g=vec2(0.);vec2 p=vW.xy+.05*vec2(vn(vec3(vW.xy*3.5,1.))-.5,vn(vec3(vW.yx*3.5,5.))-.5);
  for(int i=0;i<14;i++){vec3 b=uB[i];if(b.z<=0.)continue;vec2 d=p-b.xy;float r2=b.z*b.z,q=max(0.,1.-dot(d,d)/(r2*2.6));f+=q*q*q;g+=-6.*q*q*d/(r2*2.6);}
  float T=.235;float a=smoothstep(T-.012,T+.03,f);if(a<.01)discard;
  float h=clamp((f-T)*2.2,0.,1.),dome=exp(-h*3.6);vec2 rip=vec2(vn(vec3(p*7.,uTime*1.3))-.5,vn(vec3(p*7.+9.,uTime*1.2))-.5)*.10;
  vec3 N=normalize(vec3(-g*dome*.85+rip,1.)),V=normalize(uEye-vW);float nv=clamp(dot(N,V),0.,1.),F=.03+.97*pow(1.-nv,5.);
  vec3 bg=bgAt(vec3(vW.xy,.10+.12*h),refract(-V,N,.75));float d=mix(.45,1.,h);
  vec3 L=normalize(vec3(-.50,-.10,.86)),R=reflect(-V,N);
  vec3 c=mix(bg*mix(vec3(1.),uCol*1.55,.92*d),uCol*(.62+.42*clamp(dot(N,L),0.,1.)),mix(.30,.86,uOpq)*mix(.75,1.,h));
  c+=bg*uCol*1.1*smoothstep(.55,0.,h)*clamp(dot(normalize(g+1e-4),L.xy),0.,1.)*.8;      // light focused at the far edge
  c*=1.-.42*smoothstep(.10,0.,h)*(.4+.6*clamp(dot(normalize(-g+1e-4),-L.xy)*.5+.5,0.,1.));
  c=mix(c,env(R),F*.9)+pow(clamp(dot(R,L),0.,1.),70.)*2.;gl_FragColor=vec4(tone(c),a*.97);}`;
export const GLITTER_V = `varying vec3 vW;varying vec2 vP;uniform vec2 uHalf;void main(){vP=position.xy*(uHalf+.35)*2.;vec4 w=modelMatrix*vec4(vP,0.,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const GLITTER_F = COMMON + `uniform vec2 uHalf;uniform vec4 uShape; /* kind 0 oval 1 panel 2 border, corner, density, flash */ uniform vec3 uA,uB2;uniform float uOn;varying vec3 vW;varying vec2 vP;
float star(vec2 p){float d=length(p);vec2 a=abs(p);return exp(-d*d*46.)*1.5+max(0.,1.-d*2.1)*(exp(-a.x*44.)*exp(-a.y*3.)+exp(-a.y*44.)*exp(-a.x*3.))*.9;}
float layer(vec2 p,float s,float sharp,float dens,vec3 H,float big){vec2 q=p/s,c=floor(q),f=fract(q)-.5;float r=hash(c),r2=hash(c+17.3),r3=hash(c+41.7);if(r>dens)return 0.;
  vec3 n=normalize(vec3((r2-.5)*1.1,(r3-.5)*1.1,1.));n=normalize(n+.30*vec3(sin(uTime*(.8+r2*1.7)+r3*40.),cos(uTime*(.7+r3*1.9)+r2*40.),0.));float g=pow(clamp(dot(n,H),0.,1.),sharp);
  vec2 o=f-(vec2(r2,r3)-.5)*.5;return g*(big>.5?star(o*1.05):smoothstep(.30,.10,length(o)*(.8+r)));}
void main(){vec2 p=vP;float r=uShape.y,d;if(uShape.x<.5)d=(length(p/uHalf)-1.)*min(uHalf.x,uHalf.y);else{vec2 q=abs(p)-uHalf+r;d=length(max(q,0.))+min(max(q.x,q.y),0.)-r;if(uShape.x>1.5)d=abs(d+.02)-.085;}
  float m=smoothstep(.10,-.10,d);if(m<.004||uOn<.004)discard;
  vec3 V=normalize(uEye-vW),L=normalize(vec3(-.50,-.10,.86)),H=normalize(V*.55+vec3(0.,0.,1.)*.8+L*.0);
  float w=dot(p,vec2(.82,.57));float sw=exp(-pow(fract((w-uTime*3.1)/11.)-.5,2.)*170.);
  float a=0.;if(uShape.x>1.5){float an=atan(p.y/uHalf.y,p.x/uHalf.x)/6.28318;float run=pow(fract(an*2.-uTime*.16),5.)+.12;a=layer(p,.085,60.,.9,H,0.)*run*1.6+layer(p+3.,.17,40.,.8,H,1.)*run*1.7+run*.20;}
  else a=layer(p,.075,46.,.8*uShape.z,H,0.)*.85+layer(p+5.1,.115,55.,.65*uShape.z,H,0.)+layer(p+2.7,.34,34.,.5*uShape.z,H,1.)*1.3+layer(p+9.7,.62,44.,.45*uShape.z,H,1.)*1.6+sw*.05;
  a*=1.9+sw*1.6+uShape.w*2.;a=min(a,1.5);vec3 c=mix(uA,uB2,hash(floor(p*9.)))*a;c=mix(c,vec3(a),clamp(a*.55-.15,0.,.8));gl_FragColor=vec4(c*m*uOn*(.55+.6*uExp),1.);}`;
// loose stars drifting up from the highlighted spots, moved entirely on the graphics chip
export const STAR_V = `attribute vec4 iPos,iSeed;attribute vec3 iCol;uniform float uTime,uAsp,uSize;uniform vec3 uEye;varying vec2 vQ;varying vec3 vC;varying float vA;
void main(){float t=fract(uTime*(.10+.12*iSeed.x)+iSeed.y);vec3 p=vec3(iPos.xy+.16*vec2(sin(t*9.+iSeed.z*40.),cos(t*8.+iSeed.w*40.))*(.3+t),.05+t*(1.0+1.1*iSeed.w));
  float tw=pow(.5+.5*sin(uTime*(3.+5.*iSeed.z)+iSeed.w*60.),3.);vA=smoothstep(0.,.12,t)*smoothstep(1.,.5,t)*(.15+tw)*iPos.w;vC=iCol;vQ=position.xy;
  vec4 c=projectionMatrix*viewMatrix*vec4(p,1.);float s=(.075+.12*iSeed.x)*(.6+.6*tw);c.xy+=position.xy*vec2(projectionMatrix[0][0],projectionMatrix[1][1])*s;gl_Position=c;}`;
export const STAR_F = `varying vec2 vQ;varying vec3 vC;varying float vA;void main(){vec2 a=abs(vQ);float d=length(vQ);float s=exp(-d*d*30.)*1.6+max(0.,1.-d)*(exp(-a.x*26.)*exp(-a.y*2.4)+exp(-a.y*26.)*exp(-a.x*2.4));gl_FragColor=vec4(mix(vC,vec3(1.),clamp(s*.7-.2,0.,1.))*s*vA,1.);}`;
export const FLAME_V = `uniform vec2 uSz;uniform vec3 uUp;uniform vec3 uEye;varying vec2 vQ;void main(){vec3 o=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;float k=length(modelMatrix[1].xyz);vec3 f=normalize(uEye-o),r=normalize(cross(uUp,f));vQ=position.xy;vec3 w=o+(r*position.x*uSz.x+uUp*(position.y+.5)*uSz.y)*k+f*.02;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
export const FLAME_F = `uniform float uTime,uSeed,uSmoke;varying vec2 vQ;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 p){return n(p)*.55+n(p*2.1+3.)*.28+n(p*4.3+7.)*.17;}
void main(){vec2 p=vec2(vQ.x*2.,vQ.y+.5);float t=uTime*(uSmoke>.5?.45:1.9)+uSeed*9.;
  if(uSmoke>.5){float a=fb(vec2(p.x*1.6,p.y*1.8-t))*fb(vec2(p.x*2.3+4.,p.y*1.1-t*.7))*2.3;a*=smoothstep(1.,.2,length(vec2(p.x,(p.y-.42)*1.7)));gl_FragColor=vec4(vec3(.86,.95,.92)*a*.55,a*.34);return;}
  float w=fb(vec2(p.x*2.2,p.y*2.6-t));p.x+=(w-.5)*.85*p.y;float bd=1.-abs(p.x)/(.62*pow(max(0.,1.-p.y),.62)*(.55+.9*sqrt(p.y+.03))+.001);float k=bd*.95+(w-.52)*1.5-p.y*.42;k*=smoothstep(0.,.07,p.y);
  vec3 c=vec3(1.,.28,.04)*smoothstep(.02,.30,k)+vec3(.9,.55,.08)*smoothstep(.25,.6,k)+vec3(.5,.55,.35)*smoothstep(.6,1.,k);c+=vec3(.05,.12,.5)*smoothstep(.16,0.,p.y)*smoothstep(0.,.3,bd);gl_FragColor=vec4(c*1.15,smoothstep(.02,.5,k)*.55);}`;
export const RING_F = COMMON + `varying vec3 vW;varying vec2 vP;uniform float uOn;void main(){float r=length(vP),a=atan(vP.y,vP.x);float b=smoothstep(.78,.80,r)*smoothstep(1.,.98,r);float g=.45+.55*vn(vec3(r*60.,1.,2.));g*=1.-.85*smoothstep(.014,.004,abs(r-.90));
  vec2 q=vec2(a*22.-uTime*1.4,r*26.);vec2 ci=floor(q);q=fract(q)-.5;float n=smoothstep(.42,.0,length(q))*pow(hash(ci),5.)*(.4+.6*sin(uTime*4.+hash(ci+3.)*40.));vec3 c=mix(vec3(1.,.72,.35),vec3(1.,.45,.72),smoothstep(.72,1.,r))*g+n*2.2;gl_FragColor=vec4(tone(c)*b*uOn*.8,b*.70*uOn);}`;
export const RING_V = `varying vec3 vW;varying vec2 vP;void main(){vP=position.xy;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const POOL_F = COMMON + `varying vec3 vW;varying vec2 vP;uniform float uOn;uniform vec4 uHit;void main(){float r=length(vP);float edge=1.+.035*sin(atan(vP.y,vP.x)*5.+uTime*.6)-.05;float a=smoothstep(edge,edge-.05,r)*uOn;if(a<.01)discard;
  vec2 g=vec2(0.);for(int i=0;i<4;i++){float f=float(i);vec2 d=vec2(cos(f*1.7+.4),sin(f*1.7+.4));g+=d*cos(dot(vP,d)*(7.+f*3.)+uTime*(1.8+f*.5))*.05;}
  vec2 q=vP-uHit.xy;float l=length(q)+1e-3,age=uTime-uHit.z;g+=q/l*sin(l*24.-age*11.)*exp(-age*1.5)*exp(-pow(l-age*.55,2.)*9.)*.55*uHit.w;
  vec3 N=normalize(vec3(-g,1.)),V=normalize(uEye-vW);float F=.03+.97*pow(1.-clamp(dot(N,V),0.,1.),5.);vec3 bg=bgAt(vec3(vW.xy,.35),refract(-V,N,.75));
  float ca=pow(vn(vec3(vP*5.+g*3.,uTime*.5)),3.)*1.2;vec3 col=mix(bg*vec3(.35,.85,1.05),vec3(.02,.42,.58),.55)+vec3(.35,.7,.7)*ca*.5;col=mix(col,vec3(.85,.97,.97),smoothstep(.10,.0,edge-r)*.55);
  vec3 L=normalize(vec3(-.50,-.10,.86)),R=reflect(-V,N);col=mix(col,env(R),F)+pow(clamp(dot(R,L),0.,1.),120.)*2.;gl_FragColor=vec4(tone(col),a*.95);}`;
export const BUBBLE_V = `attribute vec4 iSeed;uniform float uTime,uOn;uniform vec3 uC;uniform vec2 uHalf;varying vec3 vW,vN;varying float vA;void main(){float t=fract(uTime*(.09+.10*iSeed.x)+iSeed.y);float s=(.035+.10*iSeed.z*iSeed.z)*smoothstep(0.,.12,t)*uOn;
  vec3 o=uC+vec3((iSeed.w-.5)*2.*uHalf.x+.12*sin(uTime*2.+iSeed.y*50.),(fract(iSeed.x*7.3)-.5)*2.*uHalf.y+.1*cos(uTime*1.7+iSeed.z*50.),.04+t*2.4);vA=smoothstep(1.,.93,t);s*=1.+smoothstep(.95,1.,t)*.5;vN=normal;vW=o+position*s;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;
export const BUBBLE_F = COMMON + `varying vec3 vW,vN;varying float vA;void main(){vec3 V=normalize(uEye-vW),N=normalize(vN);float nv=clamp(dot(N,V),0.,1.),F=.05+.95*pow(1.-nv,3.);vec3 R=reflect(-V,N);vec3 film=.55+.45*cos(6.283*(vec3(0.,.33,.67)+nv*1.7+vW.z*.4));vec3 c=env(R)*F*.9*mix(vec3(1.),film,.6)+film*F*.35+pow(clamp(dot(R,normalize(vec3(-.50,-.10,.86))),0.,1.),80.)*2.;gl_FragColor=vec4(tone(c)*vA,(F*.35+.03)*vA);}`;

export const ICE_F = COMMON + `uniform vec3 uCol;varying vec3 vW,vN;void main(){vec3 V=normalize(uEye-vW),N=normalize(vN);if(dot(N,V)<0.)N=-N;N=normalize(N+.16*vec3(vn(vW*9.)-.5,vn(vW*9.+4.)-.5,vn(vW*9.+8.)-.5));float nv=clamp(dot(N,V),0.,1.),F=.05+.95*pow(1.-nv,4.);vec3 L=normalize(vec3(-.50,-.10,.86)),R=reflect(-V,N);
  float cloud=smoothstep(.45,.85,vn(vW*6.+2.));vec3 c=uCol*(.50+.45*clamp(dot(N,L)*.5+.5,0.,1.))+cloud*.16+env(refract(-V,N,.76))*.20;c=mix(c,vec3(.95,.98,1.),pow(1.-nv,2.)*.45);c=mix(c,env(R),F*.8)+pow(clamp(dot(R,L),0.,1.),60.)*1.8;gl_FragColor=vec4(tone(c),1.);}`;
