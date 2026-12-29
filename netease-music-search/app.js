var API_KEY = "256809bdb6e0732d70a1c36c956a4a5c56c9679924ae7830fa54b57c438668fe";
var API_BASE = "https://cyapi.top/API/netease.php";

function $(id) { return document.getElementById(id); }
var searchInput = $("searchInput");
var searchBtn = $("searchBtn");
var resultArea = $("resultArea");
var loading = $("loading");
var toast = $("toast");
var audio = $("audio");
var playerCover = $("playerCover");
var playerTitle = $("playerTitle");
var playerArtist = $("playerArtist");
var currentTimeEl = $("currentTime");
var durationEl = $("duration");
var progressBar = $("progressBar");
var progressFill = $("progressFill");
var playPauseBtn = $("playPauseBtn");
var playIcon = $("playIcon");
var downloadBtn = $("downloadBtn");
var lyricToggle = $("lyricToggle");
var lyricPanel = $("lyricPanel");
var lyricScroll = $("lyricScroll");
var queryStatus = $("queryStatus");

var searchResults = [];
var currentLyric = [];
var currentPlayUrl = null;
var currentSongName = "";
var userScrolling = false;
var scrollResetTimer = null;
var currentKeyword = "";
var searching = false;
var resolving = false;
var downloading = false;

function showLoading() { loading.hidden = false; }
function hideLoading() { loading.hidden = true; }

var toastTimer = null;
function showToast(msg) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { toast.hidden = true; }, 2500);
}

function setStatus(type, html) {
  queryStatus.className = "query-status" + (type ? " " + type : "");
  queryStatus.innerHTML = html;
  queryStatus.style.display = html ? "block" : "none";
}
function statusLoading(text) {
  setStatus("", '<span class="query-spinner"></span>' + escapeHtml(text) +
    '<span class="query-dots"><span>.</span><span class="dot-2">.</span><span class="dot-3">.</span></span>');
}
function statusOk(text) { setStatus("success", escapeHtml(text)); }
function statusErr(text) { setStatus("error", escapeHtml(text)); }

function buildQuery(params) {
  var parts = [];
  for (var k in params) {
    if (Object.prototype.hasOwnProperty.call(params, k)) {
      parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(params[k]));
    }
  }
  return parts.join("&");
}

/* XHR 请求 JSON，回调 (errMsg, data) */
function fetchJson(params, callback) {
  var done = false;
  function finish(err, data) {
    if (done) return;
    done = true;
    callback(err, data);
  }
  var xhr;
  try {
    xhr = new XMLHttpRequest();
    xhr.open("GET", API_BASE + "?" + buildQuery(params), true);
    xhr.timeout = 20000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status < 200 || xhr.status >= 300) {
        finish("请求失败（HTTP " + xhr.status + "），请稍后重试");
        return;
      }
      var data;
      try {
        data = JSON.parse(xhr.responseText);
      } catch (e) {
        finish("接口返回异常，请稍后重试");
        return;
      }
      finish(null, data);
    };
    xhr.ontimeout = function () { finish("请求超时（20 秒），请检查网络后重试"); };
    xhr.onerror = function () { finish("网络错误或接口跨域被拦，请稍后重试"); };
    xhr.send();
  } catch (e) {
    finish("无法发起请求，可能接口跨域或已失效");
  }
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function pad2(n) { return (n < 10 ? "0" : "") + n; }
function formatTime(sec) {
  if (isNaN(sec) || sec < 0) sec = 0;
  return pad2(Math.floor(sec / 60)) + ":" + pad2(Math.floor(sec % 60));
}

function getDefaultCover() {
  return "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%2326344c'/><text x='50' y='62' font-size='40' text-anchor='middle'>&#127925;</text></svg>";
}

function hasClass(el, cls) {
  return (" " + el.className + " ").indexOf(" " + cls + " ") >= 0;
}
function addClass(el, cls) {
  if (!hasClass(el, cls)) el.className += (el.className ? " " : "") + cls;
}
function removeClass(el, cls) {
  el.className = (" " + el.className + " ").replace(" " + cls + " ", " ").replace(/^\s+|\s+$/g, "");
}

