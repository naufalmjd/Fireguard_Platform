import{A as st,At as M,B as rr,C as sr,D as i,E as a,F as o,H as s,I as c,L as l,M as u,Mt as d,N as f,O,P,R,S,T,Tt as v,U,V,W,a as g,b as ee,bn as C,gn as w,j,jt as E,k as te,kt as D,n as ne,s as re,sn as p,v as ie,w as ae,wt as oe,x as se,xn as ce,y as le,z as ue}from"./fire-map-S2Ud5-pb.js";import{t as de}from"./useMutation-DQZ_WPA_.js";import{$t as et,At as tt,Ct as nt,Et as rt,Ft as it,It as dn,J as ot,Q,R as A,Tn as e,U as ct,V as lt,X,Xt as er,Yt as dt,Z as en,at,bn as t,ft as N,gt as nn,h as rn,jt as an,kt as on,n as sn,ot as m,q as cn,r as ln,s as un,st as F,tn,ut,vt as I,x as tr,xt as nr,yn as n,yt as ir}from"./index-DH-Vkchh.js";import{i as ar,r as L,t as h}from"./chart--gwfFUzk.js";import{t as or}from"./region-select-Bk1--ziF.js";var r={useByteColors:`f32`},cr={useByteColors:!0};4/Uint32Array.BYTES_PER_ELEMENT,ur(`colors`);var lr=ur(`floatColors`);dr(`colors`);function ur(e){return`layout(std140) uniform ${e}Uniforms {
  float useByteColors;
} ${e};

vec3 ${e}_normalize(vec3 inputColor) {
  return ${e}.useByteColors > 0.5 ? inputColor / 255.0 : inputColor;
}

vec4 ${e}_normalize(vec4 inputColor) {
  return ${e}.useByteColors > 0.5 ? inputColor / 255.0 : inputColor;
}

vec4 ${e}_premultiplyAlpha(vec4 inputColor) {
  return vec4(inputColor.rgb * inputColor.a, inputColor.a);
}

vec4 ${e}_unpremultiplyAlpha(vec4 inputColor) {
  return inputColor.a > 0.0 ? vec4(inputColor.rgb / inputColor.a, inputColor.a) : vec4(0.0);
}

vec4 ${e}_premultiply_alpha(vec4 inputColor) {
  return ${e}_premultiplyAlpha(inputColor);
}

vec4 ${e}_unpremultiply_alpha(vec4 inputColor) {
  return ${e}_unpremultiplyAlpha(inputColor);
}
`}function dr(e){return`struct ${e}Uniforms {
  useByteColors: f32
};

@group(0) @binding(auto) var<uniform> ${e} : ${e}Uniforms;

fn ${e}_normalize(inputColor: vec3<f32>) -> vec3<f32> {
  return select(inputColor, inputColor / 255.0, ${e}.useByteColors > 0.5);
}

fn ${e}_normalize4(inputColor: vec4<f32>) -> vec4<f32> {
  return select(inputColor, inputColor / 255.0, ${e}.useByteColors > 0.5);
}

fn ${e}_premultiplyAlpha(inputColor: vec4<f32>) -> vec4<f32> {
  return vec4<f32>(inputColor.rgb * inputColor.a, inputColor.a);
}

fn ${e}_unpremultiplyAlpha(inputColor: vec4<f32>) -> vec4<f32> {
  return select(
    vec4<f32>(0.0),
    vec4<f32>(inputColor.rgb / inputColor.a, inputColor.a),
    inputColor.a > 0.0
  );
}

fn ${e}_premultiply_alpha(inputColor: vec4<f32>) -> vec4<f32> {
  return ${e}_premultiplyAlpha(inputColor);
}

fn ${e}_unpremultiply_alpha(inputColor: vec4<f32>) -> vec4<f32> {
  return ${e}_unpremultiplyAlpha(inputColor);
}
`}var ei={name:`floatColors`,props:{},uniforms:{},vs:lr,fs:lr,source:dr(`floatColors`),uniformTypes:r,defaultUniforms:cr},ti={color:`vec3<f32>`,position:`vec3<f32>`,halfAxisX:`vec3<f32>`,halfAxisY:`vec3<f32>`,normal:`vec3<f32>`,disk:`i32`};function ni(e,t=!1){return Array.from({length:4},(n,r)=>{let i=e[r];if(!i)return{color:[0,0,0],position:[0,0,0],halfAxisX:[0,0,0],halfAxisY:[0,0,0],normal:[0,0,-1],disk:0};let a=oe(i.color||(t?[255,255,255]:[1,1,1]),t);return{position:i.position,halfAxisX:i.halfAxisX,halfAxisY:i.halfAxisY,normal:i.normal,disk:+(i.type===`disk`),color:a.map(e=>e*(i.intensity??1e3))}})}var ri=`precision highp int;

// #if (defined(SHADER_TYPE_FRAGMENT) && defined(LIGHTING_FRAGMENT)) || (defined(SHADER_TYPE_VERTEX) && defined(LIGHTING_VERTEX))
struct AmbientLight {
  vec3 color;
};

struct PointLight {
  vec3 color;
  vec3 position;
  vec3 attenuation; // 2nd order x:Constant-y:Linear-z:Exponential
};

struct SpotLight {
  vec3 color;
  vec3 position;
  vec3 direction;
  vec3 attenuation;
  vec2 coneCos;
};

struct DirectionalLight {
  vec3 color;
  vec3 direction;
};

struct UniformLight {
  vec3 color;
  vec3 position;
  vec3 direction;
  vec3 attenuation;
  vec2 coneCos;
};

struct AreaLightUniform {
  vec3 color; vec3 position; vec3 halfAxisX; vec3 halfAxisY; vec3 normal; int disk;
};

layout(std140) uniform lightingUniforms {
  int enabled;
  int directionalLightCount;
  int pointLightCount;
  int spotLightCount;
  vec3 ambientColor;
  UniformLight lights[5];
  int areaLightCount;
  AreaLightUniform areaLights[4];
} lighting;

PointLight lighting_getPointLight(int index) {
  UniformLight light = lighting.lights[index];
  return PointLight(light.color, light.position, light.attenuation);
}

SpotLight lighting_getSpotLight(int index) {
  UniformLight light = lighting.lights[lighting.pointLightCount + index];
  return SpotLight(light.color, light.position, light.direction, light.attenuation, light.coneCos);
}

DirectionalLight lighting_getDirectionalLight(int index) {
  UniformLight light =
    lighting.lights[lighting.pointLightCount + lighting.spotLightCount + index];
  return DirectionalLight(light.color, light.direction);
}

float getPointLightAttenuation(PointLight pointLight, float distance) {
  return pointLight.attenuation.x
       + pointLight.attenuation.y * distance
       + pointLight.attenuation.z * distance * distance;
}

float getSpotLightAttenuation(SpotLight spotLight, vec3 positionWorldspace) {
  vec3 light_direction = normalize(positionWorldspace - spotLight.position);
  float coneFactor = smoothstep(
    spotLight.coneCos.y,
    spotLight.coneCos.x,
    dot(normalize(spotLight.direction), light_direction)
  );
  float distanceAttenuation = getPointLightAttenuation(
    PointLight(spotLight.color, spotLight.position, spotLight.attenuation),
    distance(spotLight.position, positionWorldspace)
  );
  return distanceAttenuation / max(coneFactor, 0.0001);
}

// #endif
`,ii={props:{},uniforms:{},name:`lighting`,defines:{},uniformTypes:{enabled:`i32`,directionalLightCount:`i32`,pointLightCount:`i32`,spotLightCount:`i32`,ambientColor:`vec3<f32>`,lights:[{color:`vec3<f32>`,position:`vec3<f32>`,direction:`vec3<f32>`,attenuation:`vec3<f32>`,coneCos:`vec2<f32>`},5],areaLightCount:`i32`,areaLights:[ti,4]},defaultUniforms:B(),bindingLayout:[{name:`lighting`,group:2}],firstBindingSlot:0,source:`// #if (defined(SHADER_TYPE_FRAGMENT) && defined(LIGHTING_FRAGMENT)) || (defined(SHADER_TYPE_VERTEX) && defined(LIGHTING_VERTEX))
const MAX_LIGHTS: i32 = 5;

struct AmbientLight {
  color: vec3<f32>,
};

struct PointLight {
  color: vec3<f32>,
  position: vec3<f32>,
  attenuation: vec3<f32>, // 2nd order x:Constant-y:Linear-z:Exponential
};

struct SpotLight {
  color: vec3<f32>,
  position: vec3<f32>,
  direction: vec3<f32>,
  attenuation: vec3<f32>,
  coneCos: vec2<f32>,
};

struct DirectionalLight {
  color: vec3<f32>,
  direction: vec3<f32>,
};

struct UniformLight {
  color: vec3<f32>,
  position: vec3<f32>,
  direction: vec3<f32>,
  attenuation: vec3<f32>,
  coneCos: vec2<f32>,
};

struct AreaLightUniform {
  color: vec3f, position: vec3f, halfAxisX: vec3f, halfAxisY: vec3f, normal: vec3f, disk: i32,
};

struct lightingUniforms {
  enabled: i32,
  directionalLightCount: i32,
  pointLightCount: i32,
  spotLightCount: i32,
  ambientColor: vec3<f32>,
  lights: array<UniformLight, 5>,
  areaLightCount: i32,
  areaLights: array<AreaLightUniform, 4>,
};

@group(2) @binding(auto) var<uniform> lighting : lightingUniforms;

fn lighting_getPointLight(index: i32) -> PointLight {
  let light = lighting.lights[index];
  return PointLight(light.color, light.position, light.attenuation);
}

fn lighting_getSpotLight(index: i32) -> SpotLight {
  let light = lighting.lights[lighting.pointLightCount + index];
  return SpotLight(light.color, light.position, light.direction, light.attenuation, light.coneCos);
}

fn lighting_getDirectionalLight(index: i32) -> DirectionalLight {
  let light = lighting.lights[lighting.pointLightCount + lighting.spotLightCount + index];
  return DirectionalLight(light.color, light.direction);
}

fn getPointLightAttenuation(pointLight: PointLight, distance: f32) -> f32 {
  return pointLight.attenuation.x
       + pointLight.attenuation.y * distance
       + pointLight.attenuation.z * distance * distance;
}

fn getSpotLightAttenuation(spotLight: SpotLight, positionWorldspace: vec3<f32>) -> f32 {
  let lightDirection = normalize(positionWorldspace - spotLight.position);
  let coneFactor = smoothstep(
    spotLight.coneCos.y,
    spotLight.coneCos.x,
    dot(normalize(spotLight.direction), lightDirection)
  );
  let distanceAttenuation = getPointLightAttenuation(
    PointLight(spotLight.color, spotLight.position, spotLight.attenuation),
    distance(spotLight.position, positionWorldspace)
  );
  return distanceAttenuation / max(coneFactor, 0.0001);
}
`,vs:ri,fs:ri,getUniforms:function(e,t={}){e&&={...e};let n=(e?.lights||[]).filter(e=>e.type===`rect`||e.type===`disk`);if(!e)return B();e.lights&&(e={...e,...function(e){let t={pointLights:[],spotLights:[],directionalLights:[]};for(let n of e||[])switch(n.type){case`ambient`:t.ambientLight=n;break;case`directional`:t.directionalLights?.push(n);break;case`point`:t.pointLights?.push(n);break;case`spot`:t.spotLights?.push(n)}return t}(e.lights),lights:void 0});let{useByteColors:r,ambientLight:i,pointLights:a,spotLights:o,directionalLights:s}=e||{};if(!(i||a&&a.length>0||o&&o.length>0||s&&s.length>0)&&n.length===0)return{...B(),enabled:0};let c={...B(),...ai({useByteColors:r,ambientLight:i,pointLights:a,spotLights:o,directionalLights:s})};return c.areaLightCount=Math.min(n.length,4),c.areaLights=ni(n,v(e.useByteColors,!0)),e.enabled!==void 0&&(c.enabled=+!!e.enabled),c}};function ai({useByteColors:e,ambientLight:t,pointLights:n=[],spotLights:r=[],directionalLights:i=[]}){let a=oi(),o=0,s=0,c=0,l=0;for(let t of n){if(o>=5)break;a[o]={...a[o],color:z(t,e),position:t.position,attenuation:t.attenuation||[1,0,0]},o++,s++}for(let t of r){if(o>=5)break;a[o]={...a[o],color:z(t,e),position:t.position,direction:t.direction,attenuation:t.attenuation||[1,0,0],coneCos:si(t)},o++,c++}for(let t of i){if(o>=5)break;a[o]={...a[o],color:z(t,e),direction:t.direction},o++,l++}return n.length+r.length+i.length>5&&console.warn(`MAX_LIGHTS exceeded, truncating to 5`),{ambientColor:z(t,e),directionalLightCount:l,pointLightCount:s,spotLightCount:c,lights:a}}function z(e={},t){let{color:n=[0,0,0],intensity:r=1}=e;return oe(n,v(t,!0)).map(e=>e*r)}function B(){return{enabled:1,directionalLightCount:0,pointLightCount:0,spotLightCount:0,ambientColor:[.1,.1,.1],lights:oi(),areaLightCount:0,areaLights:ni([])}}function oi(){return Array.from({length:5},()=>({color:[1,1,1],position:[1,1,2],direction:[1,1,1],attenuation:[1,0,0],coneCos:[1,0]}))}function si(e){let t=e.innerConeAngle??0,n=e.outerConeAngle??Math.PI/4;return[Math.cos(t),Math.cos(n)]}var ci=`layout(std140) uniform phongMaterialUniforms {
  uniform bool unlit;
  uniform float ambient;
  uniform float diffuse;
  uniform float shininess;
  uniform vec3  specularColor;
} material;
`,li=`layout(std140) uniform phongMaterialUniforms {
  uniform bool unlit;
  uniform float ambient;
  uniform float diffuse;
  uniform float shininess;
  uniform vec3  specularColor;
} material;

vec3 lighting_getLightColor(vec3 surfaceColor, vec3 light_direction, vec3 view_direction, vec3 normal_worldspace, vec3 color) {
  vec3 halfway_direction = normalize(light_direction + view_direction);
  float lambertian = dot(light_direction, normal_worldspace);
  float specular = 0.0;
  if (lambertian > 0.0) {
    float specular_angle = max(dot(normal_worldspace, halfway_direction), 0.0);
    specular = pow(specular_angle, material.shininess);
  }
  lambertian = max(lambertian, 0.0);
  return (lambertian * material.diffuse * surfaceColor + specular * floatColors_normalize(material.specularColor)) * color;
}

vec3 lighting_getLightColor(vec3 surfaceColor, vec3 cameraPosition, vec3 position_worldspace, vec3 normal_worldspace) {
  vec3 lightColor = surfaceColor;

  if (material.unlit) {
    return surfaceColor;
  }

  if (lighting.enabled == 0) {
    return lightColor;
  }

  vec3 view_direction = normalize(cameraPosition - position_worldspace);
  lightColor = material.ambient * surfaceColor * lighting.ambientColor;

  for (int i = 0; i < lighting.pointLightCount; i++) {
    PointLight pointLight = lighting_getPointLight(i);
    vec3 light_position_worldspace = pointLight.position;
    vec3 light_direction = normalize(light_position_worldspace - position_worldspace);
    float light_attenuation = getPointLightAttenuation(pointLight, distance(light_position_worldspace, position_worldspace));
    lightColor += lighting_getLightColor(surfaceColor, light_direction, view_direction, normal_worldspace, pointLight.color / light_attenuation);
  }

  for (int i = 0; i < lighting.spotLightCount; i++) {
    SpotLight spotLight = lighting_getSpotLight(i);
    vec3 light_position_worldspace = spotLight.position;
    vec3 light_direction = normalize(light_position_worldspace - position_worldspace);
    float light_attenuation = getSpotLightAttenuation(spotLight, position_worldspace);
    lightColor += lighting_getLightColor(surfaceColor, light_direction, view_direction, normal_worldspace, spotLight.color / light_attenuation);
  }

  for (int i = 0; i < lighting.directionalLightCount; i++) {
    DirectionalLight directionalLight = lighting_getDirectionalLight(i);
    lightColor += lighting_getLightColor(surfaceColor, -directionalLight.direction, view_direction, normal_worldspace, directionalLight.color);
  }
  
  return lightColor;
}
`,ui=`struct phongMaterialUniforms {
  unlit: u32,
  ambient: f32,
  diffuse: f32,
  shininess: f32,
  specularColor: vec3<f32>,
};

@group(3) @binding(auto) var<uniform> phongMaterial : phongMaterialUniforms;

fn lighting_getLightColor(surfaceColor: vec3<f32>, light_direction: vec3<f32>, view_direction: vec3<f32>, normal_worldspace: vec3<f32>, color: vec3<f32>) -> vec3<f32> {
  let halfway_direction: vec3<f32> = normalize(light_direction + view_direction);
  var lambertian: f32 = dot(light_direction, normal_worldspace);
  var specular: f32 = 0.0;
  if (lambertian > 0.0) {
    let specular_angle = max(dot(normal_worldspace, halfway_direction), 0.0);
    specular = pow(specular_angle, phongMaterial.shininess);
  }
  lambertian = max(lambertian, 0.0);
  return (
    lambertian * phongMaterial.diffuse * surfaceColor +
    specular * floatColors_normalize(phongMaterial.specularColor)
  ) * color;
}

fn lighting_getLightColor2(surfaceColor: vec3<f32>, cameraPosition: vec3<f32>, position_worldspace: vec3<f32>, normal_worldspace: vec3<f32>) -> vec3<f32> {
  var lightColor: vec3<f32> = surfaceColor;

  if (phongMaterial.unlit != 0u) {
    return surfaceColor;
  }

  if (lighting.enabled == 0) {
    return lightColor;
  }

  let view_direction: vec3<f32> = normalize(cameraPosition - position_worldspace);
  lightColor = phongMaterial.ambient * surfaceColor * lighting.ambientColor;

  for (var i: i32 = 0; i < lighting.pointLightCount; i++) {
    let pointLight: PointLight = lighting_getPointLight(i);
    let light_position_worldspace: vec3<f32> = pointLight.position;
    let light_direction: vec3<f32> = normalize(light_position_worldspace - position_worldspace);
    let light_attenuation = getPointLightAttenuation(
      pointLight,
      distance(light_position_worldspace, position_worldspace)
    );
    lightColor += lighting_getLightColor(
      surfaceColor,
      light_direction,
      view_direction,
      normal_worldspace,
      pointLight.color / light_attenuation
    );
  }

  for (var i: i32 = 0; i < lighting.spotLightCount; i++) {
    let spotLight: SpotLight = lighting_getSpotLight(i);
    let light_position_worldspace: vec3<f32> = spotLight.position;
    let light_direction: vec3<f32> = normalize(light_position_worldspace - position_worldspace);
    let light_attenuation = getSpotLightAttenuation(spotLight, position_worldspace);
    lightColor += lighting_getLightColor(
      surfaceColor,
      light_direction,
      view_direction,
      normal_worldspace,
      spotLight.color / light_attenuation
    );
  }

  for (var i: i32 = 0; i < lighting.directionalLightCount; i++) {
    let directionalLight: DirectionalLight = lighting_getDirectionalLight(i);
    lightColor += lighting_getLightColor(surfaceColor, -directionalLight.direction, view_direction, normal_worldspace, directionalLight.color);
  }  
  
  return lightColor;
}

fn lighting_getSpecularLightColor(cameraPosition: vec3<f32>, position_worldspace: vec3<f32>, normal_worldspace: vec3<f32>) -> vec3<f32>{
  var lightColor = vec3<f32>(0, 0, 0);
  let surfaceColor = vec3<f32>(0, 0, 0);

  if (lighting.enabled != 0) {
    let view_direction = normalize(cameraPosition - position_worldspace);

    for (var i: i32 = 0; i < lighting.pointLightCount; i++) {
      let pointLight: PointLight = lighting_getPointLight(i);
      let light_position_worldspace: vec3<f32> = pointLight.position;
      let light_direction: vec3<f32> = normalize(light_position_worldspace - position_worldspace);
      let light_attenuation = getPointLightAttenuation(
        pointLight,
        distance(light_position_worldspace, position_worldspace)
      );
      lightColor += lighting_getLightColor(
        surfaceColor,
        light_direction,
        view_direction,
        normal_worldspace,
        pointLight.color / light_attenuation
      );
    }

    for (var i: i32 = 0; i < lighting.spotLightCount; i++) {
      let spotLight: SpotLight = lighting_getSpotLight(i);
      let light_position_worldspace: vec3<f32> = spotLight.position;
      let light_direction: vec3<f32> = normalize(light_position_worldspace - position_worldspace);
      let light_attenuation = getSpotLightAttenuation(spotLight, position_worldspace);
      lightColor += lighting_getLightColor(
        surfaceColor,
        light_direction,
        view_direction,
        normal_worldspace,
        spotLight.color / light_attenuation
      );
    }

    for (var i: i32 = 0; i < lighting.directionalLightCount; i++) {
        let directionalLight: DirectionalLight = lighting_getDirectionalLight(i);
        lightColor += lighting_getLightColor(surfaceColor, -directionalLight.direction, view_direction, normal_worldspace, directionalLight.color);
    }
  }
  return lightColor;
}
`,di={props:{},name:`gouraudMaterial`,bindingLayout:[{name:`gouraudMaterial`,group:3}],vs:li.replace(`phongMaterial`,`gouraudMaterial`),fs:ci.replace(`phongMaterial`,`gouraudMaterial`),source:ui.replaceAll(`phongMaterial`,`gouraudMaterial`),defines:{LIGHTING_VERTEX:!0},dependencies:[ii,ei],uniformTypes:{unlit:`i32`,ambient:`f32`,diffuse:`f32`,shininess:`f32`,specularColor:`vec3<f32>`},defaultUniforms:{unlit:!1,ambient:.35,diffuse:.6,shininess:32,specularColor:[38.25,38.25,38.25]},getUniforms(e){return{...di.defaultUniforms,...e}}},ea={name:`phongMaterial`,firstBindingSlot:0,bindingLayout:[{name:`phongMaterial`,group:3}],dependencies:[ii,ei],source:ui,vs:ci,fs:li,defines:{LIGHTING_FRAGMENT:!0},uniformTypes:{unlit:`i32`,ambient:`f32`,diffuse:`f32`,shininess:`f32`,specularColor:`vec3<f32>`},defaultUniforms:{unlit:!1,ambient:.35,diffuse:.6,shininess:32,specularColor:[38.25,38.25,38.25]},getUniforms(e){return{...ea.defaultUniforms,...e}}};function ta(e,t,n={}){return na(e,n)!==t&&(function(e,t){let{start:n=0,end:r=e.length,size:i=2}=t,a=(r-n)/i,o=Math.floor(a/2);for(let t=0;t<o;++t){let r=n+t*i,o=n+(a-1-t)*i;for(let t=0;t<i;++t){let n=e[r+t];e[r+t]=e[o+t],e[o+t]=n}}}(e,n),!0)}function na(e,t={}){var n=ia(e,t);return n>0?`clockwise`:n<0?`counter-clockwise`:`none`}var ra={x:0,y:1,z:2};function ia(e,t={}){let{start:n=0,end:r=e.length,plane:i=`xy`}=t,a=t.size||2,o=0,s=ra[i[0]],c=ra[i[1]];for(let t=n,i=r-a;t<r;t+=a)o+=(e[t+s]-e[i+s])*(e[t+c]+e[i+c]),i=t;return o/2}var b={name:`aggregation`,source:`struct AggregationUniforms {
    counts: vec4u,
    operations: vec4u,
    binRange: vec4i,
    positionLayout: vec4u,
    lowLayout: vec4u,
    weightLayout0: vec4u,
    weightLayout1: vec4u,
    weightLayout2: vec4u,
    dispatchWidth: u32,
  };
  @group(0) @binding(auto) var<uniform> aggregation: AggregationUniforms;`,uniformTypes:{counts:`vec4<u32>`,operations:`vec4<u32>`,binRange:`vec4<i32>`,positionLayout:`vec4<u32>`,lowLayout:`vec4<u32>`,weightLayout0:`vec4<u32>`,weightLayout1:`vec4<u32>`,weightLayout2:`vec4<u32>`,dispatchWidth:`u32`}},H=`
struct Bin { count: atomic<u32>, value: atomic<u32> };
@group(0) @binding(auto) var<storage, read_write> bins: array<Bin>;
`,aa=`${H}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x + id.y * aggregation.dispatchWidth;
  if (index >= aggregation.counts.y * aggregation.counts.w) { return; }
  let operation = aggregation.operations[index % aggregation.counts.w];
  atomicStore(&bins[index].count, 0u);
  var initial = 0.0;
  if (operation == 2u) { initial = 3.402823466e38; }
  if (operation == 3u) { initial = -3.402823466e38; }
  atomicStore(&bins[index].value, bitcast<u32>(initial));
}`;function oa(e,t){return`${H}
@group(0) @binding(auto) var<storage, read> positions: array<f32>;
@group(0) @binding(auto) var<storage, read> positionsLow: array<f32>;
${Array.from({length:e},(e,t)=>`@group(0) @binding(auto) var<storage, read> weights${t}: array<f32>;`).join(`
`)}
struct BinAssignment { id: vec2i, valid: bool };
${t}
fn reduce(index: u32, channel: u32, weight: f32) {
  atomicAdd(&bins[index].count, 1u);
  let operation = aggregation.operations[channel];
  if (operation == 4u) { return; }
  var old = atomicLoad(&bins[index].value);
  loop {
    let value = bitcast<f32>(old);
    var next = value + weight;
    if (operation == 2u) { next = min(value, weight); }
    if (operation == 3u) { next = max(value, weight); }
    let result = atomicCompareExchangeWeak(&bins[index].value, old, bitcast<u32>(next));
    if (result.exchanged) { break; }
    old = result.old_value;
  }
}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x + id.y * aggregation.dispatchWidth;
  if (index >= aggregation.counts.x) { return; }
  let p = aggregation.positionLayout.x + index * aggregation.positionLayout.y;
  var position = vec3f(positions[p], positions[p + 1u], 0.0);
  if (aggregation.positionLayout.z == 3u) { position.z = positions[p + 2u]; }
  let l = aggregation.lowLayout.x + index * aggregation.lowLayout.y;
  var low = vec3f(positionsLow[l], positionsLow[l + 1u], 0.0);
  if (aggregation.lowLayout.z == 3u) { low.z = positionsLow[l + 2u]; }
  let bin = getBin(position, low);
  let start = aggregation.binRange.xz;
  let end = aggregation.binRange.yw;
  if (!bin.valid || any(bin.id < start) || any(bin.id >= end)) { return; }
  let cell = vec2u(bin.id - start);
  let binIndex = cell.y * aggregation.counts.z + cell.x;
  ${Array.from({length:e},(t,n)=>`
    reduce(binIndex * ${e}u + ${n}u, ${n}u,
      weights${n}[aggregation.weightLayout${n}.x + index * aggregation.weightLayout${n}.y]);`).join(`
`)}
}`}var sa=`${H}
@group(0) @binding(auto) var<storage, read_write> binIds: array<vec2f>;
@group(0) @binding(auto) var<storage, read_write> values: array<u32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x + id.y * aggregation.dispatchWidth;
  if (index >= aggregation.counts.y) { return; }
  let cell = vec2i(i32(index % aggregation.counts.z), i32(index / aggregation.counts.z));
  binIds[index] = vec2f(cell + aggregation.binRange.xz);
  for (var channel = 0u; channel < aggregation.counts.w; channel++) {
    let offset = index * aggregation.counts.w + channel;
    let count = atomicLoad(&bins[offset].count);
    let operation = aggregation.operations[channel];
    var value = bitcast<f32>(atomicLoad(&bins[offset].value));
    if (count == 0u) { values[offset] = 0x7fc00000u; continue; }
    else if (operation == 4u) { value = f32(count); }
    else if (operation == 1u) { value /= f32(count); }
    values[offset] = bitcast<u32>(value);
  }
}`;function ca(e){let t=1/0,n=-1/0;for(let r of e)Number.isFinite(r)&&(t=Math.min(t,r),n=Math.max(n,r));return t===1/0?[0,0]:[t,n]}var la=class{constructor(e,t,n){this.device=e,this.encoder=t,this.zero=n,this.temporary=[]}prepare(e,t){if(!e)return{buffer:this.zero,layout:[0,0,t,0]};if(!e.format)throw Error(`Aggregation requires typed columns`);let n=d(e.format);if(n.type!==`float32`||n.components!==t||n.vertexList||n.valueList)throw Error(`Aggregation requires fixed-width float32 columns`);if(e instanceof E){let n=this.device.createBuffer({data:e.value,usage:p.STORAGE|p.COPY_DST});return this.temporary.push(n),{buffer:n,layout:[0,0,t,0]}}let r=D(e);if(!(r.buffer instanceof p))throw Error(`Aggregation requires concrete buffers`);let i=r.buffer;if(!(i.usage&p.STORAGE)){if(!(i.usage&p.COPY_SRC))throw Error(`Aggregation inputs require STORAGE or COPY_SRC usage`);let e=this.device.createBuffer({byteLength:i.byteLength,usage:p.STORAGE|p.COPY_DST});this.temporary.push(e),this.encoder.copyBufferToBuffer({sourceBuffer:i,destinationBuffer:e,size:i.byteLength}),i=e}return{buffer:i,layout:[r.byteOffset/4,r.byteStride/4,t,0]}}destroy(){for(let e of this.temporary)e.destroy();this.temporary.length=0}},ua=class{static supportsData(e,t){let n=e?.attributes;return t.every(e=>{let t=n?.[e],r=ArrayBuffer.isView(t)?t:t?.value;return r?r instanceof Float32Array||r instanceof Float64Array:t?.format?/^float32(x[23])?$/.test(t.format):!t?.type||[`float32`,`float64`,5126,5130].includes(t.type)})}static supportsColumns(e,t){return e.every(e=>{if(!(e instanceof M))return!0;let{buffer:n}=D(e);return!(n instanceof p)||n.byteLength<=t})}static supportsAttributes(e,t,n=1/0){let r=[`positions`,...t].flatMap(t=>Object.values(e[t]?.getGPUVector()||{}));return this.supportsColumns(r,n)&&Object.values(e.positions?.getGPUVector()||{}).every(e=>e.format===`float32x2`||e.format===`float32x3`)&&t.every(t=>Object.values(e[t]?.getGPUVector()||{}).every(e=>e.format===`float32`))}get isLoaded(){return!this.dirty&&(!this.props.readback||this.snapshot!==null)}get isDrawable(){return this.hasOutput&&(!this.props.readback||this.domains.length>0)}constructor(e,t){if(this.device=e,this.options=t,this.binCount=0,this.hasOutput=!1,this.domains=[],this.props={pointCount:0,attributes:{},operations:[],binOptions:{}},this.dirty=!0,this.revision=0,this.metadataRetryRevision=-1,this.extensionUniformProps={},this.destroyed=!1,this.snapshot=null,this.columns=0,this.bins=null,this.idBuffer=null,this.valueBuffer=null,this.ids=null,this.results=[],t.channelNames.length<1||t.channelNames.length>3)throw Error(`Aggregation requires 1–3 channels`);this.initializeBins=new l(e,{id:`aggregation-clear`,source:aa,modules:[b]}),this.aggregate=new l(e,{id:`aggregation-reduce`,source:oa(t.channelNames.length,t.binning),modules:[f,b,t.binOptions]}),this.finalizeBins=new l(e,{id:`aggregation-finalize`,source:sa,modules:[b]}),t.shaders?.plugins?.length&&(this.filterModel=new i(e,{...t.shaders,id:`aggregation-extension-filter`,source:function(e,t){return`${oa(e.length,t).split(`@compute`)[0].replace(/@group\(0\) @binding\(auto\) var<storage, read> (positions|positionsLow|weights\d+): array<f32>;/g,``)}
struct Attributes {
  @builtin(vertex_index) vertexIndex: u32,
  @builtin(instance_index) instanceIndex: u32,
  @location(0) positions: vec3f,
  @location(1) positions64Low: vec3f,
  ${e.map((e,t)=>`@location(${t+2}) ${e}: f32,`).join(`
`)}
};
struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) binId: vec2i,
  @location(1) @interpolate(flat) valid: u32,
  @location(2) weights: vec4f,
};
@vertex fn vertexMain(attributes: Attributes) -> Varyings {
  var varyings: Varyings;
  geometry.worldPosition = attributes.positions;
  geometry.position = vec4f(project_position_vec3_f64(attributes.positions, attributes.positions64Low), 1.0);
  geometry.uv = vec2f(0.0);
  var clip = project_common_position_to_clipspace(geometry.position);
  DECKGL_FILTER_GL_POSITION(&clip, geometry);
  let bin = getBin(attributes.positions, attributes.positions64Low);
  varyings.binId = bin.id;
  varyings.valid = select(0u, 1u, bin.valid);
  varyings.weights = vec4f(${[0,1,2,3].map(t=>e[t]?`attributes.${e[t]}`:`1.0`).join(`, `)});
  let corners = array<vec2f, 6>(vec2f(-1.0,-1.0), vec2f(1.0,-1.0), vec2f(-1.0,1.0), vec2f(-1.0,1.0), vec2f(1.0,-1.0), vec2f(1.0,1.0));
  varyings.position = vec4f(corners[attributes.vertexIndex], 0.0, 1.0);
  return varyings;
}
@fragment fn fragmentMain(varyings: Varyings) -> @location(0) vec4f {
  if (varyings.valid == 0u || any(varyings.binId < aggregation.binRange.xz) || any(varyings.binId >= aggregation.binRange.yw)) {return vec4f(0.0);}
  fragmentGeometry.uv = vec2f(0.0);
  var color = varyings.weights;
  DECKGL_FILTER_COLOR(&color, fragmentGeometry);
  let cell = vec2u(varyings.binId - aggregation.binRange.xz);
  let index = cell.y * aggregation.counts.z + cell.x;
  ${e.map((t,n)=>`reduce(index * ${e.length}u + ${n}u, ${n}u, color[${n}]);`).join(`
`)}
  return vec4f(0.0);
}`}(t.channelNames,t.binning),modules:[...t.shaders.modules||[],b,t.binOptions],vertexCount:6,isInstanced:!0,topology:`triangle-list`,colorAttachmentFormats:[`rgba8unorm`],parameters:{depthWriteEnabled:!1}}),this.filterTexture=e.createTexture({width:1,height:1,format:`rgba8unorm`}),this.filterTarget=e.createFramebuffer({colorAttachments:[this.filterTexture]})),this.zero=e.createBuffer({data:new Float32Array(3),usage:p.STORAGE|p.COPY_DST})}setProps(e){if(e.shaderModuleProps&&this.filterModel)for(let t of this.options.shaders?.plugins||[]){let n=t.module?.name;if(n&&n in e.shaderModuleProps){let t=S(e.shaderModuleProps[n]);w(t,this.extensionUniformProps[n],4)||(this.extensionUniformProps[n]=t,this.setNeedsUpdate())}}for(let t in e)t===`attributes`?Object.keys(e.attributes).length&&this.setNeedsUpdate():t!==`shaderModuleProps`&&t!==`onUpdate`&&t!==`onError`&&e[t]!==this.props[t]&&this.setNeedsUpdate();if(e.attributes&&(e={...e,attributes:{...this.props.attributes,...e.attributes}}),Object.assign(this.props,e),e.shaderModuleProps&&(e.shaderModuleProps.project&&this.aggregate.shaderInputs.setProps({project:e.shaderModuleProps.project}),this.filterModel?.shaderInputs.setProps(e.shaderModuleProps)),e.binOptions){let t={[this.options.binOptions.name]:e.binOptions};this.aggregate.shaderInputs.setProps(t),this.filterModel?.shaderInputs.setProps(t)}let t=this.props.binIdRange;if(t){this.columns=t[0][1]-t[0][0];let e=t[1][1]-t[1][0],n=this.columns*e;this.binCount=Number.isFinite(n)&&this.columns>0&&e>0?n:0}}setNeedsUpdate(){this.revision++,this.snapshot=null,this.dirty=!0}update(){if(this.ids?.length===this.binCount)return;this.destroyOutputs(),this.hasOutput=!1,this.bins?.destroy();let e=this.options.channelNames.length,t=Math.max(1,this.binCount),n=p.STORAGE|p.VERTEX|p.COPY_SRC|p.COPY_DST;this.bins=this.device.createBuffer({byteLength:t*e*8,usage:p.STORAGE|p.COPY_SRC}),this.idBuffer=this.device.createBuffer({byteLength:t*8,usage:n}),this.valueBuffer=this.device.createBuffer({byteLength:t*e*4,usage:n}),this.ids=new M({type:`buffer`,name:`binIds`,format:`float32x2`,length:this.binCount,buffer:this.idBuffer,ownsBuffer:!1}),this.results=this.options.channelNames.map((t,n)=>new M({type:`buffer`,name:t,format:`float32`,length:this.binCount,buffer:this.valueBuffer,byteOffset:n*4,byteStride:e*4,ownsBuffer:!1}))}preDraw(){if(this.dirty&&(this.update(),!this.binCount||this.run())){if(this.dirty=!1,this.hasOutput=!0,this.props.readback&&this.binCount)this.readMetadata(this.revision);else{this.props.readback&&(this.domains=this.options.channelNames.map(()=>[0,0]),this.snapshot={values:this.options.channelNames.map(()=>new Float32Array),counts:new Uint32Array,range:this.props.binIdRange||[[0,0],[0,0]]});for(let e=0;e<this.options.channelNames.length;e++)this.props.onUpdate?.({channel:e})}}}run(){let e=this.device.createCommandEncoder(),t=new la(this.device,e,this.zero);try{let{attributes:n}=this.props,r=n.positions?.getGPUVector()||{},i=this.props.positions||r.positions,a=t.prepare(i,i?.format===`float32x2`?2:3),o=t.prepare(this.props.positions?void 0:r.positions64Low,3),s=this.options.channelNames.map((e,r)=>t.prepare(this.props.weights?.[r]||n[e]?.getGPUVector()[e],1)),c=[0,0,0,0];for(let e=0;e<s.length;e++)c[e]=[`SUM`,`MEAN`,`MIN`,`MAX`,`COUNT`].indexOf(this.props.operations[e]||`SUM`);let l=this.props.binIdRange,u={counts:[this.props.pointCount,this.binCount,this.columns,s.length],operations:c,binRange:[...l[0],...l[1]],positionLayout:a.layout,lowLayout:o.layout,...Object.fromEntries(s.map((e,t)=>[`weightLayout${t}`,e.layout]))};this.initializeBins.setBindings({bins:this.bins}),this.aggregate.setBindings({bins:this.bins,positions:a.buffer,positionsLow:o.buffer,...Object.fromEntries(s.map((e,t)=>[`weights${t}`,e.buffer]))}),this.finalizeBins.setBindings({bins:this.bins,binIds:this.idBuffer,values:this.valueBuffer});for(let[t,n]of[[this.initializeBins,this.binCount*s.length],[this.aggregate,this.props.pointCount],[this.finalizeBins,this.binCount]]){if(t===this.aggregate&&this.filterModel){this.options.bindAttributes(this.filterModel),this.filterModel.setInstanceCount(this.props.pointCount),this.filterModel.setBindings({bins:this.bins}),this.filterModel.shaderInputs.setProps({aggregation:{...u,dispatchWidth:0}});let t=e.beginRenderPass({framebuffer:this.filterTarget,clearColor:[0,0,0,0]}),n=this.filterModel.draw(t);if(t.end(),!n)return this.options.requestRedraw?.(),!1;continue}let r=Math.ceil(n/64),i=Math.min(r,this.device.limits.maxComputeWorkgroupsPerDimension);if(t.shaderInputs.setProps({aggregation:{...u,dispatchWidth:i*64}}),t.predraw(e),n){let n=e.beginComputePass();t.dispatch(n,i,Math.ceil(r/i)),n.end()}}return this.device.submit(e.finish()),!0}finally{e.destroy(),t.destroy()}}getBins(){return this.ids}getResult(e){return this.results[e]||null}getResultValues(e){return this.snapshot?.values[e]||null}getResultDomain(e){return this.domains[e]||[0,0]}getBin(e){let t=this.snapshot;if(!t||e<0||e>=t.counts.length||!t.counts[e])return null;let n=t.range[0][1]-t.range[0][0];return{id:[e%n+t.range[0][0],Math.floor(e/n)+t.range[1][0]],value:t.values.map(t=>t[e]),count:t.counts[e]}}async readMetadata(e){let t=this.binCount,n=this.options.channelNames.length,r=this.props.binIdRange.map(e=>[...e]);try{let[i,a]=await Promise.all([this.valueBuffer.readAsync(),this.bins.readAsync()]);if(this.destroyed)return;let o=new Float32Array(i.buffer,i.byteOffset,i.byteLength/4),s=new Uint32Array(a.buffer,a.byteOffset,a.byteLength/4),c=Array.from({length:n},(e,r)=>Float32Array.from({length:t},(e,t)=>o[t*n+r]));if(this.snapshot||(this.domains=c.map(ca)),e!==this.revision)return;let l=Uint32Array.from({length:t},(e,t)=>s[t*n*2]);this.snapshot={values:c,counts:l,range:r};for(let t=0;t<n;t++){if(this.destroyed||e!==this.revision)return;this.props.onUpdate?.({channel:t})}}catch(t){if(!this.destroyed&&e===this.revision){this.metadataRetryRevision!==e&&(this.metadataRetryRevision=e,this.dirty=!0,this.options.requestRedraw?.());let n=t instanceof Error?t:Error(String(t));this.props.onError?this.props.onError(n):this.device.reportError(n,this.valueBuffer)()}}}destroyOutputs(){this.idBuffer?.destroy(),this.valueBuffer?.destroy(),this.ids?.destroy();for(let e of this.results)e.destroy()}destroy(){this.destroyed=!0,this.revision++,this.filterModel?.destroy(),this.filterTarget?.destroy(),this.filterTexture?.destroy(),this.initializeBins.destroy(),this.aggregate.destroy(),this.finalizeBins.destroy(),this.destroyOutputs(),this.bins?.destroy(),this.zero.destroy()}};function da({pointCount:e,getBinId:t}){let n=new Map;for(let r=0;r<e;r++){let e=t(r);if(e===null)continue;let i=n.get(String(e));i?i.points.push(r):(i={id:e,index:n.size,points:[r]},n.set(String(e),i))}return Array.from(n.values())}function eo({bins:e,dimensions:t,target:n}){let r=e.length*t;(!n||n.length<r)&&(n=new Float32Array(r));for(let r=0;r<e.length;r++){let{id:i}=e[r];Array.isArray(i)?n.set(i,r*t):n[r]=i}return n}var to=e=>e.length,no=(e,t)=>{let n=0;for(let r of e)n+=t(r);return n},ro={COUNT:to,SUM:no,MEAN:(e,t)=>e.length===0?NaN:no(e,t)/e.length,MIN:(e,t)=>{let n=1/0;for(let r of e){let e=t(r);e<n&&(n=e)}return n},MAX:(e,t)=>{let n=-1/0;for(let r of e){let e=t(r);e>n&&(n=e)}return n}};function io({bins:e,getValue:t,operation:n,target:r}){(!r||r.length<e.length)&&(r=new Float32Array(e.length));let i=1/0,a=-1/0;for(let o=0;o<e.length;o++){let{points:s}=e[o];r[o]=n(s,t),r[o]<i&&(i=r[o]),r[o]>a&&(a=r[o])}return{value:r,domain:[i,a]}}function ao(e,t,n){let r={};for(let n of e.sources||[]){let e=t[n];if(e)r[n]=oo(e);else throw Error(`Cannot find attribute ${n}`)}let i={};return t=>{for(let e in r)i[e]=r[e](t);return e.getValue(i,t,n)}}function oo(e){let t=e.value,{offset:n=0,stride:r,size:i}=e.getAccessor(),a=t.BYTES_PER_ELEMENT,o=n/a,s=r&&!(e.isSplitDoublePrecisionValue&&t instanceof Float32Array)?r/a:i;if(i===1)return e.isConstant?()=>t[0]:e=>{let n=o+s*e;return t[n]};let c;return e.isConstant?(c=Array.from(t),()=>c):(c=Array(i),e=>{let n=o+s*e;for(let e=0;e<i;e++)c[e]=t[n+e];return c})}var y=class{constructor(e){this.bins=[],this.binIds=null,this.results=[],this.dimensions=e.dimensions,this.channelCount=e.getValue.length,this.props={...e,binOptions:{},pointCount:0,operations:[],customOperations:[],attributes:{}},this.needsUpdate=!0,this.setProps(e)}destroy(){}get binCount(){return this.bins.length}setProps(e){let t=this.props;if(e.binOptions&&(w(e.binOptions,t.binOptions,2)||this.setNeedsUpdate()),e.operations)for(let n=0;n<this.channelCount;n++)e.operations[n]!==t.operations[n]&&this.setNeedsUpdate(n);if(e.customOperations)for(let n=0;n<this.channelCount;n++)!!e.customOperations[n]!=!!t.customOperations[n]&&this.setNeedsUpdate(n);e.pointCount!==void 0&&e.pointCount!==t.pointCount&&this.setNeedsUpdate(),e.attributes&&={...t.attributes,...e.attributes},Object.assign(this.props,e)}setNeedsUpdate(e){e===void 0?this.needsUpdate=!0:this.needsUpdate!==!0&&(this.needsUpdate=this.needsUpdate||[],this.needsUpdate[e]=!0)}update(){if(this.needsUpdate===!0){this.bins=da({pointCount:this.props.pointCount,getBinId:ao(this.props.getBin,this.props.attributes,this.props.binOptions)});let e=eo({bins:this.bins,dimensions:this.dimensions,target:this.binIds?.value});this.binIds={value:e,type:`float32`,size:this.dimensions}}for(let e=0;e<this.channelCount;e++)if(this.needsUpdate===!0||this.needsUpdate[e]){let t=this.props.customOperations[e]||ro[this.props.operations[e]],{value:n,domain:r}=io({bins:this.bins,getValue:ao(this.props.getValue[e],this.props.attributes,void 0),operation:t,target:this.results[e]?.value});this.results[e]={value:n,domain:r,type:`float32`,size:1},this.props.onUpdate?.({channel:e})}this.needsUpdate=!1}preDraw(){}getBins(){return this.binIds}getResult(e){return this.results[e]}getResultDomain(e){return this.results[e]?.domain??[1/0,-1/0]}getBin(e){let t=this.bins[e];if(!t)return null;let n=Array(this.channelCount);for(let t=0;t<n.length;t++){let r=this.results[t];n[t]=r?.value[e]}return{id:t.id,value:n,count:t.points.length,pointIndices:t.points}}};function so(e,t,n){return e.createFramebuffer({width:t,height:n,colorAttachments:[e.createTexture({width:t,height:n,format:`rgba32float`,sampler:{minFilter:`nearest`,magFilter:`nearest`}})]})}var co={name:`binSorter`,vs:`layout(std140) uniform binSorterUniforms {
  ivec4 binIdRange;
  ivec2 targetSize;
} binSorter;
`,uniformTypes:{binIdRange:`vec4<i32>`,targetSize:`vec2<i32>`}},x=[1,2,4,8],lo=3e38,uo={SUM:0,MEAN:0,MIN:0,MAX:0,COUNT:0},G=1024,es=class{constructor(e,t){this.binsFBO=null,this.device=e,this.model=function(e,t){let n=t.vs;t.dimensions===2&&(n+=`
void getBin(out int binId) {
  ivec2 binId2;
  getBin(binId2);
  if (binId2.x < binSorter.binIdRange.x || binId2.x >= binSorter.binIdRange.y) {
    binId = -1;
  } else {
    binId = (binId2.y - binSorter.binIdRange.z) * (binSorter.binIdRange.y - binSorter.binIdRange.x) + binId2.x;
  }
}
`);let r=`#version 300 es
#define SHADER_NAME gpu-aggregation-sort-bins-vertex

${n}

out vec3 v_Value;

void main() {
  int binIndex;
  getBin(binIndex);
  binIndex = binIndex - binSorter.binIdRange.x;
  if (binIndex < 0) {
    gl_Position = vec4(0.);
    return;
  }
  int row = binIndex / binSorter.targetSize.x;
  int col = binIndex - row * binSorter.targetSize.x;
  vec2 position = (vec2(col, row) + 0.5) / vec2(binSorter.targetSize) * 2.0 - 1.0;
  gl_Position = vec4(position, 0.0, 1.0);
  gl_PointSize = 1.0;

#if NUM_CHANNELS == 3
  getValue(v_Value);
#elif NUM_CHANNELS == 2
  getValue(v_Value.xy);
#else
  getValue(v_Value.x);
#endif
}
`;return new ue(e,{shaderAssembler:t.shaderAssembler,plugins:t.plugins,bufferLayout:t.bufferLayout,modules:[...t.modules||[],co],defines:{...t.defines,NON_INSTANCED_MODEL:1,NUM_CHANNELS:t.channelCount},isInstanced:!1,vs:r,fs:`#version 300 es
#define SHADER_NAME gpu-aggregation-sort-bins-fragment

precision highp float;

in vec3 v_Value;
out vec4 fragColor;

void main() {
  fragColor.xyz = v_Value;

  #ifdef MODULE_GEOMETRY
  geometry.uv = vec2(0.);
  DECKGL_FILTER_COLOR(fragColor, geometry);
  #endif

  fragColor.w = 1.0;
}
`,topology:`point-list`,disableWarnings:!0})}(e,t)}get texture(){return this.binsFBO?this.binsFBO.colorAttachments[0].texture:null}destroy(){this.model.destroy(),this.binsFBO?.colorAttachments[0].texture.destroy(),this.binsFBO?.destroy()}getBinValues(e){if(!this.binsFBO)return null;let t=e%G,n=Math.floor(e/G),r=this.device.readPixelsToArrayWebGL(this.binsFBO,{sourceX:t,sourceY:n,sourceWidth:1,sourceHeight:1}).buffer;return new Float32Array(r)}setDimensions(e,t){let n=G,r=Math.max(1,Math.ceil(e/n));this.binsFBO?this.binsFBO.height<r&&this.binsFBO.resize({width:n,height:r}):this.binsFBO=so(this.device,n,r);let i={binIdRange:[t[0][0],t[0][1],t[1]?.[0]||0,t[1]?.[1]||0],targetSize:[this.binsFBO.width,this.binsFBO.height]};this.model.shaderInputs.setProps({binSorter:i})}setModelProps(e){let t=this.model;e.attributes&&t.setAttributes(e.attributes),e.constantAttributes&&t.setConstantAttributes(e.constantAttributes),e.vertexCount!==void 0&&t.setVertexCount(e.vertexCount),e.shaderModuleProps&&t.shaderInputs.setProps(e.shaderModuleProps)}update(e){if(!this.binsFBO)return;let t=function(e){let t={...uo};for(let n=0;n<e.length;n++){let r=e[n];r&&(t[r]+=x[n])}return t}(e),n=t.SUM+t.MEAN;t.COUNT&&!n&&!t.MIN&&!t.MAX&&(n=x[3]),this._updateBins(`SUM`,n),this._updateBins(`MIN`,t.MIN),this._updateBins(`MAX`,t.MAX)}_updateBins(e,t){if(t===0)return;t|=x[3];let n=this.model,r=this.binsFBO,i=e===`MAX`?-3e38:e===`MIN`?lo:0;this.device.withParametersWebGL({colorMask:[!!(t&1),!!(t&2),!!(t&4),!!(t&8)]},()=>{let a=this.device.beginRenderPass({id:`gpu-aggregation-${e}`,framebuffer:r,parameters:{viewport:[0,0,r.width,r.height]},clearColor:[i,i,i,0],clearDepth:!1,clearStencil:!1});n.draw(a,{pipelineParameters:{colorMask:t,blend:!0,blendColorSrcFactor:`one`,blendColorDstFactor:`one`,blendAlphaSrcFactor:`one`,blendAlphaDstFactor:`one`,blendColorOperation:e===`MAX`?`max`:e===`MIN`?`min`:`add`,blendAlphaOperation:`add`}}),a.end()})}},ts={name:`aggregatorTransform`,vs:`layout(std140) uniform aggregatorTransformUniforms {
  ivec4 binIdRange;
  bvec3 isCount;
  bvec3 isMean;
  float naN;
} aggregatorTransform;
`,uniformTypes:{binIdRange:`vec4<i32>`,isCount:`vec3<i32>`,isMean:`vec3<i32>`,naN:`f32`}},ns=class{constructor(e,t){this.binBuffer=null,this.valueBuffer=null,this._domains=null,this.device=e,this.channelCount=t.channelCount,this.transform=(e.type===`webgl`&&e.getExtension(`GL_ARB_shader_bit_encoding`),new R(e,{vs:`#version 300 es
#define SHADER_NAME gpu-aggregation-domain-vertex

uniform sampler2D bins;

#if NUM_DIMS == 1
out float binIds;
#else
out vec2 binIds;
#endif

#if NUM_CHANNELS == 1
flat out float values;
#elif NUM_CHANNELS == 2
flat out vec2 values;
#else
flat out vec3 values;
#endif

const float NAN = intBitsToFloat(-1);

void main() {
  int row = gl_VertexID / SAMPLER_WIDTH;
  int col = gl_VertexID - row * SAMPLER_WIDTH;
  vec4 weights = texelFetch(bins, ivec2(col, row), 0);
  vec3 value3 = mix(
    mix(weights.rgb, vec3(weights.a), aggregatorTransform.isCount),
    weights.rgb / max(weights.a, 1.0),
    aggregatorTransform.isMean
  );
  if (weights.a == 0.0) {
    value3 = vec3(NAN);
  }

#if NUM_DIMS == 1
  binIds = float(gl_VertexID + aggregatorTransform.binIdRange.x);
#else
  int y = gl_VertexID / (aggregatorTransform.binIdRange.y - aggregatorTransform.binIdRange.x);
  int x = gl_VertexID - y * (aggregatorTransform.binIdRange.y - aggregatorTransform.binIdRange.x);
  binIds.y = float(y + aggregatorTransform.binIdRange.z);
  binIds.x = float(x + aggregatorTransform.binIdRange.x);
#endif

#if NUM_CHANNELS == 3
  values = value3;
#elif NUM_CHANNELS == 2
  values = value3.xy;
#else
  values = value3.x;
#endif

  gl_Position = vec4(0., 0., 0., 1.);
  // This model renders into a 2x1 texture to obtain min and max simultaneously.
  // See comments in fragment shader
  gl_PointSize = 2.0;
}
`,fs:`#version 300 es
#define SHADER_NAME gpu-aggregation-domain-fragment

precision highp float;

#if NUM_CHANNELS == 1
flat in float values;
#elif NUM_CHANNELS == 2
flat in vec2 values;
#else
flat in vec3 values;
#endif

out vec4 fragColor;

void main() {
  vec3 value3;
#if NUM_CHANNELS == 3
  value3 = values;
#elif NUM_CHANNELS == 2
  value3.xy = values;
#else
  value3.x = values;
#endif
  if (isnan(value3.x)) discard;
  // This shader renders into a 2x1 texture with blending=max
  // The left pixel yields the max value of each channel
  // The right pixel yields the min value of each channel
  if (gl_FragCoord.x < 1.0) {
    fragColor = vec4(value3, 1.0);
  } else {
    fragColor = vec4(-value3, 1.0);
  }
}
`,topology:`point-list`,modules:[ts],parameters:{blend:!0,blendColorSrcFactor:`one`,blendColorDstFactor:`one`,blendColorOperation:`max`,blendAlphaSrcFactor:`one`,blendAlphaDstFactor:`one`,blendAlphaOperation:`max`},defines:{NUM_DIMS:t.dimensions,NUM_CHANNELS:t.channelCount,SAMPLER_WIDTH:G},varyings:[`binIds`,`values`],disableWarnings:!0})),this.domainFBO=so(e,2,1)}destroy(){this.transform.destroy(),this.binBuffer?.destroy(),this.valueBuffer?.destroy(),this.domainFBO.colorAttachments[0].texture.destroy(),this.domainFBO.destroy()}get domains(){if(!this._domains){let e=this.device.readPixelsToArrayWebGL(this.domainFBO).buffer,t=new Float32Array(e);this._domains=[[-t[4],t[0]],[-t[5],t[1]],[-t[6],t[2]]].slice(0,this.channelCount)}return this._domains}setDimensions(e,t){let{model:n,transformFeedback:r}=this.transform;n.setVertexCount(e);let i={binIdRange:[t[0][0],t[0][1],t[1]?.[0]||0,t[1]?.[1]||0]};n.shaderInputs.setProps({aggregatorTransform:i});let a=Math.max(1,e),o=a*t.length*4;(!this.binBuffer||this.binBuffer.byteLength<o)&&(this.binBuffer?.destroy(),this.binBuffer=this.device.createBuffer({byteLength:o}),r.setBuffer(`binIds`,this.binBuffer));let s=a*this.channelCount*4;(!this.valueBuffer||this.valueBuffer.byteLength<s)&&(this.valueBuffer?.destroy(),this.valueBuffer=this.device.createBuffer({byteLength:s}),r.setBuffer(`values`,this.valueBuffer))}update(e,t){if(!e)return;let n=this.transform,r=this.domainFBO,i={isCount:[0,1,2].map(e=>+(t[e]===`COUNT`)),isMean:[0,1,2].map(e=>+(t[e]===`MEAN`)),bins:e};n.model.shaderInputs.setProps({aggregatorTransform:i}),n.run({id:`gpu-aggregation-domain`,framebuffer:r,discard:!1,parameters:{viewport:[0,0,2,1]},clearColor:[-3e38,-3e38,-3e38,0],clearDepth:!1,clearStencil:!1}),this._domains=null}},rs=class{static isSupported(e){return e.features.has(`float32-renderable-webgl`)&&e.features.has(`texture-blend-float-webgl`)}constructor(e,t){this.binCount=0,this.binIds=null,this.results=[],this.device=e,this.dimensions=t.dimensions,this.channelCount=t.channelCount,this.props={...t,pointCount:0,binIdRange:[[0,0]],operations:[],attributes:{},binOptions:{}},this.needsUpdate=Array(this.channelCount).fill(!0),this.binSorter=new es(e,t),this.aggregationTransform=new ns(e,t),this.setProps(t)}getBins(){let e=this.aggregationTransform.binBuffer;return e?(this.binIds&&D(this.binIds).buffer===e&&this.binIds.length===this.binCount||(this.binIds?.destroy(),this.binIds=new M({type:`buffer`,name:`binIds`,buffer:e,format:this.dimensions===1?`float32`:`float32x2`,length:this.binCount,byteStride:this.dimensions*4,ownsBuffer:!1})),this.binIds):null}getResult(e){let t=this.aggregationTransform.valueBuffer;if(!t||e>=this.channelCount)return null;let n=this.results[e];return n&&D(n).buffer===t&&n.length===this.binCount||(n?.destroy(),this.results[e]=new M({type:`buffer`,name:`value${e}`,buffer:t,format:`float32`,length:this.binCount,byteStride:this.channelCount*4,byteOffset:e*4,ownsBuffer:!1})),this.results[e]}getResultDomain(e){return this.aggregationTransform.domains[e]}getBin(e){if(e<0||e>=this.binCount)return null;let{binIdRange:t}=this.props,n;if(this.dimensions===1)n=[e+t[0][0]];else{let[[r,i],[a]]=t,o=i-r;n=[e%o+r,Math.floor(e/o)+a]}let r=this.binSorter.getBinValues(e);if(!r)return null;let i=r[3],a=[];for(let e=0;e<this.channelCount;e++){let t=this.props.operations[e];t===`COUNT`?a[e]=i:i===0?a[e]=NaN:a[e]=t===`MEAN`?r[e]/i:r[e]}return{id:n,value:a,count:i}}destroy(){this.binIds?.destroy(),this.binIds=null;for(let e of this.results)e?.destroy();this.results=[],this.binSorter.destroy(),this.aggregationTransform.destroy()}setProps(e){let t=this.props;if(`binIdRange`in e&&!w(e.binIdRange,t.binIdRange,2)){let t=e.binIdRange;if(W.assert(t.length===this.dimensions),this.dimensions===1){let[[e,n]]=t;this.binCount=n-e}else{let[[e,n],[r,i]]=t;this.binCount=(n-e)*(i-r)}(!Number.isFinite(this.binCount)||this.binCount<0)&&(this.binCount=0),this.binSorter.setDimensions(this.binCount,t),this.aggregationTransform.setDimensions(this.binCount,t),this.setNeedsUpdate()}if(e.operations)for(let n=0;n<this.channelCount;n++)e.operations[n]!==t.operations[n]&&this.setNeedsUpdate(n);if(e.pointCount!==void 0&&e.pointCount!==t.pointCount&&(this.binSorter.setModelProps({vertexCount:e.pointCount}),this.setNeedsUpdate()),e.binOptions&&(w(e.binOptions,t.binOptions,2)||this.setNeedsUpdate(),this.binSorter.model.shaderInputs.setProps({binOptions:e.binOptions})),e.attributes){let t={},n={};for(let r of Object.values(e.attributes))for(let[e,i]of Object.entries(r.getValue()))ArrayBuffer.isView(i)?n[e]=i:i&&(t[e]=i);this.binSorter.setModelProps({attributes:t,constantAttributes:n})}e.shaderModuleProps&&this.binSorter.setModelProps({shaderModuleProps:e.shaderModuleProps}),Object.assign(this.props,e)}setNeedsUpdate(e){e===void 0?this.needsUpdate.fill(!0):this.needsUpdate[e]=!0}update(){}preDraw(){if(!this.needsUpdate.some(Boolean))return;let{operations:e}=this.props,t=this.needsUpdate.map((t,n)=>t?e[n]:null);this.binSorter.update(t),this.aggregationTransform.update(this.binSorter.texture,e);for(let e=0;e<this.channelCount;e++)this.needsUpdate[e]&&(this.needsUpdate[e]=!1,this.props.onUpdate?.({channel:e}))}},K=class{constructor(e,t,n){this.inputValues=n,this.props={scaleType:`linear`,lowerPercentile:0,upperPercentile:100},this.domain=null,this.cutoff=null,this.input=e,this.inputLength=t,this.attribute=this.input}matchesLength(e){return this.inputLength===e}getScalePercentile(){if(!this._percentile){let e=this.inputValues||as(this.input,this.inputLength);this._percentile=is(e)}return this._percentile}getScaleOrdinal(){if(!this._ordinal){let e=this.inputValues||as(this.input,this.inputLength);this._ordinal=function(e){let t=new Set;for(let n of e)Number.isFinite(n)&&t.add(n);let n=Array.from(t).sort(),r=new Map;for(let e=0;e<n.length;e++)r.set(n[e],e);return{attribute:{value:e.map(e=>Number.isFinite(e)?r.get(e):NaN),type:`float32`,size:1},domain:n}}(e)}return this._ordinal}getCutoff({scaleType:e,lowerPercentile:t,upperPercentile:n}){if(e===`quantile`)return[t,n-1];if(t>0||n<100){let{domain:r}=this.getScalePercentile(),i=r[Math.floor(t)-1]??-1/0,a=r[Math.floor(n)-1]??1/0;if(e===`ordinal`){let{domain:e}=this.getScaleOrdinal();i=e.findIndex(e=>e>=i),(a=e.findIndex(e=>e>a)-1)==-2&&(a=e.length-1)}return[i,a]}return null}update(e){let t=this.props;if(e.scaleType!==t.scaleType)switch(e.scaleType){case`quantile`:{let{attribute:e}=this.getScalePercentile();this.attribute=e,this.domain=[0,99];break}case`ordinal`:{let{attribute:e,domain:t}=this.getScaleOrdinal();this.attribute=e,this.domain=[0,t.length-1];break}default:this.attribute=this.input,this.domain=null}return(e.scaleType!==t.scaleType||e.lowerPercentile!==t.lowerPercentile||e.upperPercentile!==t.upperPercentile)&&(this.cutoff=this.getCutoff(e)),this.props=e,this}};function is(e,t=100){let n=Array.from(e).filter(Number.isFinite).sort(os),r=0,i=Math.max(1,t),a=Array(i-1);for(;++r<i;)a[r-1]=ss(n,r/i);return{attribute:{value:e.map(e=>Number.isFinite(e)?function(e,t){let n=0,r=e.length;for(;n<r;){let i=n+r>>>1;e[i]>t?r=i:n=i+1}return n}(a,e):NaN),type:`float32`,size:1},domain:a}}function as(e,t){let n=function(e){if(!(e instanceof M))return e;if(e.format!==`float32`&&e.format!==`float32x2`)throw Error(`Aggregation results require float32 values or float32x2 bin IDs`);let t=D(e);if(!(t.buffer instanceof p))throw Error(`Aggregation results require a concrete Buffer`);return{buffer:t.buffer,type:`float32`,size:e.format===`float32`?1:2,offset:t.byteOffset,stride:t.byteStride}}(e),r=(n.stride??4)/4,i=(n.offset??0)/4,a=n.value;if(!a){if(n.buffer?.device.type===`webgpu`)throw Error(`GPU aggregation percentile and ordinal scales require GPU scale operations`);let e=n.buffer?.readSyncWebGL(0,t?(i+(t-1)*r+1)*4:0);e&&(a=new Float32Array(e.buffer),n.value=a)}if(r===1)return a.subarray(i,i+t);let o=new Float32Array(t);for(let e=0;e<t;e++)o[e]=a[e*r+i];return o}function os(e,t){return e-t}function ss(e,t){let n=e.length;if(t<=0||n<2)return e[0];if(t>=1)return e[n-1];let r=(n-1)*t,i=Math.floor(r),a=e[i];return a+(e[i+1]-a)*(r-i)}var cs=new E({format:`float32x3`,value:new Float32Array(3)}),ls=new E({format:`float32x2`,value:new Float32Array(2)}),us=class extends T{getNumInstances(){return this.props.positions&&!Number.isFinite(this.props.numInstances)?this.props.positions.length:super.getNumInstances()}getGPUColumnExtensionBindings(){let{positions:e,weights:t,aggregator:n,extensions:r,extensionAttributes:i}=this.props;if(n||this.state.aggregatorType!==`webgpu`||e?.format!==`float32x3`)throw Error(`GPU column extensions require native compute and float32x3 positions`);let a=this.getAggregationChannelCount()===1?[`counts`]:[`colorWeights`,`elevationWeights`],o={positions:e,positions64Low:cs},s=(t,n,r)=>{if(n?.format!==r||n.length!==e.length||!(D(n).buffer.usage&p.VERTEX))throw Error(`Invalid GPU column for ${t}: expected ${r}, one value per position and VERTEX usage`);o[t]=n};s(`positions`,e,`float32x3`);for(let[e,n]of a.entries())s(n,t?.[e],`float32`);for(let e of r)switch(e.constructor.extensionName){case`ClipExtension`:break;case`BrushingExtension`:{let{brushingTarget:e}=this.props;if(e===`source`)o.brushingTargets=ls;else if(e===`custom`)s(`brushingTargets`,i?.brushingTargets,`float32x2`);else throw Error(`GPU column brushing requires a source or custom target`);break}case`DataFilterExtension`:{let{filterSize:t,categorySize:n,fp64:r,countItems:a}=e.opts;if(!t||n||r||a)throw Error(`GPU column filtering requires numeric DataFilter without fp64 or item counting`);s(`filterValues`,i?.filterValues,t===1?`float32`:`float32x${t}`);break}default:throw Error(`Unsupported extension for GPU aggregation columns`)}return o}_updateAttributes(){if(!this.props.positions){super._updateAttributes();return}let{positions:e,weights:t,aggregator:n,extensions:r}=this.props;if(n?.requiresProjectedPositions&&this.state.preproject)throw Error(`GPU aggregation positions must use the custom view coordinate system`);if(!n&&this.state.aggregatorType!==`webgpu`||!t)throw Error(`GPU columns require a compatible aggregator and weights`);if(r.length&&this.getGPUColumnExtensionBindings(),this.getNumInstances()>e.length||t.length!==this.getAggregationChannelCount()||t.some(t=>t.length!==e.length))throw Error(`GPU aggregation weights must match the channels and position length`);this.state.aggregator.setProps({positions:e,weights:t,pointCount:this.getNumInstances()}),this.state.aggregator.update()}get isLoaded(){return super.isLoaded&&this.state?.aggregator?.isLoaded!==!1}getAggregationChannelCount(){return 1}getAggregationShaders(e=this.props.extensions){let t=super.getShaders({modules:[f]},e);return{...t,plugins:t.plugins?.filter(e=>!this.context.defaultShaderPlugins.includes(e))}}getComputeAggregatorOptions(){return{shaders:this.getAggregationShaders(),requestRedraw:()=>this.getCurrentLayer()?.setNeedsRedraw(),bindAttributes:e=>{let t=this.getCurrentLayer();if(t.props.positions){let n=t.getGPUColumnExtensionBindings(),r=Object.entries(n).map(([e,t])=>({name:e,stepMode:`instance`,byteStride:t instanceof E?t.value.byteLength:D(t).byteStride,attributes:[{attribute:e,format:t.format,byteOffset:0}]}));e.setGPUAttributes(n,r);return}let n=t.getAttributeManager();e.setGPUAttributes(n.getGPUVectors(),n.getBufferLayouts().map(e=>({...e,stepMode:`instance`})))}}}needsAggregationScaleValues(e=this.props){return e.colorScaleType===`quantile`||e.colorScaleType===`ordinal`||e.elevationScaleType===`quantile`||e.lowerPercentile>0||e.upperPercentile<100||e.elevationLowerPercentile>0||e.elevationUpperPercentile<100}needsAggregationMetadata(e,t){return!e.colorDomain||!e.elevationDomain||!!(e._subLayerProps?.cells?.pickable??e.pickable)||e.onSetColorDomain!==t||e.onSetElevationDomain!==t||this.needsAggregationScaleValues(e)}prepareRawAggregationScales(){let e=this.state.aggregator;this.state.colors=new K(e.getResult(0),e.binCount),this.state.elevations=new K(e.getResult(1),e.binCount)}retainAggregationLayer(e,t){let n=this.state.aggregator,r=[n.getResultValues?.(0),n.getResultValues?.(1)];for(let e of this.state.retainedAggregationBuffers||[])e.destroy();this.state.retainedAggregationBuffers=void 0,this.state.aggregatorType===`webgpu`?this.state.retainedAggregationFrame={layer:e,range:t,values:r,binCount:n.binCount}:this.state.retainedAggregationFrame=void 0,this.state.retainedAggregationLayer=void 0}getRetainedAggregationLayer(){if(this.state.retainedAggregationLayer)return this.state.retainedAggregationLayer??null;let e=this.state.retainedAggregationFrame;if(!e)return null;let{layer:t,range:n,values:r,binCount:i}=e;if(!r[0]||!r[1])return null;let a=new Float32Array(i*2),o=n[0][1]-n[0][0];for(let e=0;e<i;e++)a[e*2]=n[0][0]+e%o,a[e*2+1]=n[1][0]+Math.floor(e/o);let s={...t.props.data.attributes,getBin:{value:a,size:2}};for(let[e,t]of[`getColorValue`,`getElevationValue`].entries())s[t]?.value||(s[t]={value:r[e],size:1});return this.state.retainedAggregationLayer=t.clone({data:{length:i,attributes:s},updateTriggers:{...t.props.updateTriggers,getBin:[s.getBin],getColorValue:[s.getColorValue],getElevationValue:[s.getElevationValue]}}),this.state.retainedAggregationLayer??null}retainGPUAggregationLayer(){let e=this.state.retainedAggregationFrame;if(!e||e.values[0]||this.state.retainedAggregationLayer)return;let t=e.layer.props.data.attributes,n=new Map,r=this.context.device.createCommandEncoder(),i={...t};for(let[e,a]of Object.entries(t)){if(!(a instanceof M))continue;let t=D(a);if(!(t.buffer instanceof p))throw Error(`Aggregation requires concrete buffers`);let o=n.get(t.buffer);o||(o=this.context.device.createBuffer({byteLength:t.buffer.byteLength,usage:p.COPY_DST|p.VERTEX|p.STORAGE}),r.copyBufferToBuffer({sourceBuffer:t.buffer,destinationBuffer:o,size:t.buffer.byteLength}),n.set(t.buffer,o)),i[e]=new M({type:`buffer`,name:a.name,format:a.format,length:a.length,byteOffset:t.byteOffset,byteStride:t.byteStride,buffer:o,ownsBuffer:!1})}this.context.device.submit(r.finish()),this.state.retainedAggregationBuffers=[...n.values()],this.state.retainedAggregationLayer=e.layer.clone({data:{length:e.binCount,attributes:i},updateTriggers:{...e.layer.props.updateTriggers,getBin:[i.getBin],getColorValue:[i.getColorValue],getElevationValue:[i.getElevationValue]}})}setShaderModuleProps(e){if(e.clip&&this.state?.aggregatorType===`webgpu`&&this.state.aggregatorViewport&&!this.state.clipByInstance&&!(this.state.aggregatorViewport instanceof ae)&&!P.isCustomProjection(this.state.aggregatorViewport)){let t=this.props.clipBounds;if(t){let n=this.state.aggregatorViewport,r=this.projectPosition([t[0],t[1],0],{viewport:n}),i=this.projectPosition([t[2],t[3],0],{viewport:n}),a=this.internalState.sourceCrs,o=(typeof this.props.coordinateSystem!=`string`||![`cartesian`,`meter-offsets`,`lnglat-offsets`].includes(this.props.coordinateSystem))&&a?.coordinateFrame===`geographic`&&a.axis.startsWith(`en`)&&a.xUnit.degreesPerUnit===1&&a.yUnit.degreesPerUnit===1;t[0]-t[2]>180&&n.isGeospatial&&o&&(i[0]+=512),e={...e,clip:{...e.clip,bounds:[Math.min(r[0],i[0]),Math.min(r[1],i[1]),Math.max(r[0],i[0]),Math.max(r[1],i[1])]}}}}super.setShaderModuleProps(e),this.state?.aggregator&&!(this.state.aggregator instanceof y)&&this.state.aggregator.setProps({shaderModuleProps:e})}get isDrawable(){return!0}initializeState(){}getAggregationOriginCommon(e){if(e.isGeospatial&&!(e instanceof ae)&&!P.isCustomProjection(e)){let{commonOrigin:t}=P.getUniforms({viewport:e,modelMatrix:this.props.modelMatrix,coordinateSystem:this.props.coordinateSystem,coordinateOrigin:this.props.coordinateOrigin,sourceCrs:this.internalState.sourceCrs});return[t[0],t[1]]}return[Math.fround(e.center[0]),Math.fround(e.center[1])]}projectPositionFromAttribute(e,t=this.context.viewport){let n=this.getCurrentLayer();return n.projectPosition(e,n.state.preproject?{viewport:t,autoOffset:!1,sourceCrs:n.internalState.packedCrs,coordinateOrigin:[0,0,0],modelMatrix:null}:{viewport:t,autoOffset:!1})}getBinBounds(){let e=this.getBounds(),{viewport:t}=this.context;return!e||P.isCustomProjection(t)||!t.isGeospatial||!this.hasLocalPositions()?e:this.getLngLatBounds(e,t)}getBounds(){let{viewport:e}=this.context,t=this.state?.preproject;return!this.props.dataBounds&&t?super.getBounds():t||P.isCustomProjection(e)?this.state?.packedBounds??null:this.props.dataBounds||super.getBounds()}updatePackedBounds(){let{dataBounds:e}=this.props,t=e||(this.state.preproject?null:super.getBounds());this.setState({packedBounds:t?this.packBounds(t):null})}packBounds(e){let{modelMatrix:t,coordinateOrigin:n}=this.props,{preproject:r}=this.state,i=[[,,,].fill(1/0),[,,,].fill(-1/0)];for(let a=0;a<8;a++){let o=[0,1,2].map(t=>e[a>>t&1][t]??0);o.push(1),t&&C(o,o,t);for(let e=0;e<3;e++)o[e]+=n[e];let s=r?r(o):o;for(let e=0;e<3;e++){let t=s[e];i[0][e]=Math.min(i[0][e],t),i[1][e]=Math.max(i[1][e],t)}}return i}hasLocalPositions(){let{coordinateSystem:e,coordinateOrigin:t,modelMatrix:n}=this.props;return!!this.state.preproject||[`cartesian`,`meter-offsets`,`lnglat-offsets`].includes(e)||!!n||t.some(e=>e!==0)}getLngLatBounds(e,t){let n=[[,,,].fill(1/0),[,,,].fill(-1/0)];for(let r=0;r<8;r++){let i=[0,1,2].map(t=>e[r>>t&1][t]??0),a=t.unprojectPosition(this.projectPositionFromAttribute(i,t));for(let e=0;e<3;e++){let t=a[e]??0;n[0][e]=Math.min(n[0][e],t),n[1][e]=Math.max(n[1][e],t)}}return n}updateState(e){let t=e.props;if(t.colorDomain&&t.elevationDomain&&!this.needsAggregationScaleValues(t)||this.retainGPUAggregationLayer(),this.props.aggregator?.supportsExtensions===!1&&this.props.extensions.length)throw Error(`The supplied aggregator does not support shader extensions`);if(super.updateState(e),(this.internalState.preprojectionChanged||t.dataBounds!==e.oldProps.dataBounds||t.positions!==e.oldProps.positions||t.modelMatrix!==e.oldProps.modelMatrix||t.coordinateOrigin!==e.oldProps.coordinateOrigin)&&this.updatePackedBounds(),this.props.weights&&!this.props.positions)throw Error(`GPU aggregation weights require positions`);e.props.positions===e.oldProps.positions&&e.props.weights===e.oldProps.weights&&w(e.props.extensionAttributes,e.oldProps.extensionAttributes,1)&&e.props.numInstances===e.oldProps.numInstances||(this.state.aggregator?.setNeedsUpdate(),e.props.positions||this.getAttributeManager()?.invalidateAll());let n=this.props.aggregator?`custom`:this.getAggregatorType();if(e.changeFlags.extensionsChanged||this.state.aggregatorType!==n||e.props.aggregator!==e.oldProps.aggregator){let e=this.props.aggregator||this.createAggregator(n);return e===this.state.aggregator?e.setNeedsUpdate():(this.state.aggregator?.destroy(),e.initialize?.(this.context.device)),e.setShaderContext?.({shaders:this.getAggregationShaders(),getAttributeBindings:()=>{let e=this.getCurrentLayer().getAttributeManager();return{attributes:e.getGPUVectors(),bufferLayouts:e.getBufferLayouts().map(e=>({...e,stepMode:`instance`}))}}}),e.setProps({onError:e=>this.getCurrentLayer()?.raiseError(e,`aggregation`),onNeedsRedraw:()=>this.getCurrentLayer()?.setNeedsRedraw(),attributes:this.getAttributeManager()?.attributes,positions:this.props.positions,weights:this.props.weights}),this.setState({aggregator:e,aggregatorType:n}),!0}if(this.state.aggregator&&!(this.state.aggregator instanceof y))for(let t of e.props.extensions){let{defaultProps:n}=t.constructor;if(Object.entries(n).some(([t,n])=>n&&typeof n==`object`&&`type`in n&&(n.type===`accessor`||n.type===`function`)?!1:!w(e.props[t],e.oldProps[t],2))){this.state.aggregator.setNeedsUpdate();break}}return P.isCustomProjection(this.context.viewport)&&(this.props.positions||!this.state.preproject)&&(!w(e.props.modelMatrix,e.oldProps.modelMatrix,1)||!w(e.props.coordinateOrigin,e.oldProps.coordinateOrigin,1)||this.props.positions&&e.changeFlags.projectionChanged)&&this.onAttributeChange(`positions`),!1}finalizeState(e){super.finalizeState(e),this.state.aggregator?.destroy();for(let e of this.state.retainedAggregationBuffers||[])e.destroy()}selectAggregatorForAttributes(e){}updateAttributes(e){e.positions&&!this.props.dataBounds&&this.updatePackedBounds(),this.selectAggregatorForAttributes(e);let{aggregator:t}=this.state;t.setProps({attributes:e,positions:null,weights:null});for(let n in e)if(this.onAttributeChange(n),!(t instanceof y)){let{accessor:r}=e[n].settings,i=Array.isArray(r)?r:[r];this.props.extensions.some(e=>{let{defaultProps:t}=e.constructor;return i.some(e=>typeof e==`string`&&e in t)})&&t.setNeedsUpdate()}t.update()}draw({shaderModuleProps:e}){e.project&&!e.project.sizeScale&&(e={...e,project:{...e.project,sizeScaleTransform:this.context.viewport.sizeScaleTransform,sizeScale:this.context.layerManager.projectionScaleResources.get(this.context.viewport)}});let{aggregator:t}=this.state;P.isCustomProjection(this.context.viewport)&&this.state.preproject&&!this.props.positions&&e.project&&(e={...e,project:{...e.project,coordinateSystem:`cartesian`,coordinateOrigin:[0,0,0],modelMatrix:null,autoWrapLongitude:!1}}),t.setProps({shaderModuleProps:e}),t.preDraw()}_getAttributeManager(){return new te(this.context.device,{id:this.props.id,stats:this.context.stats})}};us.layerName=`AggregationLayer`,us.defaultProps={aggregator:{type:`object`,value:null,optional:!0},positions:{type:`object`,value:null,optional:!0},weights:{type:`array`,value:null,optional:!0,compare:1},extensionAttributes:{type:`object`,value:null,optional:!0,compare:1},dataBounds:{type:`array`,value:null,optional:!0,compare:2}};var ds={name:`binOptions`,vs:`layout(std140) uniform binOptionsUniforms {
  vec2 hexOriginCommon;
  float radiusCommon;
} binOptions;
`,source:`struct BinOptionsUniforms {hexOriginCommon: vec2f, radiusCommon: f32,};
  @group(0) @binding(auto) var<uniform> binOptions: BinOptionsUniforms;`,uniformTypes:{hexOriginCommon:`vec2<f32>`,radiusCommon:`f32`}},q=class extends ua{constructor(e,t={}){super(e,{...t,channelNames:[`colorWeights`,`elevationWeights`],binOptions:ds,binning:`fn getBin(position: vec3f, low: vec3f) -> BinAssignment {
        let positionCommon = project_position_vec3_f64(position, low);
        var p = positionCommon.xy / (binOptions.radiusCommon * vec2f(1.7320508075688772, 1.5));
        var j = floor(p.y + 0.5);
        let parity = f32(i32(j) & 1);
        p.x -= parity * 0.5;
        var i = floor(p.x + 0.5);
        let d1 = p - vec2f(i, j);
        if (abs(d1.y) * 3.0 > 1.0) {
          let v2 = vec2f(select(-0.5, 0.5, d1.x >= 0.0), select(-1.0, 1.0, d1.y >= 0.0));
          let d2 = d1 - v2;
          if (dot(d1, d1) > dot(d2, d2)) {
            i += v2.x + parity - 0.5;
            j += v2.y;
          }
        }
        return BinAssignment(vec2i(i32(i), i32(j)), true);
      }`})}};function ec({dataBounds:e,getBinId:t,padding:n=0}){let r=[e[0],e[1],[e[0][0],e[1][1]],[e[1][0],e[0][1]]].map(e=>t(e)),i=Math.min(...r.map(e=>e[0]))-n,a=Math.min(...r.map(e=>e[1]))-n,o=Math.max(...r.map(e=>e[0]))+n+1,s=Math.max(...r.map(e=>e[1]))+n+1;return[[i,o],[a,s]]}var tc=class extends j{constructor(e,t){super({crs:e.crs,position:[...e.unprojectFlat(t),0],distanceScales:e.distanceScales,zoom:12}),this.sourceProjectionMode=e.projectionMode}get projectionMode(){return this.sourceProjectionMode}_getCenter(e,t){let[n,r]=this.projectFlat(t);return[n,r,(t[2]||0)*this.distanceScales.unitsPerWorldUnit[2]]}projectFlat(e){return[e[0]*this.distanceScales.unitsPerWorldUnit[0],e[1]*this.distanceScales.unitsPerWorldUnit[1]]}unprojectFlat(e){return[e[0]/this.distanceScales.unitsPerWorldUnit[0],e[1]/this.distanceScales.unitsPerWorldUnit[1]]}},J=[0,0,0,255],nc={positions:{attribute:`instancePositions`,accessor:`getPosition`,arrowAccessor:!0,semantic:`position`,allowPackedXY:!0,size:3},elevations:{attribute:`instanceElevations`,accessor:`getElevation`,arrowAccessor:!0,semantic:`scalar`,size:1,defaultValue:1e3},fillColors:{attribute:`instanceFillColors`,accessor:`getFillColor`,arrowAccessor:!0,semantic:`color`,defaultColor:J,size:4},lineColors:{attribute:`instanceLineColors`,accessor:`getLineColor`,arrowAccessor:!0,semantic:`color`,defaultColor:J,size:4},lineWidths:{attribute:`instanceStrokeWidths`,accessor:`getLineWidth`,arrowAccessor:!0,semantic:`scalar`,size:1,defaultValue:1}};function rc(e){return Object.keys(O(e,nc)).length>0}var ic=class extends sr{constructor(e){super(e,nc,`Column`)}},ac=class extends U{constructor(e){let{indices:t,attributes:n}=function(e){let{radius:t,height:n=1,nradial:r=10}=e,{vertices:i}=e;i&&(W.assert(i.length>=r),i=i.flatMap(e=>[e[0],e[1]]),ta(i,`counter-clockwise`));let a=n>0,o=r+1,s=a?o*3+1:r,c=Math.PI*2/r,l=new Uint16Array(a?r*3*2:0),u=new Float32Array(s*3),d=new Float32Array(s*3),f=0;if(a){for(let e=0;e<o;e++){let a=e*c,o=e%r,s=Math.sin(a),l=Math.cos(a);for(let e=0;e<2;e++)u[f+0]=i?i[o*2]:l*t,u[f+1]=i?i[o*2+1]:s*t,u[f+2]=(.5-e)*n,d[f+0]=i?i[o*2]:l,d[f+1]=i?i[o*2+1]:s,f+=3}u[f+0]=u[f-3],u[f+1]=u[f-2],u[f+2]=u[f-1],f+=3}for(let e=+!a;e<o;e++){let a=Math.floor(e/2)*Math.sign(.5-e%2),o=a*c,s=(a+r)%r,l=Math.sin(o),O=Math.cos(o);u[f+0]=i?i[s*2]:O*t,u[f+1]=i?i[s*2+1]:l*t,u[f+2]=n/2,d[f+2]=1,f+=3}if(a){let e=0;for(let t=0;t<r;t++)l[e++]=t*2+0,l[e++]=t*2+2,l[e++]=t*2+0,l[e++]=t*2+1,l[e++]=t*2+1,l[e++]=t*2+3}return{indices:l,attributes:{POSITION:{size:3,value:u},NORMAL:{size:3,value:d}}}}(e);super({...e,topology:`line-list`,indices:t,attributes:n})}},oc=`layout(std140) uniform columnUniforms {
  float radius;
  float angle;
  vec2 offset;
  bool extruded;
  bool stroked;
  bool isStroke;
  float coverage;
  float elevationScale;
  float edgeDistance;
  float widthScale;
  float widthMinPixels;
  float widthMaxPixels;
  highp int radiusUnits;
  highp int widthUnits;
  highp uint rowIndexOffset;
} column;
`,sc={name:`column`,source:`struct ColumnUniforms {
  radius: f32,
  angle: f32,
  offset: vec2<f32>,
  extruded: i32,
  stroked: i32,
  isStroke: i32,
  coverage: f32,
  elevationScale: f32,
  edgeDistance: f32,
  widthScale: f32,
  widthMinPixels: f32,
  widthMaxPixels: f32,
  radiusUnits: i32,
  widthUnits: i32,
  rowIndexOffset: u32,
};

@group(0) @binding(auto) var<uniform> column: ColumnUniforms;
`,vs:oc,fs:oc,uniformTypes:{radius:`f32`,angle:`f32`,offset:`vec2<f32>`,extruded:`i32`,stroked:`i32`,isStroke:`i32`,coverage:`f32`,elevationScale:`f32`,edgeDistance:`f32`,widthScale:`f32`,widthMinPixels:`f32`,widthMaxPixels:`f32`,radiusUnits:`i32`,widthUnits:`i32`,rowIndexOffset:`u32`}},cc=`struct Attributes {
  @builtin(instance_index) instanceIndex: u32,
  @location(0) positions: vec3<f32>,
  @location(1) normals: vec3<f32>,
  @location(2) instancePositions: vec3<f32>,
  @location(3) instancePositions64Low: vec3<f32>,
  @location(4) instanceElevations: f32,
  @location(5) instanceFillColors: vec4<f32>,
  @location(6) instanceLineColors: vec4<f32>,
  @location(7) instanceStrokeWidths: f32,
};

fn getRotationMatrix(angle: f32) -> mat2x2<f32> {
  let s = sin(angle);
  let c = cos(angle);
  return mat2x2<f32>(
    vec2<f32>(c, s),
    vec2<f32>(-s, c)
  );
}

fn getOffset(
  positions: vec3<f32>,
  strokeOffsetRatio: f32,
  dotRadius: f32,
  rotationMatrix: mat2x2<f32>
) -> vec3<f32> {
  var offset = (rotationMatrix * positions.xy * strokeOffsetRatio + column.offset) * dotRadius;
  if (column.radiusUnits == UNIT_METERS) {
    offset = project_size_vec2(offset);
  } else if (column.radiusUnits == UNIT_PIXELS) {
    offset = project_pixel_size_vec2(offset);
  }
  return vec3<f32>(offset, 0.0);
}
`,lc=`  // Color filters may discard, but must not alter the picking payload.
  DECKGL_FILTER_COLOR(&fragColor, fragmentGeometry);

  if (picking.isActive > 0.5) {
    if (!picking_isColorValid(varyings.pickingColor)) {
      discard;
    }
    return picking_getFragmentOutput(varyings.pickingColor, varyings.position);
  }

  if (picking.isHighlightActive > 0.5) {
    let highlightedObjectColor = picking_normalizeColor(picking.highlightedObjectColor);
    if (picking_isColorZero(abs(varyings.pickingColor - highlightedObjectColor))) {
      let highlightAlpha = picking.highlightColor.a;
      let blendedAlpha = highlightAlpha + fragColor.a * (1.0 - highlightAlpha);
      if (blendedAlpha > 0.0) {
        let highlightRatio = highlightAlpha / blendedAlpha;
        fragColor = vec4<f32>(
          mix(fragColor.rgb, picking.highlightColor.rgb, highlightRatio),
          blendedAlpha
        );
      } else {
        fragColor = vec4<f32>(fragColor.rgb, 0.0);
      }
    }
  }

  return deckgl_premultiplied_alpha(fragColor);
`,uc=`${cc}

struct Varyings {
  @builtin(position) position: vec4<f32>,
  @location(0) color: vec4<f32>,
  @location(1) pickingColor: vec3<f32>,
};

@vertex
fn vertexMain(attributes: Attributes) -> Varyings {
  var varyings: Varyings;

  geometry.worldPosition = attributes.instancePositions;
  geometry.pickingColor = picking_getPickingColorFromIndex(attributes.instanceIndex + column.rowIndexOffset);
  varyings.pickingColor = geometry.pickingColor;

  let isStroke = column.isStroke != 0;
  let baseColor = select(attributes.instanceFillColors, attributes.instanceLineColors, isStroke);
  let rotationMatrix = getRotationMatrix(column.angle);

  var elevation = 0.0;
  var strokeOffsetRatio = 1.0;

  if (column.extruded != 0) {
    elevation =
      attributes.instanceElevations * (attributes.positions.z + 1.0) / 2.0 * column.elevationScale;
  } else if (column.stroked != 0) {
    let widthPixels = clamp(
      project_unit_size_to_pixel(attributes.instanceStrokeWidths * column.widthScale, column.widthUnits),
      column.widthMinPixels,
      column.widthMaxPixels
    ) / 2.0;
    let halfOffset =
      project_pixel_size_float(widthPixels) /
      project_size_float(column.edgeDistance * column.coverage * column.radius);
    if (isStroke) {
      strokeOffsetRatio -= sign(attributes.positions.z) * halfOffset;
    } else {
      strokeOffsetRatio -= halfOffset;
    }
  }

  let shouldRender = select(0.0, 1.0, baseColor.a > 0.0 && attributes.instanceElevations >= 0.0);
  let dotRadius = column.radius * column.coverage * shouldRender;
  let centroidPosition =
    vec3<f32>(
      attributes.instancePositions.xy,
      attributes.instancePositions.z + elevation
    );
  var offset = getOffset(attributes.positions, strokeOffsetRatio, dotRadius, rotationMatrix);
  DECKGL_FILTER_SIZE(&offset, geometry);
  let projected = project_position_to_clipspace_and_commonspace(
    centroidPosition,
    attributes.instancePositions64Low,
    offset
  );

  geometry.position = projected.commonPosition;
  geometry.normal = project_normal(vec3<f32>(rotationMatrix * attributes.normals.xy, attributes.normals.z));

  let lightColor = lighting_getLightColor2(
    baseColor.rgb,
    project.cameraPosition,
    geometry.position.xyz,
    geometry.normal
  );

  varyings.position = projected.clipPosition;
  varyings.color = vec4<f32>(
    select(baseColor.rgb, lightColor, column.extruded != 0 && !isStroke),
    baseColor.a * layer.opacity
  );

  DECKGL_FILTER_GL_POSITION(&varyings.position, geometry);

  return varyings;
}

@fragment
fn fragmentMain(varyings: Varyings) -> @location(0) vec4<f32> {
  geometry.uv = vec2<f32>(0.0);
  fragmentGeometry.uv = geometry.uv;
  var fragColor = varyings.color;

${lc}}
`,dc=`${cc}

struct Varyings {
  @builtin(position) position: vec4<f32>,
  @location(0) color: vec4<f32>,
  @location(1) cameraPosition: vec3<f32>,
  @location(2) positionCommonspace: vec4<f32>,
  @location(3) pickingColor: vec3<f32>,
};

@vertex
fn vertexMain(attributes: Attributes) -> Varyings {
  var varyings: Varyings;

  geometry.worldPosition = attributes.instancePositions;
  geometry.pickingColor = picking_getPickingColorFromIndex(attributes.instanceIndex + column.rowIndexOffset);
  varyings.pickingColor = geometry.pickingColor;

  let isStroke = column.isStroke != 0;
  let baseColor = select(attributes.instanceFillColors, attributes.instanceLineColors, isStroke);
  let rotationMatrix = getRotationMatrix(column.angle);

  var elevation = 0.0;
  var strokeOffsetRatio = 1.0;

  if (column.extruded != 0) {
    elevation =
      attributes.instanceElevations * (attributes.positions.z + 1.0) / 2.0 * column.elevationScale;
  } else if (column.stroked != 0) {
    let widthPixels = clamp(
      project_unit_size_to_pixel(attributes.instanceStrokeWidths * column.widthScale, column.widthUnits),
      column.widthMinPixels,
      column.widthMaxPixels
    ) / 2.0;
    let halfOffset =
      project_pixel_size_float(widthPixels) /
      project_size_float(column.edgeDistance * column.coverage * column.radius);
    if (isStroke) {
      strokeOffsetRatio -= sign(attributes.positions.z) * halfOffset;
    } else {
      strokeOffsetRatio -= halfOffset;
    }
  }

  let shouldRender = select(0.0, 1.0, baseColor.a > 0.0 && attributes.instanceElevations >= 0.0);
  let dotRadius = column.radius * column.coverage * shouldRender;
  let centroidPosition =
    vec3<f32>(
      attributes.instancePositions.xy,
      attributes.instancePositions.z + elevation
    );
  var offset = getOffset(attributes.positions, strokeOffsetRatio, dotRadius, rotationMatrix);
  DECKGL_FILTER_SIZE(&offset, geometry);
  let projected = project_position_to_clipspace_and_commonspace(
    centroidPosition,
    attributes.instancePositions64Low,
    offset
  );

  geometry.position = projected.commonPosition;
  geometry.normal = project_normal(vec3<f32>(rotationMatrix * attributes.normals.xy, attributes.normals.z));

  varyings.position = projected.clipPosition;
  varyings.color = vec4<f32>(baseColor.rgb, baseColor.a * layer.opacity);
  varyings.cameraPosition = project.cameraPosition;
  varyings.positionCommonspace = projected.commonPosition;

  DECKGL_FILTER_GL_POSITION(&varyings.position, geometry);

  return varyings;
}

@fragment
fn fragmentMain(varyings: Varyings) -> @location(0) vec4<f32> {
  geometry.uv = vec2<f32>(0.0);
  fragmentGeometry.uv = geometry.uv;

  var fragColor = varyings.color;
  if (column.extruded != 0 && column.isStroke == 0) {
    // WebGPU's screen-space Y axis reverses the derivative orientation used by GLSL flat shading.
    let normal = normalize(cross(dpdy(varyings.positionCommonspace.xyz), dpdx(varyings.positionCommonspace.xyz)));
    fragColor = vec4<f32>(
      lighting_getLightColor2(
        varyings.color.rgb,
        varyings.cameraPosition,
        varyings.positionCommonspace.xyz,
        normal
      ),
      varyings.color.a
    );
  }

${lc}}
`,el=`#version 300 es
#define SHADER_NAME column-layer-vertex-shader
in vec3 positions;
in vec3 normals;
in vec3 instancePositions;
in float instanceElevations;
in vec3 instancePositions64Low;
in vec4 instanceFillColors;
in vec4 instanceLineColors;
in float instanceStrokeWidths;
out vec4 vColor;
#ifdef FLAT_SHADING
out vec3 cameraPosition;
out vec4 position_commonspace;
#endif
void main(void) {
geometry.worldPosition = instancePositions;
vec4 color = column.isStroke ? instanceLineColors : instanceFillColors;
mat2 rotationMatrix = mat2(cos(column.angle), sin(column.angle), -sin(column.angle), cos(column.angle));
float elevation = 0.0;
float strokeOffsetRatio = 1.0;
if (column.extruded) {
elevation = instanceElevations * (positions.z + 1.0) / 2.0 * column.elevationScale;
} else if (column.stroked) {
float widthPixels = clamp(
project_size_to_pixel(instanceStrokeWidths * column.widthScale, column.widthUnits),
column.widthMinPixels, column.widthMaxPixels) / 2.0;
float halfOffset = project_pixel_size(widthPixels) / project_size(column.edgeDistance * column.coverage * column.radius);
if (column.isStroke) {
strokeOffsetRatio -= sign(positions.z) * halfOffset;
} else {
strokeOffsetRatio -= halfOffset;
}
}
float shouldRender = float(color.a > 0.0 && instanceElevations >= 0.0);
float dotRadius = column.radius * column.coverage * shouldRender;
geometry.pickingColor = picking_getPickingColorFromIndex(uint(gl_InstanceID) + column.rowIndexOffset);
vec3 centroidPosition = vec3(instancePositions.xy, instancePositions.z + elevation);
vec3 centroidPosition64Low = instancePositions64Low;
vec2 offset = (rotationMatrix * positions.xy * strokeOffsetRatio + column.offset) * dotRadius;
if (column.radiusUnits == UNIT_METERS) {
offset = project_size(offset);
} else if (column.radiusUnits == UNIT_PIXELS) {
offset = project_pixel_size(offset);
}
vec3 pos = vec3(offset, 0.);
DECKGL_FILTER_SIZE(pos, geometry);
gl_Position = project_position_to_clipspace(centroidPosition, centroidPosition64Low, pos, geometry.position);
geometry.normal = project_normal(vec3(rotationMatrix * normals.xy, normals.z));
DECKGL_FILTER_GL_POSITION(gl_Position, geometry);
if (column.extruded && !column.isStroke) {
#ifdef FLAT_SHADING
cameraPosition = project.cameraPosition;
position_commonspace = geometry.position;
vColor = vec4(color.rgb, color.a * layer.opacity);
#else
vec3 lightColor = lighting_getLightColor(color.rgb, project.cameraPosition, geometry.position.xyz, geometry.normal);
vColor = vec4(lightColor, color.a * layer.opacity);
#endif
} else {
vColor = vec4(color.rgb, color.a * layer.opacity);
}
DECKGL_FILTER_COLOR(vColor, geometry);
}
`,tl=`#version 300 es
#define SHADER_NAME column-layer-fragment-shader
precision highp float;
out vec4 fragColor;
in vec4 vColor;
#ifdef FLAT_SHADING
in vec3 cameraPosition;
in vec4 position_commonspace;
#endif
void main(void) {
fragColor = vColor;
geometry.uv = vec2(0.);
#ifdef FLAT_SHADING
if (column.extruded && !column.isStroke && !bool(picking.isActive)) {
vec3 normal = normalize(cross(dFdx(position_commonspace.xyz), dFdy(position_commonspace.xyz)));
fragColor.rgb = lighting_getLightColor(vColor.rgb, cameraPosition, position_commonspace.xyz, normal);
}
#endif
DECKGL_FILTER_COLOR(fragColor, geometry);
}
`,nl=e=>e.position,rl={name:`geometry`,stepMode:`vertex`,byteStride:24,attributes:[{attribute:`positions`,format:`float32x3`,byteOffset:0},{attribute:`normals`,format:`float32x3`,byteOffset:12}]},il={positions:{type:`object`,value:null,optional:!0},elevations:{type:`object`,value:null,optional:!0},fillColors:{type:`object`,value:null,optional:!0},lineColors:{type:`object`,value:null,optional:!0},lineWidths:{type:`object`,value:null,optional:!0},diskResolution:{type:`number`,min:4,value:20},vertices:null,radius:{type:`number`,min:0,value:1e3},angle:{type:`number`,value:0},offset:{type:`array`,value:[0,0]},coverage:{type:`number`,min:0,max:1,value:1},elevationScale:{type:`number`,min:0,value:1},radiusUnits:`meters`,lineWidthUnits:`meters`,lineWidthScale:1,lineWidthMinPixels:0,lineWidthMaxPixels:2**53-1,extruded:!0,wireframe:!1,filled:!0,stroked:!1,flatShading:!1,getPosition:{type:`accessor`,arrow:!0,constantTypes:[`array`],value:nl},getFillColor:{type:`accessor`,arrow:!0,value:J},getLineColor:{type:`accessor`,arrow:!0,value:J},getLineWidth:{type:`accessor`,arrow:!0,value:1},getElevation:{type:`accessor`,arrow:!0,value:1e3},material:!0},al=class extends a{getBounds(){return this.state?.columns?this.state.columns.getBounds():super.getBounds()}_getAttributeManager(){return rc(this.props)?null:super._getAttributeManager()}getNumInstances(){return this.state?.columns&&!Number.isFinite(this.props.numInstances)?this.state.columns.length:super.getNumInstances()}get isLoaded(){return!this.state?.columns?.loading&&super.isLoaded}finalizeState(e){super.finalizeState(e),this.state.columns?.destroy(),this.state.geometries?.forEach(e=>e.destroy())}getShaders(){let e={},{flatShading:t}=this.props;return t&&(e.FLAT_SHADING=1),super.getShaders({vs:el,fs:tl,source:t?dc:uc,defines:e,modules:[f,c,t?ea:di,u,sc]})}initializeState(){if(rc(this.props)){if(this.props.extensions.length)throw Error(`Column Arrow columns do not support extensions`)}else this.getAttributeManager().addInstanced({instancePositions:{size:3,type:`float64`,fp64:this.use64bitPositions(),...this.usePositionTransforms(),transition:!0,accessor:`getPosition`},instanceElevations:{size:1,transition:!0,accessor:`getElevation`},instanceFillColors:{size:this.props.colorFormat.length,type:`unorm8`,transition:!0,accessor:`getFillColor`,semanticType:`color`,defaultValue:J},instanceLineColors:{size:this.props.colorFormat.length,type:`unorm8`,transition:!0,accessor:`getLineColor`,semanticType:`color`,defaultValue:J},instanceStrokeWidths:{size:1,accessor:`getLineWidth`,transition:!0}})}updateState(e){let t=rc(this.props),n=t!==!!this.state.columns;t?this.updateColumnState(e):(this.state.columns&&(this.state.columns.destroy(),this.state.columns=void 0,this.internalState.attributeManager=super._getAttributeManager(),this.initializeState()),super.updateState(e));let{props:r,oldProps:i,changeFlags:a}=e,o=n||a.extensionsChanged||r.flatShading!==i.flatShading;o&&(this.state.models?.forEach(e=>e.destroy()),this.state.geometries?.forEach(e=>e.destroy()),this.state.geometries=new Map,this.setState(this._getModels()),this.getAttributeManager()?.invalidateAll());let s=this.getNumInstances();this.state.fillModel.setInstanceCount(s),this.state.strokeModel.setInstanceCount(s),this.state.wireframeModel.setInstanceCount(s),(o||r.diskResolution!==i.diskResolution||r.vertices!==i.vertices||r.extruded!==i.extruded||r.stroked!==i.stroked)&&this._updateGeometry(r)}updateColumnState(e){if(this.props.extensions.length)throw Error(`Column Arrow columns do not support extensions`);this.state.columns||(this.internalState.attributeManager?.finalize(),this.internalState.attributeManager=null,this.state.columns=new ic(this.context.device)),this.state.columns.updateIfNeeded(e,{normalizedColors:this.usesNormalizedColors(),dataLoading:this.internalState.isAsyncPropLoading(`data`),changed:()=>{this.setState({}),this.setNeedsUpdate()},failed:e=>this.raiseError(e,`converting Arrow columns`),positionOptions:{transform:this.usePositionTransforms().transform?.bind(this),fp64:this.use64bitPositions(),requireRows:!this.props.positions&&this.props.getPosition===nl}})}getGeometry(e,t,n){let r=new ac({radius:1,height:n?2:0,vertices:t,nradial:e}),i=0;if(t)for(let n=0;n<e;n++){let r=t[n],a=Math.sqrt(r[0]*r[0]+r[1]*r[1]);i+=a/e}else i=1;return this.setState({edgeDistance:Math.cos(Math.PI/e)*i}),r}_getModels(){let e=this.getShaders(),t=[...this.state.columns?.getBufferLayouts()??this.getAttributeManager().getBufferLayouts(),rl],n=this.state.columns?V:i,r=new n(this.context.device,{...e,id:`${this.props.id}-fill`,bufferLayout:t,isInstanced:!0,inferDrawCount:this.state.columns?`instance`:`no`}),a=new n(this.context.device,{...e,id:`${this.props.id}-stroke`,bufferLayout:t,isInstanced:!0,inferDrawCount:this.state.columns?`instance`:`no`}),o=new n(this.context.device,{...e,id:`${this.props.id}-wireframe`,bufferLayout:t,isInstanced:!0,inferDrawCount:this.state.columns?`instance`:`no`});return{fillModel:r,strokeModel:a,wireframeModel:o,models:[o,r,a]}}_updateGeometry({diskResolution:e,vertices:t,extruded:n,stroked:r}){let i=this.getGeometry(e,t,n||r),a=i.attributes.POSITION,o=i.attributes.NORMAL;if(this._setFillGeometry(new U({topology:`triangle-strip`,attributes:{POSITION:a,NORMAL:o}})),!n&&r){let t=a.value.length/3;this._setStrokeGeometry(new U({topology:`triangle-strip`,vertexCount:t-e-1,attributes:{POSITION:a,NORMAL:o}}))}n&&this._setWireframeGeometry(i)}_setFillGeometry(e){let t=s(e,{attributes:[`POSITION`,`NORMAL`]}),n=this.state.fillModel;this.setModelGeometry(n,t)}_setStrokeGeometry(e){let t=s(e,{attributes:[`POSITION`,`NORMAL`]}),n=this.state.strokeModel;this.setModelGeometry(n,t)}_setWireframeGeometry(e){let t=s(e,{attributes:[`POSITION`,`NORMAL`]}),n=this.state.wireframeModel;this.setModelGeometry(n,t),n.setTopology(`line-list`)}setModelGeometry(e,t){if(!this.state.columns){e.setGeometry(t);return}let n=rr(this.context.device,t);e.setGeometry(n),this.state.geometries.get(e)?.destroy(),this.state.geometries.set(e,n)}drawModel(e,t){let n=t&&this.getModelDrawOptions(e,t);this.state.columns?this.state.columns.draw(e,this.context.renderPass,t=>e.shaderInputs.setProps({column:{rowIndexOffset:t}}),n,this.getNumInstances()):e.draw(this.context.renderPass,n)}draw(e){let{lineWidthUnits:t,lineWidthScale:n,lineWidthMinPixels:r,lineWidthMaxPixels:i,radiusUnits:a,elevationScale:s,extruded:c,filled:l,stroked:u,wireframe:d,offset:f,coverage:O,radius:P,angle:R}=this.props,S=this.state.fillModel,T=this.state.strokeModel,v=this.state.wireframeModel,{edgeDistance:U}=this.state,V={radius:P,angle:R/180*Math.PI,offset:f,extruded:c,stroked:u,coverage:O,elevationScale:s,edgeDistance:U,radiusUnits:o[a],widthUnits:o[t],widthScale:n,widthMinPixels:r,widthMaxPixels:i,rowIndexOffset:0};c&&d&&(v.shaderInputs.setProps({column:{...V,isStroke:!0}}),this.drawModel(v,e)),l&&(S.shaderInputs.setProps({column:{...V,isStroke:!1}}),this.drawModel(S,e)),!c&&u&&(T.shaderInputs.setProps({column:{...V,isStroke:!0}}),this.drawModel(T,e))}};al.layerName=`ColumnLayer`,al.defaultProps=il;var ol=`const HEXBIN_DISTANCE: vec2<f32> = vec2<f32>(1.7320508, 1.5);

struct Attributes {
  @builtin(instance_index) instanceIndex: u32,
  @location(0) positions: vec3<f32>,
  @location(1) normals: vec3<f32>,
  @location(2) instancePositions: vec2<f32>,
  @location(3) instanceColorValues: f32,
  @location(4) instanceElevationValues: f32,
};

struct Varyings {
  @builtin(position) position: vec4<f32>,
  @location(0) color: vec4<f32>,
  @location(1) pickingColor: vec3<f32>,
};

fn hexbinCentroid(binId: vec2<f32>, radius: f32) -> vec2<f32> {
  var adjustedBinId = binId;
  adjustedBinId.x += fract(adjustedBinId.y * 0.5);
  return adjustedBinId * HEXBIN_DISTANCE * radius;
}

fn interpolate(value: f32, domain: vec2<f32>, range: vec2<f32>) -> f32 {
  let ratio = clamp((value - domain.x) / (domain.y - domain.x), 0.0, 1.0);
  return mix(range.x, range.y, ratio);
}

fn sampleColorRange(value: f32, domain: vec2<f32>) -> vec4<f32> {
  let ratio = (value - domain.x) / (domain.y - domain.x);
  return textureSampleLevel(colorRange, colorRangeSampler, vec2<f32>(ratio, 0.5), 0.0);
}

@vertex
fn vertexMain(attributes: Attributes) -> Varyings {
  var output: Varyings;
  geometry.pickingColor = picking_getPickingColorFromIndex(attributes.instanceIndex);
  output.pickingColor = geometry.pickingColor;

  if (
    (bitcast<u32>(attributes.instanceColorValues) & 0x7fffffffu) > 0x7f800000u ||
    attributes.instanceColorValues < hexagon.colorDomain.z ||
    attributes.instanceColorValues > hexagon.colorDomain.w ||
    attributes.instanceElevationValues < hexagon.elevationDomain.z ||
    attributes.instanceElevationValues > hexagon.elevationDomain.w
  ) {
    output.position = vec4<f32>(0.0);
    output.color = vec4<f32>(0.0);
    return output;
  }

  var commonPosition =
    hexbinCentroid(attributes.instancePositions, column.radius) +
    (hexagon.originCommon - project.commonOrigin.xy);
  commonPosition += attributes.positions.xy * column.radius * column.coverage;
  geometry.position = vec4<f32>(commonPosition, 0.0, 1.0);
  geometry.normal = project_normal(attributes.normals);

  if (column.extruded != 0) {
    var elevation = interpolate(
      attributes.instanceElevationValues,
      hexagon.elevationDomain.xy,
      hexagon.elevationRange
    );
    elevation = project_size_float(elevation);
    geometry.position.z = (attributes.positions.z + 1.0) / 2.0 * elevation;
  }

  output.position = project_common_position_to_clipspace(geometry.position);
  var colorValue = sampleColorRange(attributes.instanceColorValues, hexagon.colorDomain.xy);
  if (column.extruded != 0) {
    colorValue = vec4<f32>(
      lighting_getLightColor2(
        colorValue.rgb,
        project.cameraPosition,
        geometry.position.xyz,
        geometry.normal
      ),
      colorValue.a
    );
  }
  output.color = vec4<f32>(colorValue.rgb, colorValue.a * layer.opacity);
  return output;
}

@fragment
fn fragmentMain(varyings: Varyings) -> @location(0) vec4<f32> {
  if (picking.isActive > 0.5) {
    if (!picking_isColorValid(varyings.pickingColor)) {
      discard;
    }
    return picking_getFragmentOutput(varyings.pickingColor, varyings.position);
  }

  var color = varyings.color;
  if (picking.isHighlightActive > 0.5) {
    let highlightedObjectColor = picking_normalizeColor(picking.highlightedObjectColor);
    if (picking_isColorZero(abs(varyings.pickingColor - highlightedObjectColor))) {
      let highLightAlpha = picking.highlightColor.a;
      let blendedAlpha = highLightAlpha + color.a * (1.0 - highLightAlpha);
      if (blendedAlpha > 0.0) {
        let highLightRatio = highLightAlpha / blendedAlpha;
        color = vec4<f32>(
          mix(color.rgb, picking.highlightColor.rgb, highLightRatio),
          blendedAlpha
        );
      } else {
        color = vec4<f32>(color.rgb, 0.0);
      }
    }
  }

  return deckgl_premultiplied_alpha(color);
}
`,sl=Math.PI/3,Y=2*Math.sin(sl),_=1.5,cl=Array.from({length:6},(e,t)=>{let n=t*sl;return[Math.sin(n),-Math.cos(n)]});function ll([e,t],n){let r=Math.round(t=t/n/_),i=Math.round(e=e/n/Y-(r&1)/2),a=t-r;if(Math.abs(a)*3>1){let n=e-i,o=i+(e<i?-1:1)/2,s=r+(t<r?-1:1),c=e-o,l=t-s;n*n+a*a>c*c+l*l&&(i=o+(r&1?1:-1)/2,r=s)}return[i,r]}var ul=`
const vec2 DIST = vec2(${Y}, ${_});

ivec2 pointToHexbin(vec2 p, float radius) {
  p /= radius * DIST;
  float pj = round(p.y);
  float pjm2 = mod(pj, 2.0);
  p.x -= pjm2 * 0.5;
  float pi = round(p.x);
  vec2 d1 = p - vec2(pi, pj);

  if (abs(d1.y) * 3. > 1.) {
    vec2 v2 = step(0.0, d1) - 0.5;
    v2.y *= 2.0;
    vec2 d2 = d1 - v2;
    if (dot(d1, d1) > dot(d2, d2)) {
      pi += v2.x + pjm2 - 0.5;
      pj += v2.y;
    }
  }
  return ivec2(pi, pj);
}
`;function dl([e,t],n){return[(e+(t&1)/2)*n*Y,t*n*_]}var eu=`#version 300 es
#define SHADER_NAME hexagon-cell-layer-vertex-shader
in vec3 positions;
in vec3 normals;
in vec2 instancePositions;
in float instanceElevationValues;
in float instanceColorValues;
uniform sampler2D colorRange;
out vec4 vColor;

const vec2 DIST = vec2(${Y}, ${_});

vec2 hexbinCentroid(vec2 binId, float radius) {
  binId.x += fract(binId.y * 0.5);
  return binId * DIST * radius;
}

float interp(float value, vec2 domain, vec2 range) {
float r = min(max((value - domain.x) / (domain.y - domain.x), 0.), 1.);
return mix(range.x, range.y, r);
}
vec4 interp(float value, vec2 domain, sampler2D range) {
float r = (value - domain.x) / (domain.y - domain.x);
return texture(range, vec2(r, 0.5));
}
void main(void) {
geometry.pickingColor = picking_getPickingColorFromInstanceID();
if (isnan(instanceColorValues) ||
instanceColorValues < hexagon.colorDomain.z ||
instanceColorValues > hexagon.colorDomain.w ||
instanceElevationValues < hexagon.elevationDomain.z ||
instanceElevationValues > hexagon.elevationDomain.w
) {
gl_Position = vec4(0.);
return;
}
vec2 commonPosition = hexbinCentroid(instancePositions, column.radius) + (hexagon.originCommon - project.commonOrigin.xy);
commonPosition += positions.xy * column.radius * column.coverage;
geometry.position = vec4(commonPosition, 0.0, 1.0);
geometry.normal = project_normal(normals);
float elevation = 0.0;
if (column.extruded) {
elevation = interp(instanceElevationValues, hexagon.elevationDomain.xy, hexagon.elevationRange);
elevation = project_size(elevation);
geometry.position.z = (positions.z + 1.0) / 2.0 * elevation;
}
gl_Position = project_common_position_to_clipspace(geometry.position);
DECKGL_FILTER_GL_POSITION(gl_Position, geometry);
vColor = interp(instanceColorValues, hexagon.colorDomain.xy, colorRange);
vColor.a *= layer.opacity;
if (column.extruded) {
vColor.rgb = lighting_getLightColor(vColor.rgb, project.cameraPosition, geometry.position.xyz, geometry.normal);
}
DECKGL_FILTER_COLOR(vColor, geometry);
}
`,tu={name:`hexagon`,source:`struct HexagonUniforms {
  colorDomain: vec4<f32>,
  elevationDomain: vec4<f32>,
  elevationRange: vec2<f32>,
  originCommon: vec2<f32>,
};

@group(0) @binding(auto) var<uniform> hexagon: HexagonUniforms;
@group(0) @binding(auto) var colorRange: texture_2d<f32>;
@group(0) @binding(auto) var colorRangeSampler: sampler;
`,vs:`layout(std140) uniform hexagonUniforms {
  vec4 colorDomain;
  vec4 elevationDomain;
  vec2 elevationRange;
  vec2 originCommon;
} hexagon;
`,uniformTypes:{colorDomain:`vec4<f32>`,elevationDomain:`vec4<f32>`,elevationRange:`vec2<f32>`,originCommon:`vec2<f32>`}},nu=class extends al{getShaders(){let e=super.getShaders();return e.modules.push(tu),{...e,source:ol,vs:eu}}initializeState(){super.initializeState();let e=this.getAttributeManager();e.remove([`instanceElevations`,`instanceFillColors`,`instanceLineColors`,`instanceStrokeWidths`]),e.addInstanced({instancePositions:{size:2,type:`float32`,accessor:`getBin`},instanceColorValues:{size:1,type:`float32`,accessor:`getColorValue`},instanceElevationValues:{size:1,type:`float32`,accessor:`getElevationValue`}})}updateState(e){super.updateState(e);let{props:t,oldProps:n}=e,r=this.state.fillModel;if(n.colorRange!==t.colorRange||n.normalizedColorRange!==t.normalizedColorRange){this.state.colorTexture?.destroy(),this.state.colorTexture=le(this.context.device,t.colorRange,t.colorScaleType,t.normalizedColorRange);let e={colorRange:this.state.colorTexture};r.shaderInputs.setProps({hexagon:e})}else n.colorScaleType!==t.colorScaleType&&se(this.state.colorTexture,t.colorScaleType)}finalizeState(e){super.finalizeState(e),this.state.colorTexture?.destroy()}draw(e){let{radius:t,hexOriginCommon:n,elevationRange:r,elevationScale:i,extruded:a,coverage:o,colorDomain:s,elevationDomain:c}=this.props,l=this.props.colorCutoff||[-1/0,1/0],u=this.props.elevationCutoff||[-1/0,1/0],d=this.state.fillModel,f={colorDomain:[Math.max(s[0],l[0]),Math.min(s[1],l[1]),Math.max(s[0]-1,l[0]),Math.min(s[1]+1,l[1])],elevationDomain:[Math.max(c[0],u[0]),Math.min(c[1],u[1]),Math.max(c[0]-1,u[0]),Math.min(c[1]+1,u[1])],elevationRange:[r[0]*i,r[1]*i],originCommon:n};d.shaderInputs.setProps({column:{extruded:a,coverage:o,radius:t},hexagon:f}),d.draw(this.context.renderPass,this.getModelDrawOptions(d,e))}};nu.layerName=`HexagonCellLayer`;function Z(){}var ru={gpuAggregation:!0,colorDomain:null,colorRange:ee,getColorValue:{type:`accessor`,value:null},getColorWeight:{type:`accessor`,arrow:`row`,value:1},colorAggregation:`SUM`,lowerPercentile:{type:`number`,min:0,max:100,value:0},upperPercentile:{type:`number`,min:0,max:100,value:100},colorScaleType:`quantize`,onSetColorDomain:Z,elevationDomain:null,elevationRange:[0,1e3],getElevationValue:{type:`accessor`,value:null},getElevationWeight:{type:`accessor`,arrow:`row`,value:1},elevationAggregation:`SUM`,elevationScale:{type:`number`,min:0,value:1},elevationLowerPercentile:{type:`number`,min:0,max:100,value:0},elevationUpperPercentile:{type:`number`,min:0,max:100,value:100},elevationScaleType:`linear`,onSetElevationDomain:Z,radius:{type:`number`,min:1,value:1e3},coverage:{type:`number`,min:0,max:1,value:1},getPosition:{type:`accessor`,arrow:`row`,value:e=>e.position},hexagonAggregator:{type:`function`,optional:!0,value:null},extruded:!1,material:!0},iu=class extends us{getAggregationChannelCount(){return 2}getAggregatorType(){let{gpuAggregation:e,hexagonAggregator:t,getColorValue:n,getElevationValue:r}=this.props;if(e&&(t||n||r))return W.warn(`Features not supported by GPU aggregation, falling back to CPU`)(),`cpu`;if(e&&this.context.device.type===`webgpu`){if(!this.props.positions&&!q.supportsData(this.props.data,[`getPosition`,`getColorWeight`,`getElevationWeight`])||!this.props.positions&&this.props.data===this.internalState?.getOldProps()?.data&&!q.supportsAttributes(this.getAttributeManager().attributes,[`colorWeights`,`elevationWeights`],this.context.device.limits.maxStorageBufferBindingSize))return`cpu`;if(this.props.positions&&!q.supportsColumns([this.props.positions,...this.props.weights||[]],this.context.device.limits.maxStorageBufferBindingSize))throw Error(`Aggregation GPU input exceeds the storage buffer binding limit`);if(this.props.positions&&this.state.preproject)throw Error(`Hexagon GPU columns must use the custom view coordinate system`);this._updateBinOptions();let e=this.state.binIdRange.reduce((e,[t,n])=>e*(n-t),1),t=this.context.device.limits;if(!Number.isSafeInteger(e)||e*16>Math.min(t.maxBufferSize,t.maxStorageBufferBindingSize)){if(this.props.positions)throw Error(`Hexagon aggregation exceeds device buffer limits`);return`cpu`}return`webgpu`}return e&&rs.isSupported(this.context.device)?`gpu`:`cpu`}createAggregator(e){if(e===`webgpu`)return new q(this.context.device,this.getComputeAggregatorOptions());if(e===`cpu`){let{hexagonAggregator:e,radius:t}=this.props;return new y({dimensions:2,getBin:{sources:[`positions`],getValue:({positions:n},r,i)=>{if(e)return e(n,t);let a=this.state.aggregatorViewport,o=this.projectPositionFromAttribute(n,a),{radiusCommon:s,hexOriginCommon:c}=i;return ll([o[0]-c[0],o[1]-c[1]],s)}},getValue:[{sources:[`colorWeights`],getValue:({colorWeights:e})=>e},{sources:[`elevationWeights`],getValue:({elevationWeights:e})=>e}]})}return new rs(this.context.device,{dimensions:2,channelCount:2,bufferLayout:this.getAttributeManager().getBufferLayouts({isInstanced:!1}),...super.getShaders({modules:[f,ds],vs:`
  in vec3 positions;
  in vec3 positions64Low;
  in float colorWeights;
  in float elevationWeights;
  
  ${ul}

  void getBin(out ivec2 binId) {
    vec3 positionCommon = project_position(positions, positions64Low);
    binId = pointToHexbin(positionCommon.xy, binOptions.radiusCommon);
  }
  void getValue(out vec2 value) {
    value = vec2(colorWeights, elevationWeights);
  }
  `})})}initializeState(){super.initializeState(),this.getAttributeManager().add({positions:{size:3,accessor:`getPosition`,type:`float64`,fp64:this.use64bitPositions(),...this.usePositionTransforms()},colorWeights:{size:1,accessor:`getColorWeight`},elevationWeights:{size:1,accessor:`getElevationWeight`}})}updateState(e){let t=super.updateState(e),{props:n,oldProps:r,changeFlags:i}=e,{aggregator:a}=this.state;if(this.state.metadataRequired=this.needsAggregationMetadata(n,Z),a.setProps({readback:this.state.metadataRequired}),(i.dataChanged||!this.state.dataAsArray)&&(n.getColorValue||n.getElevationValue)&&(this.state.dataAsArray=Array.from(st(n.data).iterable)),t||i.dataChanged||n.positions!==r.positions||n.weights!==r.weights||n.dataBounds!==r.dataBounds||n.radius!==r.radius||n.getColorValue!==r.getColorValue||n.getElevationValue!==r.getElevationValue||n.colorAggregation!==r.colorAggregation||n.elevationAggregation!==r.elevationAggregation){this._updateBinOptions();let{radiusCommon:e,hexOriginCommon:t,binIdRange:r,dataAsArray:i}=this.state;if(a.setProps({binIdRange:r,pointCount:this.getNumInstances(),operations:[n.colorAggregation,n.elevationAggregation],binOptions:{radiusCommon:e,hexOriginCommon:t},onUpdate:this._onAggregationUpdate.bind(this)}),i){let{getColorValue:e,getElevationValue:t}=this.props;a.setProps({customOperations:[e&&(t=>e(t.map(e=>i[e]),{indices:t,data:n.data})),t&&(e=>t(e.map(e=>i[e]),{indices:e,data:n.data}))]})}}return i.updateTriggersChanged&&i.updateTriggersChanged.getColorValue&&a.setNeedsUpdate(0),i.updateTriggersChanged&&i.updateTriggersChanged.getElevationValue&&a.setNeedsUpdate(1),t}_updateBinOptions(){let e=this.getBinBounds();if(this.props.positions&&!this.props.dataBounds)throw Error(`GPU aggregation positions require dataBounds for world-space binning`);let t=1,n=[0,0],r=[[0,1],[0,1]],i=this.context.viewport;if(e&&Number.isFinite(e[0][0])){let a=[(e[0][0]+e[1][0])/2,(e[0][1]+e[1][1])/2],{radius:o}=this.props,{unitsPerMeter:s}=i.getDistanceScales(a);t=s[0]*o;let c=i.projectFlat(a),l=dl(ll([c[0],c[1]],t),t);a=P.isCustomProjection(i)?l:i.unprojectFlat(l);let u=i.constructor;i=i.isGeospatial&&!P.isCustomProjection(i)?new u({longitude:a[0],latitude:a[1],zoom:12}):P.isCustomProjection(i)?function(e,t){return new tc(e,t)}(i,a):new j({position:[a[0],a[1],0],zoom:12}),n=this.getAggregationOriginCommon(i),r=ec({dataBounds:e,getBinId:e=>{let r=i.projectFlat(e);return r[0]-=n[0],r[1]-=n[1],ll(r,t)},padding:1})}Object.assign(this.state,{radiusCommon:t,hexOriginCommon:n,binIdRange:r,aggregatorViewport:i})}draw(e){e.shaderModuleProps.project&&(e.shaderModuleProps.project.viewport=this.state.aggregatorViewport),super.draw(e)}_onAggregationUpdate({channel:e}){let t=this.getCurrentLayer().props,{aggregator:n}=this.state;if(e===0){let r=n.getResult(0);this.setState({colors:new K(r,n.binCount,n.getResultValues?.(e))}),t.onSetColorDomain!==Z&&t.onSetColorDomain(n.getResultDomain(0))}else if(e===1){let r=n.getResult(1);this.setState({elevations:new K(r,n.binCount,n.getResultValues?.(e))}),t.onSetElevationDomain!==Z&&t.onSetElevationDomain(n.getResultDomain(1))}}selectAggregatorForAttributes(e){if((e.positions||e.colorWeights||e.elevationWeights)&&this.state.aggregatorType===`webgpu`&&(this.getAggregatorType()===`cpu`||!q.supportsAttributes(this.getAttributeManager().attributes,[`colorWeights`,`elevationWeights`],this.context.device.limits.maxStorageBufferBindingSize))){this.state.aggregator.destroy();let e=this.createAggregator(`cpu`);this.setState({aggregator:e,aggregatorType:`cpu`}),e.setProps({attributes:this.getAttributeManager().attributes,pointCount:this.getNumInstances(),operations:[this.props.colorAggregation,this.props.elevationAggregation],binIdRange:this.state.binIdRange,binOptions:{radiusCommon:this.state.radiusCommon,hexOriginCommon:this.state.hexOriginCommon},onUpdate:this._onAggregationUpdate.bind(this)})}}onAttributeChange(e){let{aggregator:t}=this.state;switch(e){case`positions`:t.setNeedsUpdate(),this._updateBinOptions();let{radiusCommon:e,hexOriginCommon:n,binIdRange:r}=this.state;t.setProps({binIdRange:r,binOptions:{radiusCommon:e,hexOriginCommon:n}});break;case`colorWeights`:t.setNeedsUpdate(0);break;case`elevationWeights`:t.setNeedsUpdate(1)}}renderLayers(){let{aggregator:e,radiusCommon:t,hexOriginCommon:n}=this.state,{elevationScale:r,colorRange:i,elevationRange:a,extruded:o,coverage:s,material:c,transitions:l,colorScaleType:u,lowerPercentile:d,upperPercentile:f,colorDomain:O,elevationScaleType:P,elevationLowerPercentile:R,elevationUpperPercentile:S,elevationDomain:T}=this.props,v=e.getResultValues&&!e.getResultValues(0);if(v&&(!O||!T||this.needsAggregationScaleValues()))return this.getRetainedAggregationLayer()?.clone({pickable:!1})||null;v&&!this.needsAggregationScaleValues()&&this.prepareRawAggregationScales();let U=this.getSubLayerClass(`cells`,nu),V=e.getBins();if(!this.state.colors?.matchesLength(e.binCount)||!this.state.elevations?.matchesLength(e.binCount))return null;let W=this.state.colors?.update({scaleType:u,lowerPercentile:d,upperPercentile:f}),g=this.state.elevations?.update({scaleType:P,lowerPercentile:R,upperPercentile:S});if(!W||!g)return null;let C=new U(this.getSubLayerProps({id:`cells`}),{...v?{pickable:!1}:{},numInstances:e.binCount,data:{length:e.binCount,attributes:{getBin:V,getColorValue:W.attribute,getElevationValue:g.attribute}},dataComparator:(e,t)=>e.length===t.length,updateTriggers:{getBin:[V],getColorValue:[W.attribute],getElevationValue:[g.attribute]},diskResolution:6,vertices:cl,radius:t,hexOriginCommon:n,elevationScale:r,colorRange:i,normalizedColorRange:this.usesNormalizedColors()&&i!==ee,colorScaleType:u,elevationRange:a,extruded:o,coverage:s,material:c,colorDomain:W.domain||O||e.getResultDomain(0),elevationDomain:g.domain||T||e.getResultDomain(1),colorCutoff:W.cutoff,elevationCutoff:g.cutoff,transitions:l&&{getFillColor:l.getColorValue||l.getColorWeight,getElevation:l.getElevationValue||l.getElevationWeight},extensions:[]});return this.retainAggregationLayer(C,this.state.binIdRange),C}getPickingInfo(e){let t=e.info,{index:n}=t;if(n>=0){let e=this.state.aggregator.getBin(n),r;if(e){let n=dl(e.id,this.state.radiusCommon);n[0]+=this.state.hexOriginCommon[0],n[1]+=this.state.hexOriginCommon[1];let i=this.context.viewport,a=null;try{let e=i.unprojectFlat(n),t=this.state.unpreproject?this.state.unpreproject([...e,0]):e;t.every(Number.isFinite)&&(a=[t[0],t[1]])}catch{}a||(t.coordinate=null),r={col:e.id[0],row:e.id[1],position:a,colorValue:e.value[0],elevationValue:e.value[1],count:e.count},e.pointIndices&&(r.pointIndices=e.pointIndices,r.points=Array.isArray(this.props.data)?e.pointIndices.map(e=>this.props.data[e]):[])}t.object=r}return t}};iu.layerName=`HexagonLayer`,iu.defaultProps=ru;var k=e(t(),1),$=n(),au=[[10,14],[15,19],[20,29],[30,49],[50,99],[100,199],[200,1/0]];function ou(){let e=tt(e=>e.accounts),{t}=nt(),[n,r]=k.useState(`clusters`),[i,a]=k.useState(null),[o,s]=k.useState(null),[c,l]=k.useState(1),u=un(),d=tr(),f=ln(),O=rn({},n===`density`),P=rt(e=>e.baseMap),R=rt(e=>e.dark),S=P===`auto`?R:P!==`light`,T=g(!0,c,!0),v=k.useMemo(()=>f.data?.items.filter(e=>e.period===f.data.latest_period)??[],[f.data]),U=k.useMemo(()=>{let e=[];return n===`clusters`&&u.data&&e.push(new ie({id:`clusters`,data:[...u.data.items].reverse(),getPosition:e=>[e.longitude,e.latitude],getRadius:e=>5e3*Math.sqrt(e.detections),radiusMinPixels:3,radiusMaxPixels:42,getFillColor:e=>e.id===i?.id?[60,199,201,190]:S?[240,148,54,90]:[194,94,20,85],getLineColor:e=>e.id===i?.id?[60,199,201,255]:S?[245,178,108,245]:[148,76,14,240],stroked:!0,lineWidthMinPixels:1.4,pickable:!0,updateTriggers:{getFillColor:[i?.id,S],getLineColor:[i?.id,S]}})),n===`density`&&O.data&&e.push(new iu({id:`density`,data:O.data.rows,getPosition:e=>[e[1],e[2]],radius:6e4,coverage:.94,opacity:.85,gpuAggregation:!1,colorScaleType:`quantile`,colorRange:S?[[72,66,70],[120,86,54],[169,111,53],[240,148,54],[248,198,138],[255,238,216]]:[[242,211,174],[226,160,92],[208,126,52],[180,90,20],[130,66,14],[82,38,8]],pickable:!0})),n===`anomalies`&&e.push(new ie({id:`anomalies`,data:v,getPosition:e=>[e.longitude,e.latitude],getRadius:4e4,radiusMinPixels:8,radiusMaxPixels:26,getFillColor:[60,199,201,120],getLineColor:S?[60,199,201,255]:[13,107,112,255],stroked:!0,lineWidthMinPixels:2,pickable:!0})),[...e,...T]},[n,u.data,O.data,v,i,T,S]),V=k.useCallback(e=>{let t=Object.entries(d.data?.hourly??{}).slice(-14);return{grid:{left:4,right:8,top:4,bottom:4},tooltip:{trigger:`item`,formatter:e=>`<b>${N(t[e.value[1]][0])}, ${String(e.value[0]).padStart(2,`0`)}:00 UTC</b><br>${I(e.value[2])} detections`},visualMap:{show:!1,min:0,max:Math.max(1,...t.flatMap(([,e])=>e)),inRange:{color:e.ramp}},xAxis:L(e,{data:Array.from({length:24},(e,t)=>String(t).padStart(2,`0`)),axisLabel:{interval:2}}),yAxis:L(e,{data:t.map(([e])=>new Date(e).toLocaleDateString(`en-GB`,{day:`numeric`,month:`short`,timeZone:`UTC`})),inverse:!0}),series:[{type:`heatmap`,data:t.flatMap(([,e],t)=>e.map((e,n)=>[n,t,e])),itemStyle:{borderColor:e.surface,borderWidth:2,borderRadius:3}}]}},[d.data]),W=(e,t)=>n=>({tooltip:{axisPointer:{type:`shadow`},valueFormatter:e=>I(e)},xAxis:L(n,{data:e,axisLabel:{hideOverlap:!1,interval:0,fontSize:12}}),yAxis:ar(n),series:[{type:`bar`,data:t,barWidth:`68%`,itemStyle:{color:n.fire,borderRadius:[4,4,0,0]}}]}),ee=k.useMemo(()=>W(au.map(([e,t])=>t===1/0?`${e}+`:`${e} to ${t}`),au.map(([e,t])=>(u.data?.sizes??[]).filter(n=>n>=e&&n<=t).length)),[u.data]),C=k.useMemo(()=>W((d.data?.frp_distribution??[]).map(e=>e.label.replace(` or more`,`+`)),(d.data?.frp_distribution??[]).map(e=>e.count)),[d.data]),w=u.data,j=w?.items[0],E=w&&Math.max(...w.sizes),te=k.useMemo(()=>{let e=Array.from({length:24},(e,t)=>Object.values(d.data?.hourly??{}).reduce((e,n)=>e+n[t],0));return e.indexOf(Math.max(...e))},[d.data]),D=e=>{r(`clusters`),a(e),s({latitude:e.latitude,longitude:e.longitude,zoom:6.5,key:Date.now()})};return $.jsxs($.Fragment,{children:[$.jsx(en,{title:t(`Hotspot Intelligence`),description:t(`Where detections concentrate spatially, when passes peak, and which cells behave unusually.`)}),w&&d.data&&j&&$.jsxs(`section`,{"aria-label":`Clustering highlights`,className:`mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4`,children:[$.jsxs(`div`,{className:`plate rounded-xl p-3.5`,children:[$.jsxs(`p`,{className:`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-subtle`,children:[$.jsx(dt,{className:`size-3.5 text-primary`}),$.jsx(A,{term:t(`DBSCAN clusters`),explanation:`Density-Based Spatial Clustering groups nearby fire detections within 5 km that contain at least 10 active points.`})]}),$.jsx(`p`,{className:`num font-hero mt-1.5 text-2xl font-bold`,children:I(w.total)}),$.jsx(`p`,{className:`mt-0.5 text-xs text-subtle`,children:ir(w.clustered/w.detections)})]}),$.jsxs(`div`,{className:`plate-hero rounded-xl p-3.5`,children:[$.jsxs(`p`,{className:`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fire-text`,children:[$.jsx(et,{className:`size-3.5`}),t(`Strongest cluster`)]}),$.jsx(`button`,{type:`button`,onClick:()=>D(j),className:`mt-1.5 block truncate text-left text-lg font-bold underline decoration-fire/60 underline-offset-4 hover:text-fire-text`,children:j.country??t(`Coastal waters`)}),$.jsxs(`p`,{className:`num mt-0.5 text-xs text-subtle`,children:[I(j.detections),` · `,I(j.frp_total),` MW`]})]}),$.jsxs(`div`,{className:`plate rounded-xl p-3.5`,children:[$.jsx(`p`,{className:`text-xs font-semibold uppercase tracking-wider text-subtle`,children:t(`Largest single cluster`)}),$.jsx(`p`,{className:`num font-hero mt-1.5 text-2xl font-bold`,children:I(E)}),$.jsx(`p`,{className:`mt-0.5 text-xs text-subtle`,children:t(`Detections inside one perimeter`)})]}),$.jsxs(`div`,{className:`plate rounded-xl p-3.5`,children:[$.jsxs(`p`,{className:`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-subtle`,children:[$.jsx(tn,{className:`size-3.5`}),t(`Peak arrival hour`)]}),$.jsxs(`p`,{className:`code mt-1.5 text-xl font-bold`,children:[String(te).padStart(2,`0`),`:00 UTC`]}),$.jsx(`p`,{className:`mt-0.5 text-xs text-subtle`,children:t(`Reflects fire peak & polar orbits`)})]})]}),$.jsxs(`div`,{className:`grid gap-4 lg:grid-cols-[minmax(0,1fr)_350px] xl:grid-cols-[minmax(0,1fr)_380px]`,children:[$.jsx(Q,{flush:!0,className:`overflow-hidden`,children:$.jsxs(re,{label:`Cluster and anomaly map`,className:`stage`,layers:U,base:P,target:o,onZoom:l,onPick:e=>e.layer?.id===`clusters`&&(a(e.object),!0),tooltip:e=>{if(e.layer?.id===`clusters`){let n=e.object;return`${n.country??t(`Offshore`)}
${I(n.detections)} detections, ${I(n.frp_total)} MW`}if(e.layer?.id===`density`)return`${I(e.object.count??e.object.colorValue)} detections`;if(e.layer?.id===`anomalies`){let t=e.object;return`${t.country}
${I(t.fire_density,1)} fire pixels per 1,000 km²`}return null},children:[$.jsx(`div`,{className:`absolute left-3 right-3 top-3 z-10`,children:$.jsx(lt,{label:`Map view`,value:n,onChange:r,options:[{value:`clusters`,label:t(`Clusters`)},{value:`density`,label:t(`Density`)},{value:`anomalies`,label:t(`Anomalies`)}]})}),$.jsx(ne,{children:n===`clusters`?`Circle size shows the number of detections`:n===`density`?`${S?`Lighter`:`Darker`} hexagons hold more detections (~120 km wide).`:`${v.length} sample cells flagged in ${f.data?nn(f.data.latest_period):``}`})]})}),$.jsx(Q,{title:i?`${i.country??t(`Coastal waters`)}`:t(`Strongest clusters`),note:i?$.jsx(`span`,{className:`code`,children:nr(i.latitude,i.longitude)}):t(`Ranked by total radiative power`),action:i&&$.jsx(it,{size:`sm`,variant:`outline`,onClick:()=>a(null),children:t(`Back to list`)}),flush:!i,className:`beside overflow-hidden`,children:i?$.jsx(ot,{items:[[`Detections`,I(i.detections)],[`Total power`,`${I(i.frp_total)} MW`],[`Strongest detection`,`${I(i.frp_max,1)} MW`],[`Extent`,`${I(i.extent_km,1)} km across`],[`Density`,`${I(i.density,2)} detections / km²`],[`First seen`,$.jsxs(`span`,{className:`code`,children:[i.first.slice(0,16),` UTC`]})],[`Last seen`,$.jsxs(`span`,{className:`code`,children:[i.last.slice(0,16),` UTC`]})]]}):$.jsx(X,{q:u,kind:`table`,height:430,children:e=>$.jsx(at,{className:`mt-2 max-h-[470px] overflow-y-auto lg:max-h-[calc(100%-12px)]`,head:$.jsxs($.Fragment,{children:[$.jsx(F,{children:`Country`}),$.jsx(F,{className:`text-right`,children:`Count`}),$.jsx(F,{className:`text-right`,children:`MW`}),$.jsx(F,{className:`text-right`,children:`km`})]}),children:e.items.slice(0,60).map(e=>$.jsxs(`tr`,{tabIndex:0,onClick:()=>D(e),onKeyDown:t=>t.key===`Enter`&&D(e),className:`cursor-pointer transition-colors hover:bg-muted/70`,children:[$.jsx(m,{className:`max-w-32 truncate font-medium`,children:e.country??`Offshore`}),$.jsx(m,{className:`text-right`,children:I(e.detections)}),$.jsx(m,{className:`text-right`,children:ut(e.frp_total)}),$.jsx(m,{className:`text-right`,children:I(e.extent_km,1)})]},e.id))})})}),e&&$.jsx(su,{className:`lg:col-span-2`}),$.jsx(Q,{title:t(`Detections by day and hour`),note:t(`Coordinated Universal Time`),className:`lg:col-span-2`,children:$.jsx(X,{q:d,kind:`chart`,height:150,children:e=>$.jsx(h,{option:V,height:Math.max(130,46*Math.min(14,Object.keys(e.hourly).length)+34),label:t(`Detections by day and hour`)})})})]}),$.jsxs(`div`,{className:`mt-4 grid gap-4 lg:grid-cols-2`,children:[$.jsx(Q,{title:t(`Cluster size`),note:t(`Number of clusters by detections inside`),children:$.jsx(X,{q:u,kind:`chart`,children:()=>$.jsx(h,{option:ee,label:t(`Cluster size`)})})}),$.jsx(Q,{title:t(`Radiative power`),note:t(`Number of detections by power in MW`),children:$.jsx(X,{q:d,kind:`chart`,children:()=>$.jsx(h,{option:C,label:t(`Radiative power`)})})}),$.jsx(Q,{title:t(`Unusual months in sample cells`),note:t(`Isolation Forest, most recent first. A flag marks a rare combination of fire and weather, not a confirmed disaster.`),flush:!0,className:`lg:col-span-2`,children:$.jsx(X,{q:f,kind:`table`,children:e=>$.jsx(at,{className:`mt-2 max-h-96 overflow-y-auto`,head:$.jsxs($.Fragment,{children:[$.jsx(F,{children:`Country`}),$.jsx(F,{children:`Position`}),$.jsx(F,{children:`Month`}),$.jsx(F,{className:`text-right`,children:`Fire density`}),$.jsx(F,{className:`text-right`,children:$.jsx(A,{term:`VPD (kPa)`,explanation:`Vapour Pressure Deficit measures atmospheric dryness in kilopascals. Higher values dry out vegetation fuel rapidly.`})}),$.jsx(F,{className:`text-right`,children:`Burned (km²)`}),$.jsx(F,{className:`text-right`,children:$.jsx(A,{term:`Score`,explanation:`Isolation Forest anomaly score. Higher scores indicate rarer fire-climate combinations.`})})]}),children:e.items.map(e=>$.jsxs(`tr`,{tabIndex:0,className:`cursor-pointer transition-colors hover:bg-muted/70`,onClick:()=>{r(`anomalies`),s({latitude:e.latitude,longitude:e.longitude,zoom:5,key:Date.now()}),scrollTo({top:0,behavior:`smooth`})},children:[$.jsx(m,{className:`font-medium`,children:e.country}),$.jsx(m,{className:`code whitespace-nowrap`,children:nr(e.latitude,e.longitude)}),$.jsx(m,{className:`whitespace-nowrap`,children:nn(e.period)}),$.jsx(m,{className:`text-right`,children:I(e.fire_density,1)}),$.jsx(m,{className:`text-right`,children:I(e.vpd_kpa,2)}),$.jsx(m,{className:`text-right`,children:I(e.burned_km2,1)}),$.jsx(m,{className:`text-right`,children:I(e.score,3)})]},`${e.region_id}${e.period}`))})})})]})]})}function su({className:e}){let[t,n]=k.useState(5),[r,i]=k.useState(10),[a,o]=k.useState(null),s=an(`analyst`),c=tt(e=>e.setDialog),l=de({mutationFn:()=>on(`POST`,`/clusters/run`,{eps_km:t,min_samples:r,region_id:a})});return $.jsx(Q,{title:`Compare days with your own settings`,note:`Runs DBSCAN separately on each stored day without overwriting saved clusters.`,className:e,children:$.jsxs(`div`,{className:`grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]`,children:[$.jsxs(`div`,{className:`grid content-start gap-4`,children:[$.jsxs(`div`,{children:[$.jsx(sn,{children:`Region`}),$.jsx(or,{value:a,onChange:o})]}),$.jsxs(`div`,{children:[$.jsxs(`p`,{className:`flex justify-between text-sm font-medium`,children:[`Search radius`,$.jsxs(`span`,{className:`num font-semibold`,children:[t,` km`]})]}),$.jsx(ct,{min:1,max:25,step:1,value:[t],onChange:([e])=>n(e),labels:[`Search radius in km`]})]}),$.jsxs(`div`,{children:[$.jsxs(`p`,{className:`flex justify-between text-sm font-medium`,children:[`Minimum detections`,$.jsx(`span`,{className:`num font-semibold`,children:r})]}),$.jsx(ct,{min:3,max:40,step:1,value:[r],onChange:([e])=>i(e),labels:[`Minimum detections`]})]}),$.jsxs(it,{onClick:()=>s?l.mutate():c(!0),disabled:l.isPending,children:[l.isPending?$.jsx(er,{className:`animate-spin`}):$.jsx(ce,{}),s?`Run clustering`:`Sign in to run`]})]}),l.data?$.jsxs(`div`,{className:dn(`min-w-0`,l.isPending&&`opacity-50`),children:[$.jsx(at,{head:$.jsxs($.Fragment,{children:[$.jsx(F,{children:`Day`}),$.jsx(F,{className:`text-right`,children:`Detections`}),$.jsx(F,{className:`text-right`,children:`Clusters`}),$.jsx(F,{className:`text-right`,children:`In clusters`}),$.jsx(F,{className:`text-right`,children:`Median size`}),$.jsx(F,{className:`text-right`,children:`Largest`})]}),children:l.data.days.map(e=>$.jsxs(`tr`,{children:[$.jsx(m,{className:`whitespace-nowrap font-medium`,children:N(e.date)}),$.jsx(m,{className:`text-right`,children:I(e.detections)}),$.jsx(m,{className:`text-right`,children:I(e.clusters)}),$.jsx(m,{className:`text-right`,children:ir(e.clustered_share)}),$.jsx(m,{className:`text-right`,children:I(e.median_size)}),$.jsx(m,{className:`text-right`,children:I(e.largest)})]},e.date))}),$.jsx(`p`,{className:`mt-3 text-sm text-subtle`,children:(()=>{let[e,t]=l.data.days;if(!t)return`Only one day is stored, so there is nothing to compare.`;let n=t.clusters-e.clusters;return`${n===0?`The number of clusters did not change`:`${I(Math.abs(n))} ${n>0?`more`:`fewer`} clusters`} on ${N(t.date)} than on ${N(e.date)}. Finished in ${I(l.data.duration_ms/1e3,1)} seconds with a radius of ${l.data.parameters.eps_km} km and at least ${l.data.parameters.min_samples} detections.`})()})]}):$.jsx(cn,{title:l.isError?`Clustering did not finish`:`No comparison yet`,className:`rounded-lg border border-dashed`,children:l.isError?l.error.message:`Choose a radius and a minimum, then run the clustering.`})]})})}export{ou as default};