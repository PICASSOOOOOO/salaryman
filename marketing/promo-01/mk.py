import json
S=json.load(open("spec.json"))
js='''// SALARYMAN 15s promo. In After Effects: File > Scripts > Run Script File, then pick this file.
// Keep it in the same folder as "media". Install the two Inter fonts in "fonts" first.
(function () {
  var S = %s;
  function col(h) { return [parseInt(h.substr(1, 2), 16) / 255, parseInt(h.substr(3, 2), 16) / 255, parseInt(h.substr(5, 2), 16) / 255]; }
  function keys(p, ks, l, f) {
    if (!ks) return;
    var i, k, d, ein, eout, e = l.ease || [10, 80];
    if (ks.length === 1) { p.setValue(f(ks[0][1])); return; }
    for (i = 0; i < ks.length; i++) p.setValueAtTime(ks[i][0], f(ks[i][1]));
    var t = p.propertyValueType;
    var n = t === PropertyValueType.ThreeD ? 3 : (t === PropertyValueType.TwoD ? 2 : 1);
    for (k = 1; k <= p.numKeys; k++) {
      if (p.isSpatial) { var z = t === PropertyValueType.ThreeD_SPATIAL ? [0, 0, 0] : [0, 0]; p.setSpatialTangentsAtKey(k, z, z); }
      if (l.lin) { p.setInterpolationTypeAtKey(k, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR); continue; }
      ein = []; eout = [];
      for (d = 0; d < n; d++) { ein.push(new KeyframeEase(0, e[1])); eout.push(new KeyframeEase(0, e[0])); }
      p.setTemporalEaseAtKey(k, ein, eout);
    }
  }
  app.beginUndoGroup("SALARYMAN promo");
  if (!app.project) app.newProject();
  var here = File($.fileName).parent.fsName, comp = app.project.items.addComp("SALARYMAN promo 15s", S.w, S.h, 1, S.dur, S.fps), missing = [];
  function imp(n) { var f = new File(here + "/media/" + n); if (!f.exists) { missing.push(n); return null; } return app.project.importFile(new ImportOptions(f)); }
  comp.bgColor = [0, 0, 0];
  for (var i = 0; i < S.layers.length; i++) {
    var l = S.layers[i], L, g, v, it;
    if (l.kind === "text") {
      L = comp.layers.addText(l.text);
      var sp = L.property("ADBE Text Properties").property("ADBE Text Document"), td = sp.value;
      td.resetCharStyle(); td.font = l.font; td.fontSize = l.fs; td.fillColor = col(l.color); td.applyFill = true; td.applyStroke = false; td.tracking = 0;
      td.justification = l.center ? ParagraphJustification.CENTER_JUSTIFY : ParagraphJustification.LEFT_JUSTIFY; sp.setValue(td);
    } else if (l.kind === "foot") {
      it = imp("salaryman_walk_alpha.mov"); if (!it) continue;
      it.mainSource.alphaMode = AlphaMode.STRAIGHT; L = comp.layers.add(it);
      L.property("ADBE Transform Group").property("ADBE Scale").setValue([l.scale0 * 100, l.scale0 * 100]);
    } else {
      L = comp.layers.addShape();
      g = L.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group"); v = g.property("ADBE Vectors Group");
      if (l.kind === "rect") v.addProperty("ADBE Vector Shape - Rect").property("ADBE Vector Rect Size").setValue(l.size);
      else if (l.kind === "tri") {
        var s = new Shape(), w = l.size[0] / 2, h = l.size[1] / 2; s.vertices = [[0, -h], [w, h], [-w, h]]; s.closed = true;
        v.addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape").setValue(s);
      } else v.addProperty("ADBE Vector Shape - Ellipse").property("ADBE Vector Ellipse Size").setValue(l.size);
      if (l.kind === "ring") { var st = v.addProperty("ADBE Vector Graphic - Stroke"); st.property("ADBE Vector Stroke Color").setValue(col(l.color)); st.property("ADBE Vector Stroke Width").setValue(l.sw); st.property("ADBE Vector Stroke Width").expression = l.sw + " / (transform.scale[0] / 100)"; }
      else v.addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(col(l.color));
    }
    L.name = l.name; L.inPoint = l.t0; L.outPoint = Math.min(l.t1, S.dur); L.motionBlur = true;
    var T = L.property("ADBE Transform Group");
    keys(T.property("ADBE Position"), l.pos, l, function (p) { return l.center ? [S.w / 2, p[1]] : p; });
    keys(T.property("ADBE Scale"), l.scale, l, function (x) { return [x * 100, x * 100]; });
    keys(T.property("ADBE Scale"), l.scalex, l, function (x) { return [x * 100, 100]; });
    keys(T.property("ADBE Opacity"), l.op, l, function (x) { return x * 100; });
    keys(T.property("ADBE Rotate Z"), l.rot, l, function (x) { return x; });
  }
  var a = imp("salaryman_promo_music.wav"); if (a) { var A = comp.layers.add(a); A.moveToEnd(); }
  comp.openInViewer(); app.endUndoGroup();
  if (missing.length) alert("Built, but these files were not next to the script:\\n" + missing.join("\\n"));
})();
'''%json.dumps(S["layers"] and S)
open("kit/After Effects - build the promo.jsx","w").write(js)
names=["1_all_over_the_place","2_callll_home","3_pablo_ai","4_pablo_prime","5_hemingway_1999","6_logo"]; cut=[0,90,150,210,270,330,450]
rate="<rate><timebase>30</timebase><ntsc>FALSE</ntsc></rate>"
v=""
for i,n in enumerate(names):
    a,b=cut[i],cut[i+1]; d=b-a
    v+=f'<clipitem id="v{i}"><name>{n}</name><duration>{d}</duration>{rate}<start>{a}</start><end>{b}</end><in>0</in><out>{d}</out><file id="f{i}"><name>{n}.mp4</name><pathurl>media/{n}.mp4</pathurl>{rate}<duration>{d}</duration><media><video><samplecharacteristics>{rate}<width>1080</width><height>1920</height></samplecharacteristics></video></media></file></clipitem>'
f='<file id="m"><name>salaryman_promo_music.wav</name><pathurl>media/salaryman_promo_music.wav</pathurl>'+rate+'<duration>450</duration><media><audio><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics><channelcount>2</channelcount></audio></media></file>'
au="".join(f'<track><clipitem id="a{c}"><name>salaryman_promo_music</name><duration>450</duration>{rate}<start>0</start><end>450</end><in>0</in><out>450</out>{f if c==1 else "<file id=%sm%s/>"%(chr(34),chr(34))}<sourcetrack><mediatype>audio</mediatype><trackindex>{c}</trackindex></sourcetrack></clipitem></track>' for c in(1,2))
open("kit/Premiere - timeline.xml","w").write(f'<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="5"><sequence id="s"><name>SALARYMAN promo 15s</name><duration>450</duration>{rate}<media><video><format><samplecharacteristics>{rate}<width>1080</width><height>1920</height><pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format><track>{v}</track></video><audio>{au}</audio></media></sequence></xmeml>\n')
open("kit/README.txt","w").write("SALARYMAN 15 second promo, 1080 x 1920, 30 fps\n\n1. Unzip the whole folder. Install the two fonts in 'fonts'.\n2. After Effects: File > Scripts > Run Script File > 'After Effects - build the promo.jsx'. Every word, shape and move becomes an editable layer.\n3. Premiere Pro: File > Import > 'Premiere - timeline.xml'. If it asks for the media, point it at the 'media' folder.\n\nInter is licensed under the SIL Open Font License. The music is original.\n")