function renderResults(list) {
  resultArea.innerHTML = "";
  if (!list || list.length === 0) {
    resultArea.innerHTML = '<div class="empty">没有找到相关歌曲</div>';
    return;
  }
  for (var i = 0; i < list.length; i++) {
    (function (song, index) {
      var card = document.createElement("div");
      card.className = "song-card";
      var cover = song.cover || getDefaultCover();
      var artists = song.artists || "未知歌手";
      card.innerHTML =
        '<img class="song-cover" width="56" height="56" src="' + escapeHtml(cover) + '" alt="">' +
        '<div class="song-info">' +
          '<div class="song-name">' + escapeHtml(song.name || "") + "</div>" +
          '<div class="song-artist">' + escapeHtml(artists) + "</div>" +
        "</div>" +
        '<div class="song-play"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></div>';
      card.onclick = function () { playSong(song, index); };
      resultArea.appendChild(card);
    })(list[i], i);
  }
}

function doSearch(keyword) {
  if (searching) return;
  searching = true;
  currentKeyword = keyword;
  searchBtn.disabled = true;
  searchBtn.textContent = "搜索中";
  statusLoading("正在搜索「" + keyword + "」");
  var start = new Date().getTime();
  fetchJson({ apikey: API_KEY, msg: keyword, type: "json", num: "20" }, function (err, data) {
    searching = false;
    searchBtn.disabled = false;
    searchBtn.textContent = "搜 索";
    var secs = ((new Date().getTime() - start) / 1000).toFixed(1);
    if (err) {
      statusErr("搜索失败：" + err);
      showToast(err);
      resultArea.innerHTML = '<div class="empty">搜索失败，请稍后重试</div>';
      return;
    }
    var list = null;
    if (data && data.list) list = data.list;
    else if (data && Object.prototype.toString.call(data) === "[object Array]") list = data;
    if (list) {
      searchResults = list;
      renderResults(list);
      if (list.length > 0) statusOk("搜索成功 · 共 " + list.length + " 首 · 用时 " + secs + " 秒，点一首播放");
      else statusErr("没有找到「" + keyword + "」相关歌曲，换个关键词试试");
    } else {
      var msg = (data && data.msg) ? data.msg : "解析失败";
      statusErr("搜索失败：" + msg);
      showToast(msg);
      resultArea.innerHTML = '<div class="empty">搜索失败，请稍后重试</div>';
    }
  });
}

