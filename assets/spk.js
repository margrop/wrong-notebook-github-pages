(() => {
  const copyBtn = document.getElementById('spk-copy-btn');
  const sourceInput = document.getElementById('spk-source-url');
  const listEl = document.getElementById('spk-list');
  const updatedEl = document.getElementById('spk-updated');
  const filterButtons = Array.from(document.querySelectorAll('[data-arch-filter]'));

  let currentFilter = 'all';
  let manifestData = null;

  function formatBytes(bytes) {
    const size = Number(bytes) || 0;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  }

  function escapeHtml(text) {
    return String(text ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderList() {
    if (!listEl || !manifestData) return;
    const builds = (manifestData.builds || []).filter(
      (b) => currentFilter === 'all' || b.arch === currentFilter,
    );
    if (builds.length === 0) {
      listEl.innerHTML = '<div class="spk-panel">当前筛选条件下暂无可下载的 SPK 安装包。</div>';
      return;
    }

    const displayName = manifestData.package?.displayName?.chs || '小马错题本';
    listEl.innerHTML = builds
      .map((build) => {
        const badge = build.beta
          ? '<span class="spk-badge beta">预览版</span>'
          : '<span class="spk-badge stable">正式版</span>';
        return `<article class="spk-card">
          <div class="spk-card-head">
            <img class="spk-card-icon" src="./icons/PACKAGE_ICON_256.PNG" alt="${escapeHtml(displayName)}" width="56" height="56">
            <div class="spk-card-info">
              <h2>${escapeHtml(displayName)} ${badge}</h2>
              <p class="spk-card-meta">版本 <code>${escapeHtml(build.version)}</code> · 架构 <strong>${escapeHtml(build.archLabel)}</strong> · DSM &ge; ${escapeHtml(build.osMinVer)}</p>
            </div>
            <a class="spk-btn" href="${escapeHtml(build.link)}" target="_blank" rel="noopener noreferrer">下载 SPK (${escapeHtml(formatBytes(build.size))})</a>
          </div>
          <div class="spk-card-foot">
            <span>文件：<code>${escapeHtml(build.filename)}</code></span>
            <span>MD5：<code>${escapeHtml(build.md5)}</code></span>
          </div>
        </article>`;
      })
      .join('');
  }

  if (copyBtn && sourceInput) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(sourceInput.value);
        copyBtn.textContent = '已复制';
        setTimeout(() => {
          copyBtn.textContent = '复制源地址';
        }, 1800);
      } catch {
        sourceInput.select();
        document.execCommand('copy');
      }
    });
  }

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      filterButtons.forEach((item) => item.classList.remove('is-active'));
      btn.classList.add('is-active');
      currentFilter = btn.getAttribute('data-arch-filter') || 'all';
      renderList();
    });
  });

  fetch('./manifest.json', { cache: 'no-cache' })
    .then((resp) => {
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return resp.json();
    })
    .then((data) => {
      manifestData = data;
      if (sourceInput && data.source?.url) {
        sourceInput.value = data.source.url;
      }
      if (updatedEl && data.generatedAt) {
        const dt = new Date(data.generatedAt);
        updatedEl.textContent = Number.isNaN(dt.getTime())
          ? `清单更新时间：${data.generatedAt}`
          : `清单更新时间：${dt.toLocaleString('zh-CN')}`;
      }
      renderList();
    })
    .catch(() => {
      if (updatedEl) updatedEl.textContent = '清单加载失败';
      if (listEl) {
        listEl.innerHTML = '<div class="spk-panel">读取套件清单失败，请稍后刷新或前往 <a href="https://github.com/margrop/wrong-notebook/releases" target="_blank" rel="noopener noreferrer">GitHub Releases</a> 手动下载。</div>';
      }
    });
})();
