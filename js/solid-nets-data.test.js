"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const D = require("./solid-nets-data.js");

function solid(id, params) {
  const model = D.build(id, params || D.defaultParams(id));
  assert.ok(model, id + " builds");
  return { model: model, nets: D.netsFor(model) };
}

function cylinder(params) {
  return solid("cylinder", params);
}

test("the cylinder has one usual net, and it is the current cyl-B layout", function () {
  const built = cylinder();
  const nets = built.nets;
  assert.deepEqual(nets.map(function (net) { return net.id; }), ["cyl-B"]);
  assert.equal(nets[0].treeKey, "cyl-B");
  assert.equal(nets[0].rawKey, "cyl-B");
  assert.equal(nets.some(function (net) { return net.id === "cyl-A" || net.treeKey === "cyl-A"; }), false);

  const r = 2.5;
  const h = 6;
  const w = 2 * Math.PI * r;
  const spec = nets[0].round;
  assert.equal(spec.side, "B");
  assert.deepEqual(spec.rect, [
    { x: -w / 2, y: -h / 2 },
    { x: w / 2, y: -h / 2 },
    { x: w / 2, y: h / 2 },
    { x: -w / 2, y: h / 2 },
  ]);
  assert.deepEqual(spec.circles, [
    { no: 2, cx: 0, cy: h / 2 + r, edgeY: h / 2, outward: 1 },
    { no: 3, cx: 0, cy: -(h / 2 + r), edgeY: -h / 2, outward: -1 },
  ]);
  const edges = spec.circles.map(function (c) { return c.edgeY; });
  assert.notEqual(edges[0], edges[1]);
});

test("glue tabs stay on the cyl-B rims and the right-hand seam", function () {
  const built = cylinder();
  const geom = D.geometry(built.model, built.nets[0], true);
  const r = built.model.r;
  const h = built.model.h;
  const w = built.model.w;
  const figures = geom.figures;
  assert.deepEqual(figures.map(function (f) { return f.no; }), [1, 2, 3]);
  assert.equal(figures[0].fill, D.faceColor(1));
  assert.equal(figures[1].fill, D.faceColor(2));
  assert.equal(figures[2].fill, D.faceColor(3));
  assert.equal(figures[1].kind, "circle");
  assert.equal(figures[2].kind, "circle");
  assert.equal(figures[1].cx, 0);
  assert.equal(figures[2].cx, 0);
  assert.equal(figures[1].r, r);
  assert.equal(figures[2].r, r);
  assert.ok(Math.abs(figures[1].cy - (h / 2 + r + D.TAB_CM)) < 1e-9);
  assert.ok(Math.abs(figures[2].cy - (-(h / 2 + r + D.TAB_CM))) < 1e-9);
  assert.equal(geom.folds.length, 0);

  const seam = geom.tabs.filter(function (tab) {
    return tab.every(function (p) { return p.x >= w / 2 - 1e-9; });
  });
  assert.equal(seam.length, 1);
  assert.ok(seam[0].some(function (p) { return p.x > w / 2 + 1e-6; }));
  const rims = geom.tabs.filter(function (tab) { return tab !== seam[0]; });
  assert.equal(rims.length, 2);
  rims.forEach(function (tab) {
    const ys = tab.map(function (p) { return p.y; });
    const onTop = ys.every(function (y) { return y >= h / 2 - 1e-9; });
    const onBottom = ys.every(function (y) { return y <= -h / 2 + 1e-9; });
    assert.equal(onTop || onBottom, true);
    assert.ok(Math.abs(tab[0].x + tab[1].x) < 1e-9);
  });

  const flat = D.geometry(built.model, built.nets[0], false);
  assert.equal(flat.tabs.length, 0);
  assert.ok(Math.abs(flat.figures[1].cy - (h / 2 + r)) < 1e-9);
  assert.ok(Math.abs(flat.figures[2].cy - (-(h / 2 + r))) < 1e-9);
});

test("another cylinder size is still that one net, not a shifted copy", function () {
  const built = cylinder({ r: 4, h: 3 });
  assert.equal(built.nets.length, 1);
  assert.equal(built.nets[0].id, "cyl-B");
  const circles = built.nets[0].round.circles;
  assert.deepEqual(circles.map(function (c) { return c.cx; }), [0, 0]);
  assert.deepEqual(circles.map(function (c) { return c.edgeY; }), [1.5, -1.5]);
  assert.deepEqual(circles.map(function (c) { return c.no; }), [2, 3]);
});

test("a saved cylinder net 2, or the removed cyl-A key, falls back to the remaining net", function () {
  const nets = cylinder().nets;
  assert.equal(D.resolveNetIndex(nets, { treeKey: "cyl-B", net: 1 }), 0);
  assert.equal(D.resolveNetIndex(nets, { treeKey: "cyl-B", net: 2 }), 0);
  assert.equal(D.resolveNetIndex(nets, { net: 1 }), 0);
  assert.equal(D.resolveNetIndex(nets, { net: 2 }), 0);
  assert.equal(D.resolveNetIndex(nets, { treeKey: "cyl-A", net: 0 }), 0);
  assert.equal(D.resolveNetIndex(nets, { treeKey: "cyl-A", net: 1 }), 0);
  assert.equal(D.findNetIndex(nets, "cyl-A"), -1);
  assert.equal(D.findNetIndex(nets, "cyl-B"), 0);
});

test("other solids keep their default net counts", function () {
  const expected = {
    cube: 11,
    cuboid: 54,
    "tri-prism": 9,
    "quad-prism": 104,
    "tri-pyramid": 4,
    "quad-pyramid": 8,
    tetrahedron: 2,
    cone: 1,
    octahedron: 11,
  };
  Object.keys(expected).forEach(function (id) {
    assert.equal(solid(id).nets.length, expected[id], id);
  });
  assert.equal(solid("cone").nets[0].id, "cone");
});

test("a saved index for another solid is unchanged when it still exists", function () {
  const nets = solid("cube").nets;
  assert.equal(D.resolveNetIndex(nets, { treeKey: nets[7].treeKey, net: 1 }), 7);
  assert.equal(D.resolveNetIndex(nets, { net: 7 }), 7);
  assert.equal(D.resolveNetIndex(nets, { net: 99 }), 0);
});

test("the only-one sentence matches the spec in both languages", function () {
  const src = fs.readFileSync(path.join(__dirname, "i18n.js"), "utf8");
  assert.match(src, /"sn\.netOnlyOne": "此立體只有 1 種常用展開圖"/);
  assert.match(src, /"sn\.netOnlyOne": "This solid has 1 usual net"/);
});

test("one net hides the switcher and uses the only-one sentence", function () {
  const src = fs.readFileSync(path.join(__dirname, "solid-nets.js"), "utf8");
  assert.match(src, /var multi = nets\.length >= 2;/);
  assert.match(src, /\$\("sn-net-switch"\)\.hidden = !multi;/);
  assert.match(src, /t\("sn\.netOnlyOne"\)/);
  assert.match(src, /if \(nets\.length < 2\) return;/);
});
