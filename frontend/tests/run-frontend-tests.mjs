import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

const vite = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});

try {
  const { DEMO_PROJECT, useProjectStore } = await vite.ssrLoadModule(
    "/src/store/useProjectStore.ts"
  );
  const { getMediaUrl } = await vite.ssrLoadModule("/src/types/project.ts");
  const { default: App } = await vite.ssrLoadModule("/src/App.tsx");
  const { ProjectManager } = await vite.ssrLoadModule(
    "/src/components/ProjectManager.tsx"
  );
  const { StyleSidebar } = await vite.ssrLoadModule(
    "/src/components/StyleSidebar.tsx"
  );
  const { TapSyncMode } = await vite.ssrLoadModule(
    "/src/components/TapSyncMode.tsx"
  );
  const { WaveformEditor } = await vite.ssrLoadModule(
    "/src/components/WaveformEditor.tsx"
  );

  test("getMediaUrl encodes project ID and filenames safely", () => {
    assert.equal(
      getMediaUrl("proj_01", "original.mp3"),
      "/media/proj_01/original.mp3"
    );
    assert.equal(
      getMediaUrl("proj_01", "bài hát.wav"),
      "/media/proj_01/b%C3%A0i%20h%C3%A1t.wav"
    );
    assert.equal(getMediaUrl("proj_01", null), null);
    assert.equal(getMediaUrl("proj_01", undefined), null);
  });

  test("useProjectStore initializes with Song Ca demo project", () => {
    useProjectStore.getState().setProject(DEMO_PROJECT, true);
    const state = useProjectStore.getState();
    assert.equal(state.isDemo, true);
    assert.equal(state.project.lines.length, 3);
    assert.deepEqual(
      state.project.lines.map((l) => l.singer),
      ["male", "female", "duet"]
    );
    assert.equal(state.isDirty, false);
  });

  test("updateWordTiming enforces minimum 0.05s duration and non-negative start", () => {
    useProjectStore.getState().setProject(DEMO_PROJECT, true);
    useProjectStore.getState().updateWordTiming(0, 0, -1.5, 0.01);
    let w = useProjectStore.getState().project.lines[0].words[0];
    assert.equal(w.start, 0);
    assert.equal(w.end, 0.05);
    assert.equal(useProjectStore.getState().isDirty, true);

    useProjectStore.getState().updateWordTiming(0, 1, 2.5, 2.4);
    w = useProjectStore.getState().project.lines[0].words[1];
    assert.equal(w.start, 2.5);
    assert.equal(w.end, 2.55);
  });

  test("setLineSinger cycles duet roles cleanly and marks dirty", () => {
    useProjectStore.getState().setProject(DEMO_PROJECT, true);
    useProjectStore.getState().setLineSinger(0, "female");
    assert.equal(useProjectStore.getState().project.lines[0].singer, "female");
    assert.equal(useProjectStore.getState().isDirty, true);
    useProjectStore.getState().setLineSinger(0, "duet");
    assert.equal(useProjectStore.getState().project.lines[0].singer, "duet");
  });

  test("updateStyle syncs malePrimaryColor/primaryColor and updates visualizer", () => {
    useProjectStore.getState().setProject(DEMO_PROJECT, true);
    useProjectStore.getState().updateStyle({
      malePrimaryColor: "#123456",
      femalePrimaryColor: "#FF00AA",
      duetPrimaryColor: "#FFEE00",
      marginV: 140,
      enableVisualizer: false,
    });
    const s = useProjectStore.getState().project.style;
    assert.equal(s.malePrimaryColor, "#123456");
    assert.equal(s.primaryColor, "#123456");
    assert.equal(s.femalePrimaryColor, "#FF00AA");
    assert.equal(s.duetPrimaryColor, "#FFEE00");
    assert.equal(s.marginV, 140);
    assert.equal(s.enableVisualizer, false);
  });

  test("importLyricsText preserves Vietnamese lines and resets selection", () => {
    useProjectStore.getState().setProject(DEMO_PROJECT, true);
    useProjectStore.getState().selectWord(2, 3);
    useProjectStore
      .getState()
      .importLyricsText("Dòng một tiếng Việt\n\nDòng hai karaoke  vui ");
    const st = useProjectStore.getState();
    assert.equal(st.project.lines.length, 2);
    assert.deepEqual(
      st.project.lines[0].words.map((w) => w.text),
      ["Dòng", "một", "tiếng", "Việt"]
    );
    assert.equal(st.selectedLineIndex, 0);
    assert.equal(st.selectedWordIndex, 0);
  });

  test("mixRatio and masterVolume clamp strictly to [0, 1]", () => {
    const st = useProjectStore.getState();
    st.setMixRatio(-0.5);
    assert.equal(useProjectStore.getState().mixRatio, 0);
    st.setMixRatio(1.8);
    assert.equal(useProjectStore.getState().mixRatio, 1);

    st.setMasterVolume(-1);
    assert.equal(useProjectStore.getState().masterVolume, 0);
    st.setMasterVolume(2.5);
    assert.equal(useProjectStore.getState().masterVolume, 1);
  });

  test("setProject defaults mixRatio to 0.5 when instrumental track exists", () => {
    useProjectStore.getState().setProject(
      {
        ...DEMO_PROJECT,
        id: "proj_real",
        audioOriginal: "original.mp3",
        audioInstrumental: "instrumental.wav",
      },
      false
    );
    const st = useProjectStore.getState();
    assert.equal(st.isDemo, false);
    assert.equal(st.mixRatio, 0.5);
  });

  test("SSR smoke: App renders Studio Editor, Canvas, Mixer, Waveform & StyleSidebar cleanly", () => {
    useProjectStore.getState().setProject(DEMO_PROJECT, true);
    const html = renderToStaticMarkup(React.createElement(App));
    assert.match(html, /Karaoke Studio/);
    assert.match(html, /<canvas/);
    assert.match(html, /Trộn âm:/);
    assert.match(html, /Waveform Editor/);
    assert.match(html, /Tap-to-Sync/);
    assert.match(html, /Style &amp; Hiệu ứng/);
    assert.match(html, /Sóng nhạc \(Visualizer\)/);
  });

  test("SSR smoke: ProjectManager renders upload form & project list cleanly", () => {
    const html = renderToStaticMarkup(
      React.createElement(ProjectManager, { onOpenEditor: () => {} })
    );
    assert.match(html, /Tạo Project Karaoke mới/);
    assert.match(html, /File nhạc gốc/);
    assert.match(html, /Lời bài hát/);
    assert.match(html, /Ảnh \/ Video nền/);
    assert.match(html, /Mở Demo mẫu/);
  });

  test("SSR smoke: TapSyncMode renders Space instructions and active word spotlight", () => {
    useProjectStore.getState().setProject(DEMO_PROJECT, true);
    const html = renderToStaticMarkup(
      React.createElement(TapSyncMode, {
        getCurrentTime: () => 0,
        onSeek: () => {},
        onPlay: () => {},
      })
    );
    assert.match(html, /Space/);
    assert.match(html, /Chào/);
    assert.match(html, /1 \/ 18/);
  });

  test("SSR smoke: WaveformEditor renders Duet singer badges (Nam, Nữ, Song ca) and inspector", () => {
    useProjectStore.getState().setProject(DEMO_PROJECT, true);
    const html = renderToStaticMarkup(
      React.createElement(WaveformEditor, {
        getCurrentTime: () => 0,
        onSeek: () => {},
      })
    );
    assert.match(html, /Tinh chỉnh từ đang chọn/);
    assert.match(html, />Nam</);
    assert.match(html, />Nữ</);
    assert.match(html, />Song ca</);
  });

  test("SSR smoke: StyleSidebar renders presets, duet color pickers, and marginV slider", () => {
    useProjectStore.getState().setProject(DEMO_PROJECT, true);
    const html = renderToStaticMarkup(React.createElement(StyleSidebar));
    assert.match(html, /Neon Studio/);
    assert.match(html, /Karaoke Cổ điển/);
    assert.match(html, /Hoàng hôn/);
    assert.match(html, /Vị trí lề dưới/);
    assert.match(html, /Màu quét chế độ Song ca/);
  });

  let passed = 0;
  let failed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`PASS: ${t.name}`);
      passed++;
    } catch (err) {
      console.error(`FAIL: ${t.name}\n`, err);
      failed++;
    }
  }
  console.log(`\nFrontend tests summary: ${passed}/${tests.length} passed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
} finally {
  await vite.close();
}
