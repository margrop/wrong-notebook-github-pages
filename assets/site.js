"use strict";

// 英文页面与中文页面共用本脚本，按 <html lang> 选择界面文字。
const isEnglish = document.documentElement.lang.startsWith("en");
// 英文页使用 images/en/ 下的英文界面截图；中文页随浅色/深色主题自动切换 images/ 与 images/dark/
const siteScriptUrl = document.querySelector('script[src$="site.js"]').src;
function getImageDir() {
  if (isEnglish) return "en/";
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark/" : "";
}
function getImageUrl(key) {
  return new URL(`images/${getImageDir()}${key}.webp`, siteScriptUrl).href;
}
const text = isEnglish
  ? { enlarge: (title) => `Enlarge screenshot: ${title}`, copied: "Command copied. Paste it into your terminal.", copyManually: "Press Ctrl+C / ⌘C to copy the selected command" }
  : { enlarge: (title) => `放大${title}截图`, copied: "命令已复制，可粘贴到终端运行", copyManually: "请按 Ctrl+C / ⌘C 复制已选中的命令" };

// 所有预览素材均采集于原应用；英文版使用独立的英文演示数据。
const screenshots = isEnglish ? {
  notebook: { title: "My notebook", alt: "English question cards with summaries, difficulty stars, English knowledge points and filters", description: "Filter by knowledge point, grade, mastery and A/B paper to quickly find the questions you need to review." },
  upload: { title: "Photo and text input", alt: "Photo upload, manual input, direct entry and clipboard paste on the home page", description: "Upload or drag photos, paste screenshots, or type the question. Turn on review before import to check results before saving." },
  "svg-animation": { title: "SVG animated explanation", alt: "English SVG explanation of a hexagon coloring problem, with an English counting table and player controls", description: "The solution becomes a step-by-step SVG animation with pause, seeking, replay and full screen, so you can follow at your own pace." },
  "mastery-history": { title: "Answer history and mastery", alt: "An English variant question, sample answer history and a mastery estimate", description: "Results from similar-question practice and exams are kept under the original question. Mastery is estimated from practice to guide your next review." },
  "exam-print": { title: "Exam print preview", alt: "Print preview of an English demo exam with source IDs, answer page toggle, download and print options", description: "Build practice exams around weak knowledge points, include an answer page, download HTML, or print and save as PDF from the browser." },
  "error-stats": { title: "Statistics", alt: "Charts of mistake count, mastered count, subject distribution and monthly trend", description: "Review mistake count, mastery rate, subject distribution and monthly trend; practice statistics also show accuracy and distribution." },
} : {
  notebook: { title: "我的错题本", alt: "错题卡片展示题目摘要、难度星级与知识点，并支持多维度筛选", description: "按知识点、年级、掌握情况和 A/B 卷筛选，把需要复习的题目快速找出来。" },
  upload: { title: "拍照与文字录入", alt: "首页的拍照上传、手动输入、直接录入和剪贴板粘贴入口", description: "拍照上传、拖拽图片、粘贴截图，也能输入文字。可以开启导入前人工确认，先校对再保存。" },
  "svg-animation": { title: "SVG 动画讲解", alt: "六边形染色题的 SVG 动画讲解、递推计数表与播放控制", description: "把解题过程变成分步骤的 SVG 动画，支持暂停、拖动进度、重播和全屏，按自己的节奏理解。" },
  "mastery-history": { title: "作答历史与掌握情况", alt: "题目下汇总变式题、作答历史和 AI 掌握概率评估", description: "原题下保留举一反三和试卷作答结果。根据实际练习记录评估掌握概率，辅助决定下一次复习。" },
  "exam-print": { title: "试卷打印预览", alt: "真实试卷的打印预览，包含来源 ID、答案页开关、下载与打印入口", description: "围绕薄弱知识点生成练习卷，可选答案页、下载 HTML，或通过浏览器打印、保存为 PDF。" },
  "error-stats": { title: "学习统计", alt: "错题数量、已掌握数量、科目分布和月度趋势图表", description: "回看错题数量、掌握率、学科分布与月度趋势；练习统计中还可以查看正确率和练习分布。" },
};

const previewTabs = [...document.querySelectorAll("[data-preview]")];
let currentPreview = "notebook";
const previewImage = document.getElementById("preview-image");
const previewImageButton = document.getElementById("preview-image-button");
const previewPanel = document.getElementById("preview-panel");
const previewBadge = document.getElementById("preview-badge");
const expandPreviewBtn = document.getElementById("expand-preview");
const svgDemoPlayer = document.getElementById("svg-demo-player");

