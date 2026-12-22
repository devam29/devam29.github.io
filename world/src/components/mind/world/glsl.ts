// Step 24: the shader code of the MIND world (it runs on the graphics chip, once per pixel). 1 unit = 40 m.

/** Sun, sky and haze: every surface uses the same light. */
export const LIGHT = `precision highp sampler3D;uniform vec3 sun,eye;uniform float time,clip;uniform sampler2D NT,NM,BK;
const vec3 SUNC=vec3(3.5,2.74,1.98),SKYC=vec3(.30,.46,.78);
vec3 sky(vec3 d){float h=max(d.y,0.),s=max(dot(d,sun),0.);vec3 c=mix(vec3(.50,.63,.80),vec3(.075,.20,.50),pow(h,.45));
 c=mix(c,vec3(1.,.74,.50),exp(-h*6.5)*(.22+.6*pow(s,3.)));c+=vec3(1.,.70,.40)*(pow(s,7.)*.16+pow(s,80.)*.5);return c;}
vec3 air(vec3 c,vec3 p){vec3 v=p-eye;float L=length(v);vec3 d=v/L;float a=max(p.y,0.),b=max(eye.y,0.),k=.05,m=abs(a-b)<.5?exp(-k*a):(exp(-k*min(a,b))-exp(-k*max(a,b)))/(k*abs(a-b));
 float f=1.-exp(-L*(.0044+.0000065*L)*m);float s=max(dot(d,sun),0.);return mix(c,mix(vec3(.40,.54,.76),vec3(1.05,.78,.54),pow(s,3.)*.7+.08)*.82,f);}
vec2 uvw(vec2 p){return (p-vec2(-210.,-190.)+.125)/vec2(420.25,300.25);}
float shade(vec2 p){float c=texture2D(NT,p*.0045+time*.0011).r;return mix(.42,1.,1.-smoothstep(.56,.72,c));}
`;
/** What the ground looks like: meadow, forest floor, rock in layers, snow where it can lie, a sandy shore. */
export const GROUND = `
vec3 ground(vec3 p,vec3 N0,float cv,float wood,vec3 bk,out vec3 n){
 float far=length(p-eye),near=1.-smoothstep(16.,95.,far),mid=1.-smoothstep(60.,190.,far);
 vec4 a=texture2D(NT,p.xz*.0131),b=texture2D(NT,p.xz*.057+.3),c=texture2D(NT,p.xz*.23),e=texture2D(NT,p.xz*1.1);
 vec2 side=vec2(p.x*.8+p.z*.6,p.y);if(abs(N0.x)>abs(N0.z))side.x=p.z*.8-p.x*.6;
 vec4 r1=texture2D(NT,side*vec2(.05,.085)),r2=texture2D(NT,side*vec2(.21,.34)),r3=texture2D(NT,side*vec2(.9,1.3));
 float st=1.-N0.y,y=p.y,big=a.r-.5,med=b.r-.5;
 float rk=smoothstep(.235,.36,st+med*.16+(c.r-.5)*.10*mid-cv*.05+smoothstep(15.,28.,y)*.05);
 vec3 mead=mix(vec3(.050,.072,.020),vec3(.135,.118,.042),clamp(b.r*.9+(y-4.)*.045+big*.6,0.,1.));mead*=.72+.56*mix(.5,c.r,mid);mead=mix(mead,mead*(.6+.8*e.r),near);
 vec3 floorc=mix(vec3(.018,.030,.014),vec3(.034,.044,.018),c.r);mead=mix(mead,floorc,wood*.85);
 mead=mix(mead,vec3(.17,.155,.13)*(.6+.8*c.r),smoothstep(9.,15.,y+big*8.)*.75);
 float band=texture2D(NT,vec2(p.x*.006+p.z*.004,y*.11+r1.r*.35)).g;
 vec3 rock=mix(vec3(.080,.084,.094),vec3(.238,.234,.232),r1.r*.45+band*.5);vec4 r4=texture2D(NT,side*vec2(2.7,3.1));rock*=.50+.66*r2.g+.40*mix(.5,r3.g,near);rock*=1.-near*.55*smoothstep(.40,.18,r3.g)-near*.3*(r4.r-.5);rock=mix(rock,vec3(.185,.135,.095),smoothstep(.55,.8,b.g)*.35);
 vec3 col=mix(mead,rock,rk);
 float wet=smoothstep(.62,.9,bk.b)*(1.-rk);col=mix(col,vec3(.14,.14,.135),wet*.55);
 float line=13.2+big*9.+med*4.-(1.-bk.r)*2.6-cv*3.;
 float hold=1.-smoothstep(.30,.47,st+(r2.r-.5)*.20+(r1.g-.5)*.14-cv*.10-smoothstep(20.,34.,y)*.07);
 float sn=smoothstep(-1.4,1.8,y-line+(c.r-.5)*4.*mid)*hold;sn=max(sn,smoothstep(-5.,-1.,y-line)*hold*smoothstep(.56,.68,b.r+cv*.3)*.8);
 col=mix(col,vec3(.80,.855,.93)*(.93+.1*b.r),sn);
 col=mix(col,vec3(.19,.165,.12)*(.7+.6*c.r),1.-smoothstep(.10,.42,y));
 vec2 d=(c.ba-.5)*.5*mid*mix(.55,.22,sn)+(e.ba-.5)*.65*near*mix(.6,.25,sn)+(b.ba-.5)*.25;
 vec3 q=vec3(d.x,0.,d.y);vec2 rd=(r2.ba-.5)*1.5*mid+(r3.ba-.5)*1.5*near+(r4.ba-.5)*.7*near+(r1.ba-.5)*.7;
 vec3 tx=normalize(vec3(.8,0.,.6)),up=vec3(0.,1.,0.);q=mix(q,tx*rd.x+up*rd.y,rk*(1.-sn));n=normalize(N0+q);
 float sh=bk.r*shade(p.xz);float nl=max(dot(n,sun),0.);nl=mix(nl,nl*.8+.2*smoothstep(-.3,.6,dot(n,sun)),sn);
 vec3 amb=SKYC*(.35+.65*n.y)*bk.g*1.02+vec3(.16,.12,.08)*(1.-n.y*.6)*bk.g;
 vec3 o=col*(SUNC*nl*sh+amb);
 float g=pow(max(dot(reflect(normalize(p-eye),n),sun),0.),22.);o+=SUNC*g*sh*mix(.012,.055,sn);
 o+=SUNC*sn*near*step(.985,texture2D(NT,p.xz*3.7).r*texture2D(NT,p.zx*2.9).g*2.1)*sh*.6;return o;}`;

