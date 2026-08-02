const API_KEY = "256809bdb6e0732d70a1c36c956a4a5c56c9679924ae7830fa54b57c438668fe";
const API_BASE = "https://cyapi.top/API/netease.php";

const searchInput = document.getElementById("searchInput");
const searchBtn = document.getElementById("searchBtn");
const resultArea = document.getElementById("resultArea");
const loading = document.getElementById("loading");
const toast = document.getElementById("toast");
const audio = document.getElementById("audio");
const playerCover = document.getElementById("playerCover");
const playerTitle = document.getElementById("playerTitle");
const playerArtist = document.getElementById("playerArtist");
const currentTime = document.getElementById("currentTime");
const duration = document.getElementById("duration");
const progressBar = document.getElementById("progressBar");
const progressFill = document.getElementById("progressFill");
const playPauseBtn = document.getElementById("playPauseBtn");
const playIcon = document.getElementById("playIcon");
const downloadBtn = document.getElementById("downloadBtn");
const lyricToggle = document.getElementById("lyricToggle");
const lyricPanel = document.getElementById("lyricPanel");
const lyricScroll = document.getElementById("lyricScroll");

let searchResults = [];
let currentLyric = [];
let currentPlayUrl = null;
let currentSongName = "";
let userScrolling = false;
let scrollResetTimer = null;
let currentKeyword = "";

function showLoading() {
  loading.hidden = false;
}

function hideLoading() {
  loading.hidden = true;
}

let toastTimer = null;
function showToast(msg) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 2500);
}