// 交互式 SVG 动画 + 云端 TTS 演示播放器（仅在「动画讲解」Tab 激活时按需加载）
const demoText = isEnglish
  ? {
    play: "Play",
    pause: "Pause",
    voiceOn: "Voice: On",
    voiceOff: "Voice: Off",
    badgeLive: "Live interactive demo · Cloud TTS",
    badgeShot: "Running app · English demo data",
  }
  : {
    play: "播放",
    pause: "暂停",
    voiceOn: "语音：开",
    voiceOff: "语音：关",
    badgeLive: "真实交互演示 · 含云端真人语音",
    badgeShot: "实际应用截图 · 随主题切换",
  };

const svgDemo = (() => {
  if (!svgDemoPlayer) return null;
  const frame = document.getElementById("svg-demo-frame");
  const overlay = document.getElementById("svg-demo-overlay");
  const voiceBadge = document.getElementById("svg-demo-voice-badge");
  const playBtn = document.getElementById("svg-demo-play");
  const replayBtn = document.getElementById("svg-demo-replay");
  const seekInput = document.getElementById("svg-demo-seek");
  const timeEl = document.getElementById("svg-demo-time");
  const muteBtn = document.getElementById("svg-demo-mute");
  const rateBtn = document.getElementById("svg-demo-rate");

  const RATES = [1, 1.25, 1.5];
  let rateIdx = 0;
  let loaded = false;
  let loading = false;
  let duration = 25;
  let segments = [];
  let svgEl = null;
  let playing = false;
  let holding = false;
  let muted = false;
  let spokenIdx = -1;
  let currentAudio = null;
  let audioSpeaking = false;
  let rafId = 0;

  function fmt(s) {
    const t = Math.max(0, Math.floor(s));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  }

  function updateUI(t) {
    const clamped = Math.max(0, Math.min(duration, t));
    seekInput.value = clamped.toFixed(1);
    timeEl.textContent = `${fmt(clamped)} / ${fmt(duration)}`;
    playBtn.textContent = playing ? demoText.pause : demoText.play;
    voiceBadge.hidden = !(holding || (!playing && audioSpeaking));
  }

  function stopAudio() {
    if (currentAudio) {
      currentAudio.onended = null;
      currentAudio.onerror = null;
      currentAudio.pause();
      currentAudio = null;
    }
    audioSpeaking = false;
    holding = false;
    voiceBadge.hidden = true;
  }

  function segIndexAt(t) {
    let idx = -1;
    for (let i = 0; i < segments.length; i += 1) {
      if (t + 0.05 >= segments[i].begin) idx = i;
    }
    return idx;
  }

  function speakSegment(idx) {
    if (muted || idx < 0 || idx >= segments.length) return;
    const seg = segments[idx];
    if (!seg.audio) return;
    stopAudio();
    const url = new URL(`demo/${seg.audio}`, siteScriptUrl).href;
    const audio = new Audio(url);
    audio.playbackRate = RATES[rateIdx];
    currentAudio = audio;
    audioSpeaking = true;
    const finish = () => {
      if (currentAudio !== audio) return;
      audioSpeaking = false;
      if (holding && playing && svgEl) {
        holding = false;
        svgEl.unpauseAnimations();
        // 越过阻塞点后，立即触发下一段语音
        const nextIdx = segIndexAt(svgEl.getCurrentTime() + 0.12);
        if (nextIdx > spokenIdx && nextIdx < segments.length) {
          spokenIdx = nextIdx;
          speakSegment(nextIdx);
        }
      }
      updateUI(svgEl ? svgEl.getCurrentTime() : 0);
    };
    audio.onended = finish;
    audio.onerror = finish;
    audio.play().catch(finish);
  }

  function tick() {
    if (!playing || !svgEl) return;
    const t = svgEl.getCurrentTime();
    const curIdx = segIndexAt(t);

    // 到达下一步开始前：若当前段语音仍在播放，暂停画面等待语音读完
    const nextSeg = segments[spokenIdx + 1];
    if (!muted && audioSpeaking && nextSeg && t >= nextSeg.begin - 0.08 && !holding) {
      holding = true;
      svgEl.pauseAnimations();
      updateUI(t);
      rafId = requestAnimationFrame(tick);
      return;
    }

    if (!holding && curIdx > spokenIdx) {
      spokenIdx = curIdx;
      speakSegment(curIdx);
    }

    if (t >= duration) {
      svgEl.setCurrentTime(duration);
      svgEl.pauseAnimations();
      playing = false;
      cancelAnimationFrame(rafId);
      // 播到终点时如果最后一段还没播，补播最后一段
      if (segments.length > 0 && spokenIdx < segments.length - 1) {
        spokenIdx = segments.length - 1;
        speakSegment(spokenIdx);
      }
      updateUI(duration);
      return;
    }

    updateUI(t);
    rafId = requestAnimationFrame(tick);
  }

  function pause() {
    playing = false;
    cancelAnimationFrame(rafId);
    stopAudio();
    if (svgEl) svgEl.pauseAnimations();
    updateUI(svgEl ? svgEl.getCurrentTime() : 0);
  }

  function seek(t) {
    stopAudio();
    if (svgEl) svgEl.setCurrentTime(t);
    spokenIdx = segIndexAt(t) - 1;
    updateUI(t);
    if (playing && svgEl) {
      svgEl.unpauseAnimations();
      const idx = segIndexAt(t);
      if (idx >= 0) {
        spokenIdx = idx;
        speakSegment(idx);
      }
    }
  }

  function play() {
    if (!svgEl) return;
    overlay.hidden = true;
    if (svgEl.getCurrentTime() >= duration - 0.05) {
      svgEl.setCurrentTime(0);
      spokenIdx = -1;
    }
    playing = true;
    holding = false;
    svgEl.unpauseAnimations();
    const idx = segIndexAt(svgEl.getCurrentTime());
    if (idx > spokenIdx) {
      spokenIdx = idx;
      speakSegment(idx);
    }
    updateUI(svgEl.getCurrentTime());
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(tick);
  }

  async function ensureLoaded() {
    if (loaded || loading) return;
    loading = true;
    try {
      const metaUrl = new URL("demo/narration.json", siteScriptUrl).href;
      const meta = await fetch(metaUrl).then((r) => r.json());
      const pack = isEnglish ? meta.en : meta.zh;
      duration = meta.duration || 25;
      segments = pack.segments || [];
      seekInput.max = String(duration);
      frame.onload = () => {
        try {
          svgEl = frame.contentDocument && frame.contentDocument.querySelector("svg");
          if (svgEl) {
            svgEl.pauseAnimations();
            svgEl.setCurrentTime(0);
          }
        } catch {
          svgEl = null;
        }
        loaded = true;
        loading = false;
        updateUI(0);
      };
      frame.src = new URL(`demo/${pack.svg}`, siteScriptUrl).href;
    } catch {
      loading = false;
    }
  }

  overlay.addEventListener("click", () => {
    if (loaded) play();
    else ensureLoaded().then(() => { if (svgEl) play(); });
  });
  playBtn.addEventListener("click", () => (playing ? pause() : play()));
  replayBtn.addEventListener("click", () => {
    overlay.hidden = true;
    stopAudio();
    if (svgEl) svgEl.setCurrentTime(0);
    spokenIdx = -1;
    play();
  });
  seekInput.addEventListener("input", () => seek(Number(seekInput.value)));
  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.textContent = muted ? demoText.voiceOff : demoText.voiceOn;
    if (muted) {
      const wasHolding = holding;
      stopAudio();
      if (wasHolding && playing && svgEl) svgEl.unpauseAnimations();
    }
  });
  rateBtn.addEventListener("click", () => {
    rateIdx = (rateIdx + 1) % RATES.length;
    const r = RATES[rateIdx];
    rateBtn.textContent = `${r}×`;
    if (currentAudio) currentAudio.playbackRate = r;
  });

  return { ensureLoaded, pause };
})();