// One pair per material: _V moves the corners, _F colours the pixels (LIGHT, and for land GROUND, are put in front of _F).
export const TILE_V = `precision highp sampler2D;uniform sampler2D HT;varying vec3 P;void main(){vec2 c=modelMatrix[3].xz+position.xz;float h=texelFetch(HT,ivec2(c+.5),0).r;P=vec3(c.x*0.25-210.,h,c.y*0.25-190.);vec3 q=P;q.y+=position.y*1.2;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`;
export const TILE_F = `varying vec3 P;void main(){if(P.y<clip)discard;vec2 u=uvw(P.xz);vec4 t=texture2D(NM,u);vec3 bk=texture2D(BK,u).rgb,n;vec2 q=t.rg*2.-1.;vec3 N=normalize(vec3(q.x,sqrt(max(.02,1.-dot(q,q))),q.y));vec3 c=ground(P,N,(t.b-.5)*1.8,t.a,bk,n);gl_FragColor=vec4(air(c,P),1.);}`;
export const FAR_V = `varying vec3 P,M;void main(){P=(modelMatrix*vec4(position,1.)).xyz;M=normal;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`;
export const FAR_F = `varying vec3 P,M;void main(){vec3 n;vec2 w=(texture2D(NT,P.xz*.012).ba-.5)*1.6+(texture2D(NT,P.xz*.05).ba-.5);vec3 N=normalize(normalize(M)+vec3(w.x,0.,w.y));vec3 c=ground(P,N,0.,smoothstep(.45,.6,texture2D(NT,P.xz*.0061).r)*smoothstep(13.,8.,P.y),vec3(1.,.85,0.),n);gl_FragColor=vec4(air(c,P),1.);}`;
export const SKY_V = `varying vec3 D;void main(){D=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`;
export const SKY_F = `varying vec3 D;void main(){vec3 d=normalize(D),c=sky(d);if(d.y>0.){vec2 q=d.xz/(d.y+.12);float a=texture2D(NT,q*vec2(.05,.11)+time*.0006).r,b=texture2D(NT,q*vec2(.21,.5)+a*.2).r;float k=smoothstep(.52,.95,a*.75+b*.38)*smoothstep(.02,.22,d.y)*.7;c=mix(c,vec3(1.05,.93,.84)+vec3(.8,.5,.3)*pow(max(dot(d,sun),0.),6.),k);}float s=dot(d,sun);c+=vec3(16.,11.,6.5)*smoothstep(.99945,.9998,s);gl_FragColor=vec4(c,1.);}`;
export const TREE_V = `attribute vec4 pos;attribute vec2 kind;varying vec2 V;varying vec3 P,M;varying float K;void main(){float c=cos(kind.x),s=sin(kind.x);vec3 q=position;q.xz=mat2(c,-s,s,c)*q.xz;M=normalize(vec3(q.x*3.2,.42,q.z*3.2));P=pos.xyz+q*pos.w;K=kind.y;V=vec2((uv.x+step(.5,kind.y))*.5,uv.y);gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`;
export const TREE_F = `uniform sampler2D TT;varying vec2 V;varying vec3 P,M;varying float K;void main(){vec4 t=texture2D(TT,V);float L=length(P-eye);if(t.a<mix(.5,.22,smoothstep(20.,120.,L))||P.y<clip)discard;vec3 bk=texture2D(BK,uvw(P.xz)).rgb;vec3 c=t.rgb*t.rgb*(.75+.5*fract(K*7.3));float h=1.-V.y,sh=bk.r*shade(P.xz);float l=max(dot(normalize(M),sun),0.)*.85+.15;c*=SUNC*l*sh*(.45+.7*h)*1.25+SKYC*(.35+.65*h)*bk.g;c+=t.rgb*t.rgb*SUNC*pow(max(dot(normalize(P-eye),sun),0.),4.)*.5*sh;gl_FragColor=vec4(air(c,P),1.);}`;
export const SOLID_V = `attribute vec3 color;varying vec3 P,M,C;void main(){vec4 w=vec4(position,1.);
#ifdef USE_INSTANCING
w=instanceMatrix*w;M=mat3(instanceMatrix)*normal;
#else
M=normal;
#endif
w=modelMatrix*w;M=normalize(mat3(modelMatrix)*M);P=w.xyz;C=color;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const SOLID_F = `varying vec3 P,M,C;void main(){if(P.y<clip)discard;vec3 bk=texture2D(BK,uvw(P.xz)).rgb,n=normalize(M);if(!gl_FrontFacing)n=-n;vec3 c=C.r<0.?vec3(1.3,.78,.30):C*(SUNC*max(dot(n,sun),0.)*bk.r+SKYC*(.5+.5*n.y)*bk.g+.03);gl_FragColor=vec4(air(c,P),1.);}`;
export const LAKE_V = `uniform mat4 MM;varying vec3 P;varying vec4 Q;void main(){vec4 w=modelMatrix*vec4(position,1.);P=w.xyz;Q=MM*w;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const LAKE_F = `uniform sampler2D MR;uniform float on;varying vec3 P;varying vec4 Q;void main(){float L=length(P-eye);vec2 w=(texture2D(NT,P.xz*.09+time*.004).ba+texture2D(NT,P.zx*.21-time*.007).ba-1.)*.11/(1.+L*.012);vec3 n=normalize(vec3(w.x,1.,w.y)),v=normalize(P-eye),r=reflect(v,n);r.y=abs(r.y);float f=.03+.97*pow(1.-max(dot(-v,n),0.),5.);vec3 R=sky(r);if(on>.5)R=texture2D(MR,clamp(Q.xy/Q.w+w*.35,.002,.998)).rgb;
   float d=texture2D(BK,uvw(P.xz)).g;vec3 deep=vec3(.010,.052,.062)+vec3(.02,.06,.05)*(1.-d);float sh=texture2D(BK,uvw(P.xz)).r;vec3 c=mix(deep*(.6+sh),R,f)+SUNC*pow(max(dot(r,sun),0.),420.)*5.*sh;gl_FragColor=vec4(air(c,P),1.);}`;
/** Covers the whole picture (clouds, and the last step) */
export const PICTURE_V = `varying vec2 V;void main(){V=uv;gl_Position=vec4(position.xy,0.,1.);}`;
/** A ray walks through up to six clouds and collects light. */
export const CLOUD_F = `uniform sampler2D DP;uniform sampler3D NC;uniform mat4 iv;uniform vec4 cc[6];uniform vec3 cr[6];uniform float steps;varying vec2 V;
  float den(vec3 p,vec3 e){float r=dot(e,e);if(r>1.)return 0.;vec3 w=vec3(time*.012,0.,time*.004);float a=texture(NC,p*.021+w).r,b=texture(NC,p*.075+w*2.).r,c=texture(NC,p*.24+w*3.).r;float s=a*.62+b*.30+c*.13;return clamp((s-.36-.42*r-.12*max(-e.y,0.))*3.4,0.,1.);}
  float den2(vec3 p,vec3 e){float r=dot(e,e);if(r>1.)return 0.;vec3 w=vec3(time*.012,0.,time*.004);return clamp((texture(NC,p*.021+w).r*.62+texture(NC,p*.075+w*2.).r*.30+.05-.36-.42*r-.12*max(-e.y,0.))*3.4,0.,1.);}
  void main(){float z=texture2D(DP,V).r;vec4 q=iv*vec4(V*2.-1.,z*2.-1.,1.);vec3 E=q.xyz/q.w,d=normalize(E-eye);float L=z>.99999?1e4:length(E-eye);
   vec4 o=vec4(0.,0.,0.,1.);float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
   for(int k=0;k<6;k++){if(cc[k].w<.01)continue;vec3 c=cc[k].xyz,R=cr[k],a=(eye-c)/R,b=d/R;float A=dot(b,b),B=dot(a,b),C=dot(a,a)-1.,D=B*B-A*C;if(D<0.)continue;D=sqrt(D);float t0=max((-B-D)/A,0.),t1=min((-B+D)/A,L);if(t1<=t0)continue;
    float st=(t1-t0)/steps,t=t0+st*j;float ph=.55+1.5*pow(max(dot(d,sun),0.),6.);
    for(float i=0.;i<64.;i++){if(i>=steps||o.a<.03)break;vec3 p=eye+d*t;float m=den(p,(p-c)/R)*cc[k].w;if(m>.01){float s=0.;for(float h=1.;h<4.;h++){vec3 l=p+sun*h*h*.75;s+=den2(l,(l-c)/R)*h;}
      vec3 lit=SUNC*.78*ph*(exp(-s*1.15)*.85+.15*exp(-s*.25))+SKYC*(.95+.4*(p.y-c.y)/R.y);lit=air(lit,p);float e=exp(-m*st*.62);o.rgb+=o.a*lit*(1.-e);o.a*=e;}t+=st;}}
   gl_FragColor=vec4(o.rgb,1.-o.a);}`;
/** Land + clouds, glare, film colours, dark corners. */
export const FINAL_F = `uniform sampler2D A,C;uniform vec2 px;varying vec2 V;uniform float time;
  vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
  void main(){vec3 c=texture2D(A,V).rgb;vec4 k=vec4(0.);for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)k+=texture2D(C,V+vec2(i,j)*px);k/=9.;c=c*(1.-k.a)+k.rgb;
   vec3 g=vec3(0.);float turn=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));for(int i=0;i<16;i++){float a=(float(i)+turn)*2.4,r=sqrt(float(i)+turn)*.0087;g+=max(texture2D(A,V+vec2(cos(a),sin(a)*1.6)*r).rgb-1.35,0.);}c+=min(g*.022,vec3(.5));
   c=aces(c*.74);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,1.10);c=mix(c,c*c*(3.-2.*c),.30);vec2 q=V-.5;c*=1.-dot(q,q)*.42;c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5)-.5)/255.;gl_FragColor=vec4(c,1.);}`;
/** The path and the dots: glowing, pulled a little towards the eye so the ground does not swallow them. */
export const GLOW_V = `varying vec3 P;void main(){vec4 w=vec4(position,1.);
#ifdef USE_INSTANCING
vec3 c=instanceMatrix[3].xyz;w=instanceMatrix*w;w.xyz=c+(w.xyz-c)*clamp(length((viewMatrix*vec4(c,1.)).xyz)/16.,.2,1.);
#endif
P=w.xyz;vec4 v=viewMatrix*w;v.xyz*=1.-.35/length(v.xyz);gl_Position=projectionMatrix*v;}`;
export const GLOW_F = `uniform vec3 tint;varying vec3 P;void main(){gl_FragColor=vec4(tint,1.);}`;
export const HALO_V = `varying vec3 n,v;varying float d;void main(){n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);d=length(p.xyz);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`;
export const HALO_F = `varying vec3 n,v;varying float d;void main(){float f=max(dot(normalize(n),v),0.);gl_FragColor=vec4(vec3(1.2,1.5,2.)*pow(f,2.2)*mix(.06,.24,smoothstep(26.,110.,d)),1.);}`;
