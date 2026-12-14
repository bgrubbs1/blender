// Usage: node --test native/tests/shader-compat.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBooleanSelect } from '../shader-compat.mjs';

test('Metal boolean select operands get explicit scalar types without changing selection', () => {
  const code=`var a:bool; var b:bool; var c:bool; var d:bool;
    let answer=select((a | b),c,d);`;
  assert.match(normalizeBooleanSelect(code), /select\(bool\(\(a \| b\)\),bool\(c\),d\)/);
});

test('observed EEVEE boolean expression is resolved through scalar declarations', () => {
  const code=`var x_2446:bool; var x_2194:i32; var x_1761:vec2u;
    var x_2219:f32; var x_2427:f32; var x_2193:f32; var x_2191:f32; var x_2192:f32; var x_2473:bool;
    let result=select((x_2446 | ((x_2194 == bitcast<i32>(x_1761.y)) & (x_2219 < x_2427))), (abs(x_2193) < -((x_2191 * (x_2219 + -(x_2192))))), x_2473);`;
  const fixed=normalizeBooleanSelect(code);
  assert.match(fixed,/select\(bool\(\(x_2446/);
  assert.match(fixed,/bool\( \(abs\(x_2193\)/);
  assert.equal(normalizeBooleanSelect(fixed),fixed);
});

test('numeric, vector, unknown and commented expressions are preserved', () => {
  for(const code of [
    'let a=select(2u,7u,true);',
    'var v:vec2<bool>;let a=select(v,v,vec2<bool>(true));',
    'let a=select(unknown(),unknown(),true);',
    '// select((a | b),c,d)\nlet a=3u;',
    'var shadow:bool;var shadow:vec2<bool>;let a=select(shadow,shadow,true);',
  ]) assert.equal(normalizeBooleanSelect(code),code);
});

test('SSBO scalar reads retain their types through structs, arrays and swizzles', () => {
  const code=`alias Vectors=array<vec4u,134>;
    struct Light {field0:Vectors,};
    @group(0) @binding(0) var<storage,read> lights:Light;
    let a=lights.field0[7].x;let b=bitcast<vec3f>(lights.field0[2].xyz);
    let c=select(((a>=20u)&(0.0f<b.z)),false,true);`;
  assert.match(normalizeBooleanSelect(code),/select\(bool\(\(\(a>=20u\)/);
});