function selectPreview(key, moveFocus = false) {
  const item = screenshots[key];
  if (!item) return;
  currentPreview = key;
  for (const tab of previewTabs) {
    const selected = tab.dataset.preview === key;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && moveFocus) tab.focus();
  }
  const isLiveSvg = key === "svg-animation" && Boolean(svgDemo);
  if (svgDemoPlayer && previewImageButton) {
    svgDemoPlayer.hidden = !isLiveSvg;
    previewImageButton.hidden = isLiveSvg;
  }
  if (expandPreviewBtn) expandPreviewBtn.hidden = isLiveSvg;
  if (previewBadge) previewBadge.textContent = isLiveSvg ? demoText.badgeLive : demoText.badgeShot;
  if (isLiveSvg) {
    svgDemo.ensureLoaded();
  } else {
    if (svgDemo) svgDemo.pause();
    previewImage.src = getImageUrl(key);
    previewImage.alt = item.alt;
  }
  document.getElementById("preview-window-title").textContent = item.title;
  document.getElementById("preview-description").textContent = item.description;
  previewImageButton.setAttribute("aria-label", text.enlarge(item.title));
  previewPanel.setAttribute("aria-labelledby", `tab-${key}`);
}

// 标签支持方向键、Home 与 End，鼠标和键盘具有相同的操作能力。
function bindTabKeys(tabs, activate) {
  tabs.forEach((tab, index) => {
    tab.addEventListener("keydown", (event) => {
      let next;
      if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
      if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = tabs.length - 1;
      if (next === undefined) return;
      event.preventDefault();
      activate(tabs[next]);
      tabs[next].focus();
    });
  });
}