function playSong(song, index) {
  if (resolving) return;
  resolving = true;
  showLoading();
  statusLoading("正在解析「" + (song.name || "歌曲") + "」播放地址");
  fetchJson({
    apikey: API_KEY,
    msg: currentKeyword,
    n: String(index + 1),
    type: "json"
  }, function (err, data) {
    resolving = false;
    hideLoading();
    if (err) {
      statusErr("播放失败：" + err);
      showToast(err);
      return;
    }
    if (!data || !data.url) {
      var m = (data && data.msg) ? data.msg : "解析失败，未获取到播放地址";
      statusErr("播放失败：" + m);
      showToast(m);
      return;
    }
    var playUrl = String(data.url).replace(/^http:\/\//, "https://");
    currentPlayUrl = playUrl;
    currentSongName = data.name || song.name || "歌曲";
    var artists = "未知歌手";
    if (data.artists && Object.prototype.toString.call(data.artists) === "[object Array]") {
      var names = [];
      for (var i = 0; i < data.artists.length; i++) {
        if (data.artists[i] && data.artists[i].name) names.push(data.artists[i].name);
      }
      if (names.length) artists = names.join(", ");
    } else if (song.artists) {
      artists = song.artists;
    }

    playerTitle.textContent = currentSongName;
    playerArtist.textContent = artists;

    var cover = getDefaultCover();
    if (data.cover && data.cover.large) cover = data.cover.large;
    else if (data.cover && data.cover.small) cover = data.cover.small;
    else if (song.cover) cover = song.cover;
    playerCover.src = cover;

    currentLyric = parseLyric(data.lyric && data.lyric.text);
    renderLyric();

    audio.src = playUrl;
    var p = audio.play();
    if (p && p.catch) {
      p.catch(function () {
        statusErr("播放失败：浏览器拦截或音频地址失效，请重试");
        showToast("播放失败，请重试");
      });
    }
    playIcon.setAttribute("d", "M6 19h4V5H6v14zm8-14v14h4V5h-4z");
    highlightActive(index);
    statusOk("正在播放：" + currentSongName + " - " + artists);
  });
}

function highlightActive(index) {
  var cards = resultArea.getElementsByClassName("song-card");
  for (var i = 0; i < cards.length; i++) {
    if (i === index) addClass(cards[i], "active");
    else removeClass(cards[i], "active");
  }
}

function parseLyric(text) {
  var lines = [];
  if (!text) return lines;
  var rawLines = String(text).split("\n");
  for (var i = 0; i < rawLines.length; i++) {
    var line = rawLines[i];
    var content = line.replace(/\[(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\]/g, "").replace(/^\s+|\s+$/g, "");
    var timeTag = /\[(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\]/g;
    var match;
    while ((match = timeTag.exec(line)) !== null) {
      var min = parseInt(match[1], 10);
      var sec = parseInt(match[2], 10);
      var msStr = match[3] || "0";
      while (msStr.length < 3) msStr += "0";
      var ms = parseInt(msStr, 10);
      lines.push({ time: min * 60 + sec + ms / 1000, text: content });
    }
  }
  lines.sort(function (a, b) { return a.time - b.time; });
  return lines;
}

function renderLyric() {
  lyricScroll.innerHTML = "";
  if (currentLyric.length === 0) {
    lyricScroll.innerHTML = '<div class="lyric-line" style="padding-top:40px">暂无歌词</div>';
    return;
  }
  for (var i = 0; i < currentLyric.length; i++) {
    (function (line) {
      var div = document.createElement("div");
      div.className = "lyric-line";
      div.textContent = line.text || "·";
      div.onclick = function () { seekToLyric(line.time); };
      lyricScroll.appendChild(div);
    })(currentLyric[i]);
  }
}

function seekToLyric(time) {
  if (!audio.src || !audio.duration) {
    showToast("请先播放歌曲");
    return;
  }
  clearTimeout(scrollResetTimer);
  userScrolling = false;
  audio.currentTime = Math.min(time, audio.duration - 0.5);
  if (audio.paused) audio.play();
  updateLyric();
}

function onUserScroll() {
  clearTimeout(scrollResetTimer);
  userScrolling = true;
  scrollResetTimer = setTimeout(function () {
    userScrolling = false;
    if (hasClass(lyricPanel, "open") && audio.src) updateLyric();
  }, 3000);
}

function updateLyric() {
  var t = audio.currentTime;
  var lines = lyricScroll.getElementsByClassName("lyric-line");
  var activeIdx = -1;
  for (var i = 0; i < currentLyric.length; i++) {
    if (t >= currentLyric[i].time) activeIdx = i;
  }
  for (var j = 0; j < lines.length; j++) {
    if (j === activeIdx) addClass(lines[j], "active");
    else removeClass(lines[j], "active");
  }
  if (activeIdx >= 0 && !userScrolling && lines[activeIdx]) {
    var el = lines[activeIdx];
    lyricScroll.scrollTop = el.offsetTop - lyricScroll.clientHeight / 2 + el.clientHeight / 2;
  }
}

/* 事件绑定 */
function submitSearch() {
  var kw = searchInput.value.replace(/^\s+|\s+$/g, "");
  if (!kw) {
    statusErr("请输入歌名或歌手");
    showToast("请输入歌名或歌手");
    return;
  }
  doSearch(kw);
}
searchBtn.onclick = submitSearch;
searchInput.onkeydown = function (e) {
  e = e || window.event;
  if (e.key === "Enter" || e.keyCode === 13) submitSearch();
};

playPauseBtn.onclick = function () {
  if (!audio.src) {
    statusErr("请先搜索并点一首歌播放");
    return;
  }
  if (audio.paused) audio.play();
  else audio.pause();
};

audio.addEventListener("play", function () {
  playIcon.setAttribute("d", "M6 19h4V5H6v14zm8-14v14h4V5h-4z");
});
audio.addEventListener("pause", function () {
  playIcon.setAttribute("d", "M8 5v14l11-7z");
});
audio.addEventListener("loadedmetadata", function () {
  durationEl.textContent = formatTime(audio.duration);
});
audio.addEventListener("timeupdate", function () {
  currentTimeEl.textContent = formatTime(audio.currentTime);
  if (audio.duration) {
    progressFill.style.width = (audio.currentTime / audio.duration * 100) + "%";
  }
  if (hasClass(lyricPanel, "open")) updateLyric();
});
audio.addEventListener("ended", function () {
  playIcon.setAttribute("d", "M8 5v14l11-7z");
  currentTimeEl.textContent = "00:00";
  progressFill.style.width = "0%";
  statusOk("播放结束：" + currentSongName);
});
audio.addEventListener("error", function () {
  if (audio.src) {
    statusErr("播放失败：音频加载出错，地址可能已失效，请重新点歌");
    playIcon.setAttribute("d", "M8 5v14l11-7z");
  }
});

progressBar.onclick = function (e) {
  if (!audio.duration) return;
  e = e || window.event;
  var rect = progressBar.getBoundingClientRect();
  var clientX = (e.clientX !== undefined) ? e.clientX : rect.left;
  var ratio = (clientX - rect.left) / rect.width;
  if (ratio < 0) ratio = 0;
  if (ratio > 1) ratio = 1;
  audio.currentTime = ratio * audio.duration;
};

lyricToggle.onclick = function () {
  if (hasClass(lyricPanel, "open")) {
    removeClass(lyricPanel, "open");
    removeClass(lyricToggle, "active");
  } else {
    addClass(lyricPanel, "open");
    addClass(lyricToggle, "active");
    if (audio.src) updateLyric();
  }
};

downloadBtn.onclick = function () {
  if (!currentPlayUrl) {
    statusErr("请先选择一首歌曲再下载");
    showToast("请先选择一首歌曲");
    return;
  }
  if (downloading) return;
  downloading = true;
  downloadBtn.disabled = true;
  statusLoading("正在下载「" + currentSongName + "」");
  var done = false;
  function finish(ok) {
    if (done) return;
    done = true;
    downloading = false;
    downloadBtn.disabled = false;
    if (ok) {
      statusOk("开始下载：" + currentSongName + ".mp3");
      showToast("开始下载");
    } else {
      /* 跨域拦下时退回直接打开直链，长按/另存 */
      statusErr("浏览器内下载被拦，已打开直链，可长按或另存为保存");
      showToast("下载被拦，已打开直链");
      window.open(currentPlayUrl, "_blank");
    }
  }
  try {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", currentPlayUrl, true);
    xhr.responseType = "blob";
    xhr.timeout = 60000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status < 200 || xhr.status >= 300 || !xhr.response) { finish(false); return; }
      try {
        var url = window.URL.createObjectURL(xhr.response);
        var a = document.createElement("a");
        a.href = url;
        a.download = currentSongName + ".mp3";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { window.URL.revokeObjectURL(url); }, 4000);
        finish(true);
      } catch (e) {
        finish(false);
      }
    };
    xhr.ontimeout = function () { finish(false); };
    xhr.onerror = function () { finish(false); };
    xhr.send();
  } catch (e) {
    finish(false);
  }
};

lyricScroll.addEventListener("wheel", onUserScroll);
lyricScroll.addEventListener("touchmove", onUserScroll);

/* 深色/浅色切换 */
var THEME_KEY = "wyy-theme";
function applyTheme(light) {
  var cls = document.body.className.replace(/\blight\b/g, "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
  document.body.className = light ? (cls ? cls + " light" : "light") : cls;
  try { if (window.localStorage) localStorage.setItem(THEME_KEY, light ? "light" : "dark"); } catch (e) {}
}
function isLightTheme() { return /\blight\b/.test(document.body.className); }
$("themeBtn").onclick = function () { applyTheme(!isLightTheme()); };
