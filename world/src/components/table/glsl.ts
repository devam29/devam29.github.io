// Step 25: shader code of the hologram table (runs on the graphics chip). World units: the square is 128 wide, the round table shows a radius of 60.
export const HALF = 64;
export const RADIUS = 60;

const COMMON = `uniform sampler2D HT;uniform float base,unit,rise,time;
vec2 mapOf(vec2 p){return (p+64.)/128.*(640./641.)+.5/641.;}
float build(float r){r/=60.;return smoothstep(r*.55,r*.55+.45,rise);}
`;
const NOISE = `float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
`;

// HT: height in metres, slope to the east, slope to the south, water
export const LAND_V = `${COMMON}varying vec2 P;void main(){vec3 p=position;float h=texture2D(HT,mapOf(p.xz)).r;p.y=(h-base)*unit*build(length(p.xz));P=p.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`;
export const LAND_F = `${COMMON}${NOISE}uniform sampler2D ID,ED,AV,PH;uniform vec4 mode,box,ripple;uniform float relief,stepM,snowM,pick,show,speed,cellM;varying vec2 P;
float line(float v,float w){float f=fwidth(v);return 1.-smoothstep(w,w+1.,abs(fract(v-.5)-.5)/max(f,1e-5));}
void main(){float r=length(P);if(r>60.)discard;vec2 u=mapOf(P);vec4 t=texture2D(HT,u);vec3 n=normalize(vec3(-t.g*1.3,1.,-t.b*1.3));float sl=degrees(atan(length(t.gb)));
 float l=max(dot(n,normalize(vec3(-.62,.5,-.45))),0.),rim=1.-n.y,hi=clamp((t.r-base)/relief,0.,1.),lake=smoothstep(.45,.6,t.a);
 float c1=line(t.r/stepM,.35)*(1.-lake),c5=line(t.r/stepM/5.,.9)*(1.-lake);
 // light: contour lines
 vec3 A=mix(vec3(.004,.030,.058),vec3(.020,.115,.180),l*.9+hi*.25)+vec3(.02,.12,.19)*rim*.7;A+=vec3(.07,.42,.62)*c1*(.26+.35*hi)+vec3(.20,.85,1.15)*c5*(.40+.3*hi)+vec3(.5,.85,1.)*pow(hi,3.5)*l*.55;
 // slope: the colours of the Swiss slope map (30, 35, 40, 45 degrees)
 vec3 q=vec3(.012,.050,.080)*(1.+l*2.);q=mix(q,vec3(1.,.78,.10),smoothstep(29.5,30.5,sl));q=mix(q,vec3(1.,.36,.02),smoothstep(34.5,35.5,sl));q=mix(q,vec3(.85,.05,.05),smoothstep(39.5,40.5,sl));q=mix(q,vec3(.42,.07,.42),smoothstep(44.5,45.5,sl));
 vec3 B=mix(q,q*(.28+l*.85),step(30.,sl))+vec3(.1,.4,.55)*c5*.35;
 // snow: white where it can lie, rock where it is too steep, forest below
 float gr=(vn(P*1.4)-.5)*.10+(vn(P*5.)-.5)*.10,ls=pow(clamp(l*1.12+gr,0.,1.),1.7),rock=smoothstep(38.,46.,sl+(vn(P*2.3)-.5)*13.);
 vec3 C=mix(vec3(.62,.74,.90)*ls*1.35+vec3(.018,.050,.105)*(1.-ls*.6),vec3(.085,.08,.085)*(.25+l*1.5),rock);
 float wood=smoothstep(.42,.55,vn(P*.32)*.7+vn(P*1.1)*.3)*smoothstep(snowM+560.,snowM+380.,t.r)*smoothstep(8.,14.,sl);C=mix(C,vec3(.012,.036,.032)*(.6+l*1.4)*(.6+.8*vn(P*9.)),wood*.92);C+=vec3(.1,.4,.55)*c5*.05;
 // photo: the satellite picture, lit a little by the hologram
 vec3 F=pow(texture2D(PH,u).rgb,vec3(2.2))*(.55+.95*l)*1.25+vec3(.1,.4,.55)*c5*.05;
 vec3 c=A*mode.x+B*mode.y+C*mode.z+F*mode.w;c=mix(c,vec3(.015,.16,.30)+vec3(.05,.2,.3)*vn(P*1.7+time*.25)*.6,lake*(1.-mode.w));
 // release areas
 float id=floor(texture2D(ID,u).r*255.+.5),ed=texture2D(ED,u).r;
 if(id>.5&&show>0.){float in_=smoothstep(.46,.54,ed),ew=max(fwidth(ed)*1.6,.05),edge=1.-smoothstep(ew*.6,ew*1.5,abs(ed-.5)),on=step(abs(id-pick),.4),wave=.75+.25*sin(time*2.4+id),dash=line((P.x+P.y)*1.1,1.2);
  float sh=pick>0.?mix(show*.3,show,on):show;c=mix(c,c*.55,in_*sh*.6);c+=sh*(vec3(1.,.33,.04)*(.17+.13*dash)*wave*in_+vec3(1.,.42,.06)*edge)*(1.+on*1.3);}
 // the avalanche: depth of the snow, and the fastest speed at each spot
 vec2 a=(P-box.xy)/box.z;if(box.w>.5&&a.x>0.&&a.y>0.&&a.x<1.&&a.y<1.){vec4 f=texture2D(AV,a);float m=smoothstep(.02,.5,f.r);vec3 s=mix(vec3(.10,.55,1.),mix(vec3(1.,.85,.1),vec3(1.,.10,.04),smoothstep(22.,46.,f.g)),smoothstep(5.,22.,f.g));
  c=mix(c,s*(.45+l*.8)*1.25,smoothstep(1.,3.,f.g)*speed*.86);c=mix(c,vec3(.80,.93,1.05)*(.45+l*.75),m*(1.-speed*.35));}
 float sw=abs(r-mod(time*9.,150.));c+=vec3(.12,.5,.7)*exp(-sw*sw*.9)*.22*mode.x;
 float w=distance(P,ripple.xy)-ripple.w;c+=vec3(1.,.45,.08)*exp(-w*w*2.2)*exp(-ripple.w*.16)*step(.5,ripple.z);
 c+=vec3(.2,.8,1.)*smoothstep(59.3,60.,r)*.8;float b=build(r);c*=b;c+=vec3(.3,.9,1.2)*b*(1.-b)*2.;gl_FragColor=vec4(c,1.);}`;