previewTabs.forEach((tab) => tab.addEventListener("click", () => selectPreview(tab.dataset.preview)));
bindTabKeys(previewTabs, (tab) => selectPreview(tab.dataset.preview));

const dialog = document.getElementById("image-dialog");
const dialogImage = document.getElementById("dialog-image");

let currentDialogKey = null;
function showImage(key) {
  const item = screenshots[key];
  if (!item) return;
  currentDialogKey = key;
  dialogImage.src = getImageUrl(key);
  dialogImage.alt = item.alt;
  document.getElementById("dialog-title").textContent = item.title;
  document.getElementById("dialog-description").textContent = item.description;
  dialog.showModal();
  document.body.classList.add("dialog-open");
}

function syncThemeScreenshots() {
  if (isEnglish) return;
  document.querySelectorAll("[data-image]").forEach((button) => {
    const img = button.querySelector("img");
    if (img && button.dataset.image) img.src = getImageUrl(button.dataset.image);
  });
  if (previewImage) previewImage.src = getImageUrl(currentPreview);
  if (dialog.open && currentDialogKey) dialogImage.src = getImageUrl(currentDialogKey);
}

syncThemeScreenshots();
new MutationObserver(syncThemeScreenshots).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-theme"],
});

document.querySelectorAll("[data-image]").forEach((button) => button.addEventListener("click", () => showImage(button.dataset.image)));
document.getElementById("expand-preview").addEventListener("click", () => showImage(currentPreview));
document.getElementById("preview-image-button").addEventListener("click", () => showImage(currentPreview));
document.getElementById("close-dialog").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => document.body.classList.remove("dialog-open"));
dialog.addEventListener("click", (event) => {
  // 仅点击弹窗外部的遮罩时关闭，避免点击图片或说明意外退出。
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

const installTabs = [...document.querySelectorAll("[data-install]")];
function selectInstall(tab) {
  installTabs.forEach((item) => {
    const selected = item === tab;
    item.setAttribute("aria-selected", String(selected));
    item.tabIndex = selected ? 0 : -1;
    document.getElementById(`install-panel-${item.dataset.install}`).hidden = !selected;
  });
}
installTabs.forEach((tab) => tab.addEventListener("click", () => selectInstall(tab)));
bindTabKeys(installTabs, selectInstall);

let toastTimer;
function showToast(message) {
  const toast = document.getElementById("toast");
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, 3500);
}

document.querySelectorAll("[data-copy]").forEach((button) => {
  button.addEventListener("click", async () => {
    const code = document.getElementById(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(code.textContent);
      showToast(text.copied);
    } catch {
      // 权限受限或非安全上下文时选中原文，保留可靠的手动复制方式。
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(code);
      selection.removeAllRanges();
      selection.addRange(range);
      showToast(text.copyManually);
    }
  });
});

// 未启用脚本时仍显示主体内容；增强功能就绪后才跟踪导航高亮。
if ("IntersectionObserver" in window) {
  // 只跟踪站内锚点，外部链接（如在线演示）没有对应章节。
  const navLinks = [...document.querySelectorAll('.desktop-nav a[href^="#"]')];
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      navLinks.forEach((link) => {
        const active = link.hash === `#${entry.target.id}`;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    }
  }, { rootMargin: "-15% 0px -65% 0px", threshold: 0 });
  navLinks.forEach((link) => {
    const section = document.querySelector(link.hash);
    if (section) observer.observe(section);
  });
}
