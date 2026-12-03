'use strict';
/* Erzeugt kleine STEP-Dateien (AP214, BREP mit ebenen Flächen) aus der Konstruktion: Quader mit bekannten Maßen.
   Gebraucht von tests/step.js, damit die Sollwerte (Maße, Volumen) nicht aus der Ausgabe des Codes stammen.
   boxes: [{x0,y0,z0,x1,y1,z1}] in der Einheit der Datei; unit: 'MM' | 'INCH' | 'M'. */

function stepBoxes(boxes, unit = 'MM', name = 'box') {
  const L = [];
  let n = 100;
  const add = s => { L.push('#' + n + '=' + s + ';'); return '#' + n++; };

  const solids = boxes.map((b, i) => {
    const C = [[b.x0, b.y0, b.z0], [b.x1, b.y0, b.z0], [b.x1, b.y1, b.z0], [b.x0, b.y1, b.z0],
               [b.x0, b.y0, b.z1], [b.x1, b.y0, b.z1], [b.x1, b.y1, b.z1], [b.x0, b.y1, b.z1]];
    const pt = p => add("CARTESIAN_POINT('',(" + p.map(v => v.toFixed(6)).join(',') + '))');
    const dir = d => add("DIRECTION('',(" + d.map(v => v.toFixed(6)).join(',') + '))');
    const V = C.map(c => add("VERTEX_POINT('',".concat(pt(c), ')')));
    const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    const norm = v => { const l = Math.hypot(...v); return v.map(c => c / l); };
    const edges = new Map();
    const edge = (p, q) => {
      const key = Math.min(p, q) + '-' + Math.max(p, q);
      if (!edges.has(key)) {
        const lo = Math.min(p, q), hi = Math.max(p, q), d = sub(C[hi], C[lo]);
        const line = add("LINE('',".concat(pt(C[lo]), ",", add("VECTOR('',".concat(dir(norm(d)), ',', Math.hypot(...d).toFixed(6), ')')), ')'));
        edges.set(key, add("EDGE_CURVE('',".concat(V[lo], ',', V[hi], ',', line, ',.T.)')));
      }
      return add("ORIENTED_EDGE('',*,*,".concat(edges.get(key), p < q ? ',.T.)' : ',.F.)'));
    };
    // Umlauf gegen den Uhrzeigersinn von außen gesehen: Flächennormale zeigt nach außen
    const F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    const faces = F.map(f => {
      const oe = f.map((k, j) => edge(k, f[(j + 1) % 4]));
      const loop = add("EDGE_LOOP('',(" + oe.join(',') + '))');
      const bound = add("FACE_OUTER_BOUND('',".concat(loop, ',.T.)'));
      const e1 = sub(C[f[1]], C[f[0]]), e2 = sub(C[f[3]], C[f[0]]);
      const nrm = norm([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
      // (e1 × e2) zeigt bei dem Umlauf nach innen → Fläche mit Gegenrichtung: Normale = -(e1 × e2)
      const ax = add("AXIS2_PLACEMENT_3D('',".concat(pt(C[f[0]]), ',', dir(nrm.map(c => -c)), ',', dir(norm(e1)), ')'));
      return add("ADVANCED_FACE('',(" + bound + '),' + add("PLANE('',".concat(ax, ')')) + ',.T.)');
    });
    const shell = add("CLOSED_SHELL('',(" + faces.join(',') + '))');
    return add("MANIFOLD_SOLID_BREP('" + name + (boxes.length > 1 ? i + 1 : '') + "'," + shell + ')');
  });

  let len;
  if (unit === 'INCH') {
    const mm = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))');
    const meas = add('LENGTH_MEASURE_WITH_UNIT(LENGTH_MEASURE(25.4),' + mm + ')');
    const dim = add('DIMENSIONAL_EXPONENTS(1.,0.,0.,0.,0.,0.,0.)');
    len = add("(CONVERSION_BASED_UNIT('INCH'," + meas + ')LENGTH_UNIT()NAMED_UNIT(' + dim + '))');
  } else {
    len = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(' + (unit === 'MM' ? '.MILLI.' : '$') + ',.METRE.))');
  }
  const ang = add('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))');
  const sol = add('(NAMED_UNIT(*)SOLID_ANGLE_UNIT()SI_UNIT($,.STERADIAN.))');
  const unc = add("UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-06)," + len + ",'distance_accuracy_value','')");
  const ctx = add("(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((" + unc +
    "))GLOBAL_UNIT_ASSIGNED_CONTEXT((" + [len, ang, sol].join(',') + "))REPRESENTATION_CONTEXT('ctx','3D'))");
  const o = add("CARTESIAN_POINT('',(0.,0.,0.))");
  const z = add("DIRECTION('',(0.,0.,1.))");
  const x = add("DIRECTION('',(1.,0.,0.))");
  const axis = add("AXIS2_PLACEMENT_3D('',".concat(o, ',', z, ',', x, ')'));
  const rep = add("ADVANCED_BREP_SHAPE_REPRESENTATION('',(" + [axis, ...solids].join(',') + '),' + ctx + ')');
  const app = add("APPLICATION_CONTEXT('core data for automotive mechanical design processes')");
  add("APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000," + app + ')');
  const pctx = add("PRODUCT_CONTEXT('',".concat(app, ",'mechanical')"));
  const prod = add("PRODUCT('" + name + "','" + name + "','',(" + pctx + '))');
  const form = add("PRODUCT_DEFINITION_FORMATION('','',".concat(prod, ')'));
  const dctx = add("PRODUCT_DEFINITION_CONTEXT('part definition',".concat(app, ",'design')"));
  const def = add("PRODUCT_DEFINITION('design','',".concat(form, ',', dctx, ')'));
  const pds = add("PRODUCT_DEFINITION_SHAPE('','',".concat(def, ')'));
  add('SHAPE_DEFINITION_REPRESENTATION(' + pds + ',' + rep + ')');

  return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('" + name +
    ".step','2026-01-01T00:00:00',(''),(''),'','','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n" +
    L.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
}

module.exports = { stepBoxes };