// The cut edge: a curtain of light from the land down to the table. uv.y = 1 at the top
export const EDGE_V = `${COMMON}varying vec2 V;varying float y;void main(){V=uv;vec3 p=position;float h=(texture2D(HT,mapOf(p.xz)).r-base)*unit;p.y=mix(-5.,mix(-5.,h,smoothstep(.55,1.,rise)),uv.y);y=p.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`;
export const EDGE_F = `uniform float time,rise;varying vec2 V;varying float y;void main(){float s=.5+.5*sin(y*9.-time*2.),v=.6+.4*sin(V.x*2262.);gl_FragColor=vec4(vec3(.06,.36,.55)*(.10+pow(V.y,3.)*.75+s*.05)*v*rise,1.);}`;

export const DISC_V = `varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const DISC_F = `uniform float time,rise,busy;varying vec2 q;float ring(float r,float a,float w){return exp(-pow((r-a)/w,2.));}
void main(){float r=length(q),a=atan(q.y,q.x);vec3 c=vec3(.006,.012,.020)*(1.2-r/96.);float on=max(rise,busy*.55);c+=vec3(.05,.34,.52)*exp(-pow(r/54.,4.))*.35*on;c+=vec3(.10,.60,.90)*(ring(r,63.,.35)+ring(r,71.,.14)*.6)*on;
 float t=abs(fract(a*57.29578/2.-.5)-.5)*2.*r*.0349/2.,big=step(abs(fract(a*57.29578/30.-.5)-.5),.012);c+=vec3(.10,.55,.8)*smoothstep(.14,.05,t)*(step(66.,r)*step(r,68.+big*2.5))*on;
 float turn=mix(.02,.55,busy);c+=vec3(.9,.38,.06)*ring(r,76.,.5)*.5*step(.75,fract(a/6.28319+time*turn))*on;c+=vec3(.02,.06,.09)*ring(r,92.,1.2);
 // while a place is loading: rings run to the middle, where the land will rise
 c+=vec3(.08,.5,.75)*exp(-pow(fract(r/20.+time*.7)*3.-1.5,2.)*5.)*busy*(1.-rise)*step(r,60.)*(.25+.75*r/60.);
 c*=smoothstep(96.,90.,r)*.9+.1;gl_FragColor=vec4(c,1.);}`;

export const DUST_V = `uniform float time,rise;varying float f;void main(){vec3 p=position;p.y=mod(p.y+time*.7,44.)-5.;f=smoothstep(39.,10.,p.y)*(.35+.65*rise);vec4 v=modelViewMatrix*vec4(p,1.);gl_PointSize=260./-v.z;gl_Position=projectionMatrix*v;}`;
export const DUST_F = `varying float f;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(.2,.7,1.)*smoothstep(.5,0.,d)*f*.5,1.);}`;

// The place itself: a thin pillar of light
export const PILLAR_V = `varying float k;void main(){k=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const PILLAR_F = `uniform float rise;varying float k;void main(){gl_FragColor=vec4(vec3(1.,.5,.12)*pow(max(1.-k,0.),1.6)*.75*smoothstep(.85,1.,rise),1.);}`;

// The beam under an object: soft at the edge, with slow rings running up
export const BEAM_V = `varying float k;varying vec3 n,v;void main(){k=uv.y;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`;
export const BEAM_F = `uniform float time;varying float k;varying vec3 n,v;void main(){float f=abs(dot(normalize(n),v)),r=exp(-pow(fract(k*2.-time*.18)*5.-2.5,2.)*3.);gl_FragColor=vec4(vec3(.05,.36,.60)*pow(max(1.-k,0.),1.7)*(.10+r*.16)*f,1.);}`;

// Snow in the air: dat.x = speed (0 to 1), dat.y = luck
export const SNOW_V = `uniform float px;attribute vec2 dat;varying vec2 q;void main(){q=dat;vec4 v=modelViewMatrix*vec4(position,1.);gl_PointSize=px*(140.+dat.x*330.)*(.6+.8*dat.y)/-v.z;gl_Position=projectionMatrix*v;}`;
export const SNOW_F = `varying vec2 q;void main(){float d=length(gl_PointCoord-.5),a=smoothstep(.5,.05,d)*(.16+.30*q.x);gl_FragColor=vec4(mix(vec3(.45,.75,1.),vec3(1.05,1.08,1.12),q.x)*(1.-.35*gl_PointCoord.y),a);}`;

// The last steps: what glows spreads a little, then film colours
export const PICTURE_V = `varying vec2 V;void main(){V=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export const BRIGHT_F = `uniform sampler2D A;varying vec2 V;void main(){gl_FragColor=vec4(max(texture2D(A,V).rgb-.42,0.),1.);}`;
export const BLUR_F = `uniform sampler2D A;uniform vec2 d;varying vec2 V;void main(){vec3 c=vec3(0.);float w=0.;for(int i=-7;i<8;i++){float g=exp(-float(i*i)*.045);c+=texture2D(A,V+d*float(i)).rgb*g;w+=g;}gl_FragColor=vec4(c/w,1.);}`;
export const FINAL_F = `uniform sampler2D A,B;uniform float time;varying vec2 V;void main(){vec3 c=texture2D(A,V).rgb+texture2D(B,V).rgb*.62;c=c*(1.+.10*c)/(1.+c*.42);c=pow(max(c-.0025,0.),vec3(1./2.1));vec2 q=V-.5;c*=1.-dot(q,q)*.5;c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23))+time)*43758.5)-.5)*.012;gl_FragColor=vec4(c,1.);}`;