async function fetchJson(params) {
  const qs = new URLSearchParams(params);
  const res = await fetch(`${API_BASE}?${qs.toString()}`);
  if (!res.ok) {
    throw new Error(`请求失败 (HTTP ${res.status})`);
  }
  return res.json();
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatTime(sec) {
  if (isNaN(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function getDefaultCover() {
  return "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23e8ecf2'/><text x='50' y='62' font-size='40' text-anchor='middle'>&#127925;</text></svg>";
}

function renderResults(list) {
  resultArea.innerHTML = "";
  if (!list || list.length === 0) {
    resultArea.innerHTML = `<div class="empty">没有找到相关歌曲</div>`;
    return;
  }
  list.forEach((song, index) => {
    const card = document.createElement("div");
    card.className = "song-card";
    const cover = song.cover || getDefaultCover();
    const artists = song.artists || "未知歌手";
    card.innerHTML = `
      <img class="song-cover" src="${escapeHtml(cover)}" alt="" loading="lazy">
      <div class="song-info">
        <div class="song-name">${escapeHtml(song.name || "")}</div>
        <div class="song-artist">${escapeHtml(artists)}</div>
      </div>
      <div class="song-play">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
      </div>
    `;
    card.addEventListener("click", () => playSong(song, index));
    resultArea.appendChild(card);
  });
}

async function doSearch(keyword) {
  currentKeyword = keyword;
  showLoading();
  try {
    const data = await fetchJson({
      apikey: API_KEY,
      msg: keyword,
      type: "json",
      num: "20",
    });
    if (data && data.list) {
      searchResults = data.list;
      renderResults(data.list);
    } else if (data && Array.isArray(data)) {
      searchResults = data;
      renderResults(data);
    } else {
      throw new Error(data && data.msg ? data.msg : "解析失败");
    }
  } catch (e) {
    showToast(e.message || "搜索失败，请稍后重试");
    resultArea.innerHTML = `<div class="empty">搜索失败，请稍后重试</div>`;
  } finally {
    hideLoading();
  }
}

async function playSong(song, index) {
  showLoading();
  try {
    const data = await fetchJson({
      apikey: API_KEY,
      msg: currentKeyword,
      n: (index + 1).toString(),
      type: "json",
    });
    if (!data || !data.url) {
      throw new Error("解析失败，未获取到播放地址");
    }
    const playUrl = data.url.replace(/^http:\/\//, "https://");
    currentPlayUrl = playUrl;
    currentSongName = data.name || song.name || "歌曲";
    const artists = Array.isArray(data.artists)
      ? data.artists.map(a => a.name).join(", ")
      : song.artists || "未知歌手";

    playerTitle.textContent = currentSongName;
    playerArtist.textContent = artists;

    const cover = data.cover?.large || data.cover?.small || song.cover || getDefaultCover();
    playerCover.src = cover;

    currentLyric = parseLyric(data.lyric?.text);
    renderLyric();

    audio.src = playUrl;
    audio.play().catch(() => {
      showToast("播放失败，请重试");
    });

    playIcon.setAttribute("d", "M6 19h4V5H6v14zm8-14v14h4V5h-4z");
    highlightActive(index);
  } catch (e) {
    showToast(e.message || "解析失败，请稍后重试");
  } finally {
    hideLoading();
  }
}

function highlightActive(index) {
  document.querySelectorAll(".song-card").forEach((el, i) => {
    el.style.outline = i === index ? "2px solid #e85d75" : "";
  });
}

function parseLyric(text) {
  const lines = [];
  if (!text) return lines;
  const timeTag = /\[(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\]/g;
  text.split("\n").forEach((line) => {
    let match;
    const content = line.replace(timeTag, "").trim();
    while ((match = timeTag.exec(line)) !== null) {
      const min = parseInt(match[1], 10);
      const sec = parseInt(match[2], 10);
      const ms = parseInt((match[3] || "0").padEnd(3, "0"), 10);
      lines.push({ time: min * 60 + sec + ms / 1000, text: content });
    }
  });
  return lines.sort((a, b) => a.time - b.time);
}

function renderLyric() {
  lyricScroll.innerHTML = "";
  if (currentLyric.length === 0) {
    lyricScroll.innerHTML = `<div class="lyric-line" style="padding-top:40px">暂无歌词</div>`;
    return;
  }
  currentLyric.forEach((line) => {
    const div = document.createElement("div");
    div.className = "lyric-line";
    div.textContent = line.text || "·";
    div.dataset.time = line.time;
    div.addEventListener("click", () => seekToLyric(line.time));
    lyricScroll.appendChild(div);
  });
}

function seekToLyric(time) {
  if (!audio.src || !audio.duration) {
    showToast("请先播放歌曲");
    return;
  }
  clearTimeout(scrollResetTimer);
  userScrolling = false;
  lyricScroll.classList.add("suppress-hover");
  audio.currentTime = Math.min(time, audio.duration - 0.5);
  if (audio.paused) {
    audio.play();
  }
  updateLyric();
}

function onUserScroll() {
  clearTimeout(scrollResetTimer);
  userScrolling = true;
  scrollResetTimer = setTimeout(() => {
    userScrolling = false;
    if (lyricPanel.classList.contains("open") && audio.src) {
      updateLyric();
    }
  }, 3000);
}

function updateLyric() {
  const t = audio.currentTime;
  const lines = lyricScroll.querySelectorAll(".lyric-line");
  let activeIdx = -1;
  for (let i = 0; i < currentLyric.length; i++) {
    if (t >= currentLyric[i].time) {
      activeIdx = i;
    }
  }
  lines.forEach((el, i) => {
    el.classList.toggle("active", i === activeIdx);
  });
  if (activeIdx >= 0 && !userScrolling) {
    const el = lines[activeIdx];
    const container = lyricScroll;
    const targetTop = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
    container.scrollTo({ top: targetTop, behavior: "smooth" });
  }
}

/* 事件绑定 */
searchBtn.addEventListener("click", () => {
  const kw = searchInput.value.trim();
  if (!kw) {
    showToast("请输入歌名或歌手");
    return;
  }
  doSearch(kw);
});

searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    const kw = searchInput.value.trim();
    if (!kw) {
      showToast("请输入歌名或歌手");
      return;
    }
    doSearch(kw);
  }
});

playPauseBtn.addEventListener("click", () => {
  if (!audio.src) return;
  if (audio.paused) {
    audio.play();
  } else {
    audio.pause();
  }
});

audio.addEventListener("play", () => {
  playIcon.setAttribute("d", "M6 19h4V5H6v14zm8-14v14h4V5h-4z");
});

audio.addEventListener("pause", () => {
  playIcon.setAttribute("d", "M8 5v14l11-7z");
});

audio.addEventListener("loadedmetadata", () => {
  duration.textContent = formatTime(audio.duration);
});

audio.addEventListener("timeupdate", () => {
  currentTime.textContent = formatTime(audio.currentTime);
  if (audio.duration) {
    progressFill.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
  }
  if (lyricPanel.classList.contains("open")) {
    updateLyric();
  }
});

audio.addEventListener("ended", () => {
  playIcon.setAttribute("d", "M8 5v14l11-7z");
  currentTime.textContent = "00:00";
  progressFill.style.width = "0%";
});

progressBar.addEventListener("click", (e) => {
  if (!audio.duration) return;
  const rect = progressBar.getBoundingClientRect();
  const ratio = (e.clientX - rect.left) / rect.width;
  audio.currentTime = ratio * audio.duration;
});

lyricToggle.addEventListener("click", () => {
  lyricPanel.classList.toggle("open");
  lyricToggle.classList.toggle("active", lyricPanel.classList.contains("open"));
  if (lyricPanel.classList.contains("open") && audio.src) {
    updateLyric();
  }
});

downloadBtn.addEventListener("click", async () => {
  if (!currentPlayUrl) {
    showToast("请先选择一首歌曲");
    return;
  }
  downloadBtn.disabled = true;
  try {
    const res = await fetch(currentPlayUrl);
    if (!res.ok) throw new Error("下载失败");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${currentSongName}.mp3`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("开始下载");
  } catch (e) {
    showToast("下载失败，请重试");
  } finally {
    downloadBtn.disabled = false;
  }
});

lyricScroll.addEventListener("wheel", onUserScroll, { passive: true });
lyricScroll.addEventListener("touchmove", onUserScroll, { passive: true });
lyricScroll.addEventListener("mouseleave", () => {
  lyricScroll.classList.remove("suppress-hover");
});