"use strict";
/* Git圈独立版：纯静态单页应用，浏览器直连 GitHub REST API。
   本项目是对小Git书（bigww41/xiaogit）的二次开发创作，代码原创重写。 */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

/* ---------- 本地存储 ---------- */
const LS = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem("gitquan:" + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem("gitquan:" + key, JSON.stringify(value)); } catch { /* 存储满时静默 */ }
  },
};

const store = {
  likes: new Set(LS.get("likes", [])),
  favorites: new Map(LS.get("favorites", [])),       // full_name -> 仓库快照
  follows: new Set(LS.get("follows", [])),
  customCategories: LS.get("customCategories", []),  // [{name, query}]
  config: LS.get("config", { githubToken: "", aiBase: "", aiKey: "", aiModel: "" }),
  lang: LS.get("lang", "zh"),                        // zh | original
};
function persist() {
  LS.set("likes", [...store.likes]);
  LS.set("favorites", [...store.favorites.entries()]);
  LS.set("follows", [...store.follows]);
  LS.set("customCategories", store.customCategories);
  LS.set("config", store.config);
  LS.set("lang", store.lang);
}

/* ---------- 分类定义 ---------- */
// query 为 GitHub 搜索语法；代理工具类用 topic 组合覆盖 Clash / v2ray / sing-box 等生态。
const CATEGORIES = [
  { id: "all", name: "全部推荐", query: "stars:>500 pushed:>2025-01-01" },
  { id: "proxy", name: "代理工具", query: "topic:clash OR topic:v2ray OR topic:sing-box OR topic:proxy OR topic:shadowsocks" },
  { id: "ai", name: "AI 与大模型", query: "topic:llm OR topic:ai-agent OR topic:machine-learning stars:>200" },
  { id: "devtools", name: "开发工具", query: "topic:developer-tools OR topic:cli OR topic:devtools stars:>200" },
  { id: "frontend", name: "前端", query: "topic:frontend OR topic:react OR topic:vue stars:>200" },
  { id: "backend", name: "后端", query: "topic:backend OR topic:api OR topic:database stars:>200" },
  { id: "selfhosted", name: "自托管", query: "topic:self-hosted OR topic:docker OR topic:homelab stars:>100" },
  { id: "security", name: "安全", query: "topic:security OR topic:privacy stars:>200" },
  { id: "learning", name: "学习资源", query: "topic:awesome OR topic:tutorial OR topic:learning stars:>500" },
  { id: "game", name: "游戏", query: "topic:game OR topic:game-engine stars:>200" },
];

const LANG_COLORS = {
  JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572A5", Go: "#00ADD8",
  Rust: "#dea584", Java: "#b07219", "C++": "#f34b7d", C: "#555555", Shell: "#89e051",
  HTML: "#e34c26", CSS: "#663399", Vue: "#41b883", Kotlin: "#A97BFF", Swift: "#F05138",
};

/* ---------- 状态 ---------- */
const state = {
  view: "discover",          // discover | hot-new | hot-stars | favorites | following | search
  categoryId: "all",
  query: "",
  page: 1,
  total: 0,
  repos: [],
  loading: false,
};

/* ---------- 工具 ---------- */
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
function fmtNum(n) {
  if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, "") + "万";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  return String(n ?? 0);
}
function daysAgo(iso) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d <= 0) return "今天";
  if (d < 30) return d + " 天前";
  if (d < 365) return Math.floor(d / 30) + " 个月前";
  return Math.floor(d / 365) + " 年前";
}
function snapshot(repo) {
  return {
    id: repo.id, full_name: repo.full_name, name: repo.name,
    owner: { login: repo.owner.login, avatar_url: repo.owner.avatar_url, html_url: repo.owner.html_url },
    html_url: repo.html_url, description: repo.description, homepage: repo.homepage,
    language: repo.language, stargazers_count: repo.stargazers_count, forks_count: repo.forks_count,
    open_issues_count: repo.open_issues_count, topics: repo.topics || [],
    license: repo.license ? { spdx_id: repo.license.spdx_id } : null,
    created_at: repo.created_at, updated_at: repo.updated_at, pushed_at: repo.pushed_at,
    archived: repo.archived, default_branch: repo.default_branch,
  };
}
function setStatus(text, isError) {
  const el = $("#status");
  el.textContent = text || "";
  el.classList.toggle("error", !!isError);
}

/* ---------- GitHub API ---------- */
async function githubFetch(path) {
  const headers = { Accept: "application/vnd.github+json" };
  if (store.config.githubToken) headers.Authorization = "Bearer " + store.config.githubToken;
  const res = await fetch("https://api.github.com" + path, { headers });
  if (res.status === 403 || res.status === 429) {
    const remaining = res.headers.get("x-ratelimit-remaining");
    const reset = res.headers.get("x-ratelimit-reset");
    if (remaining === "0" || res.status === 429) {
      const when = reset ? new Date(Number(reset) * 1000).toLocaleTimeString("zh-CN") : "稍后";
      showRateBanner(when);
      throw new Error("GitHub API 限流：请求额度已用完，约 " + when + " 恢复。在「设置」里填自己的 GitHub token 可大幅提升限额。");
    }
  }
  if (!res.ok) throw new Error("GitHub API 请求失败（HTTP " + res.status + "）");
  hideRateBanner();
  return res.json();
}
function showRateBanner(when) {
  const el = $("#rate-banner");
  el.textContent = "GitHub API 已限流，额度约 " + when + " 恢复。未填 token 时每小时约 60 次请求；点右上角「设置」填入自己的 GitHub token 可提升到约 5000 次/小时。";
  el.classList.remove("hidden");
}
function hideRateBanner() { $("#rate-banner").classList.add("hidden"); }

// 浏览器端短缓存，避免翻页/切分类重复烧额度
const apiCache = new Map();
async function searchRepos(query, page, sort) {
  const key = query + "|" + page + "|" + sort;
  const hit = apiCache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.data;
  const params = new URLSearchParams({ q: query, per_page: "30", page: String(page) });
  if (sort) { params.set("sort", sort); params.set("order", "desc"); }
  const data = await githubFetch("/search/repositories?" + params.toString());
  apiCache.set(key, { at: Date.now(), data });
  return data;
}

function currentQuery() {
  if (state.view === "search") return { query: state.query, sort: "stars", title: "搜索：" + state.queryLabel };
  if (state.view === "hot-new") {
    const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    return { query: "created:>" + since + " stars:>50", sort: "stars", title: "近期新建（近 30 天）" };
  }
  if (state.view === "hot-stars") return { query: "stars:>20000", sort: "stars", title: "精选 Star 榜" };
  const cat = allCategories().find((c) => c.id === state.categoryId) || CATEGORIES[0];
  return { query: cat.query, sort: "stars", title: cat.name };
}
function allCategories() {
  return CATEGORIES.concat(store.customCategories.map((c, i) => ({
    id: "custom-" + i, name: c.name, query: c.query, custom: true,
  })));
}

/* ---------- 列表加载与渲染 ---------- */
async function loadList(reset) {
  if (state.loading) return;
  if (reset) { state.page = 1; state.repos = []; }
  const { query, sort, title } = currentQuery();
  $("#view-title").textContent = title;

  if (state.view === "favorites") {
    state.repos = [...store.favorites.values()];
    state.total = state.repos.length;
    renderCards();
    $("#result-meta").textContent = state.total ? "共 " + state.total + " 个收藏（本地保存）" : "";
    setStatus(state.total ? "" : "还没有收藏。点卡片上的「收藏」就会出现在这里。");
    $("#load-more").classList.add("hidden");
    return;
  }
  if (state.view === "following") {
    state.repos = [];
    renderCards();
    $("#result-meta").textContent = "";
    if (!store.follows.size) { setStatus("还没有关注作者。在卡片或详情里点「关注作者」。"); return; }
    state.loading = true;
    setStatus("正在加载关注作者的项目…");
    try {
      const owners = [...store.follows].slice(0, 10);
      const q = owners.map((o) => "user:" + o).join(" OR ");
      const data = await searchRepos(q, 1, "updated");
      state.repos = data.items.map(snapshot);
      state.total = data.total_count;
      renderCards();
      setStatus("");
      $("#result-meta").textContent = "关注 " + store.follows.size + " 位作者，显示其最近更新项目";
    } catch (e) { setStatus(e.message, true); }
    state.loading = false;
    $("#load-more").classList.add("hidden");
    return;
  }

  state.loading = true;
  setStatus(state.page === 1 ? "加载中…" : "加载更多…");
  try {
    const data = await searchRepos(query, state.page, sort);
    state.total = data.total_count;
    state.repos = state.repos.concat(data.items.map(snapshot));
    renderCards();
    setStatus("");
    $("#result-meta").textContent = "共约 " + fmtNum(state.total) + " 个项目";
    $("#load-more").classList.toggle("hidden", state.repos.length >= Math.min(state.total, 1000));
  } catch (e) {
    setStatus(e.message, true);
    $("#load-more").classList.add("hidden");
  }
  state.loading = false;
}

function cardHtml(repo) {
  const liked = store.likes.has(repo.full_name);
  const fav = store.favorites.has(repo.full_name);
  const followed = store.follows.has(repo.owner.login);
  const topics = (repo.topics || []).slice(0, 6)
    .map((t) => '<button class="topic" data-topic="' + esc(t) + '" type="button">#' + esc(t) + "</button>").join("");
  const lang = repo.language
    ? '<span><span class="lang-dot" style="background:' + (LANG_COLORS[repo.language] || "#999") + '"></span>' + esc(repo.language) + "</span>"
    : "";
  const translated = store.lang === "zh" ? cachedTranslation(repo.full_name) : null;
  return '<article class="card" data-repo="' + esc(repo.full_name) + '">'
    + '<div class="card-head"><img class="avatar" src="' + esc(repo.owner.avatar_url) + '" alt="" loading="lazy">'
    + '<span class="card-owner">' + esc(repo.owner.login) + "</span></div>"
    + '<h3 class="card-title">' + esc(repo.name) + "</h3>"
    + (translated ? '<p class="card-translated">' + esc(translated) + "</p>" : "")
    + '<p class="card-desc">' + esc(repo.description || "（暂无描述）") + "</p>"
    + (topics ? '<div class="topics">' + topics + "</div>" : "")
    + '<div class="card-meta"><span>★ ' + fmtNum(repo.stargazers_count) + "</span><span>⑂ " + fmtNum(repo.forks_count)
    + "</span>" + lang + "<span>更新 " + daysAgo(repo.pushed_at) + "</span></div>"
    + '<div class="card-actions">'
    + '<button class="action-btn' + (liked ? " on" : "") + '" data-action="like" type="button">' + (liked ? "♥ 已赞" : "♡ 点赞") + "</button>"
    + '<button class="action-btn' + (fav ? " on" : "") + '" data-action="fav" type="button">' + (fav ? "★ 已收藏" : "☆ 收藏") + "</button>"
    + '<button class="action-btn' + (followed ? " on" : "") + '" data-action="follow" type="button">' + (followed ? "已关注" : "关注作者") + "</button>"
    + "</div></article>";
}
function renderCards() {
  $("#cards").innerHTML = state.repos.map(cardHtml).join("");
}

/* ---------- 模型翻译与深读（用户自备 key，本地缓存 7 天） ---------- */
const AI_CACHE_KEY = "aiCache";
const AI_CACHE_TTL = 7 * 24 * 3600 * 1000;
function aiCache() { return LS.get(AI_CACHE_KEY, {}); }
function cachedTranslation(fullName) {
  const entry = aiCache()[fullName];
  if (entry && Date.now() - entry.at < AI_CACHE_TTL) return entry.titleZh || null;
  return null;
}
function hasAiConfig() {
  return !!(store.config.aiBase && store.config.aiKey && store.config.aiModel);
}
async function aiChat(messages) {
  const base = store.config.aiBase.replace(/\/+$/, "");
  const res = await fetch(base + "/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + store.config.aiKey,
    },
    body: JSON.stringify({ model: store.config.aiModel, messages, temperature: 0.3 }),
  });
  if (!res.ok) throw new Error("模型接口请求失败（HTTP " + res.status + "），请检查设置里的地址、key、模型名与跨域（CORS）支持。");
  const data = await res.json();
  const text = data.choices && data.choices[0] && data.choices[0].message
    ? data.choices[0].message.content : "";
  if (!text) throw new Error("模型接口返回为空。");
  return text;
}
// 生成中文一句话标题 + 详情六段，写入 7 天本地缓存
async function aiDeepRead(repo) {
  const meta = [
    "仓库：" + repo.full_name,
    "描述：" + (repo.description || "无"),
    "语言：" + (repo.language || "未知") + "；Star：" + repo.stargazers_count + "；Fork：" + repo.forks_count,
    "Topics：" + (repo.topics || []).join(", "),
    "许可：" + (repo.license ? repo.license.spdx_id : "未声明"),
    "创建：" + repo.created_at + "；最近推送：" + repo.pushed_at + "；归档：" + !!repo.archived,
    "主页：" + (repo.homepage || "无"),
  ].join("\n");
  const prompt = "你是开源项目中文解读助手。根据下面的 GitHub 仓库元数据，用中文输出严格 JSON（不要 markdown 代码块），字段："
    + "titleZh（一句话中文简介，30字内）、what（它是什么）、canDo（能做什么，字符串数组）、"
    + "cannotDo（不能做什么·边界，字符串数组）、forWhom（适合谁）、install（安装方式，基于元数据的通用建议，不编造具体命令时说明以 README 为准）、"
    + "activity（活跃度判断）。信息不足处明说未标注，不要编造。\n\n" + meta;
  const text = await aiChat([{ role: "user", content: prompt }]);
  let parsed;
  try {
    parsed = JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
  } catch { throw new Error("模型返回不是合法 JSON，可重试或换模型。"); }
  const cache = aiCache();
  cache[repo.full_name] = { at: Date.now(), ...parsed };
  LS.set(AI_CACHE_KEY, cache);
  return cache[repo.full_name];
}

/* ---------- 详情六段（无 key 时用元数据拼基础版） ---------- */
function activityText(repo) {
  if (repo.archived) return "仓库已归档（archived），作者已停止维护，慎用。";
  const days = Math.floor((Date.now() - new Date(repo.pushed_at).getTime()) / 86400000);
  let level;
  if (days <= 30) level = "活跃：最近 30 天内有推送。";
  else if (days <= 180) level = "较活跃：半年内有推送。";
  else if (days <= 365) level = "低活跃：超过半年未推送，选用前看 issue 回复情况。";
  else level = "疑似停更：超过一年未推送。";
  return level + "创建于 " + repo.created_at.slice(0, 10) + "，最近推送 " + daysAgo(repo.pushed_at)
    + "，开放 issue " + fmtNum(repo.open_issues_count) + " 个。";
}
function basicSections(repo) {
  const topics = (repo.topics || []).join("、");
  return {
    what: (repo.description || "仓库未填写描述。")
      + (repo.language ? "主要语言 " + repo.language + "。" : "")
      + (topics ? "标签：" + topics + "。" : ""),
    canDo: ["具体功能以仓库 README 为准（点上方「在 GitHub 打开」查看）。",
      repo.homepage ? "有项目主页：" + repo.homepage : "未标注项目主页。"],
    cannotDo: ["未配置模型时无法生成边界分析；以下为元数据层面的提醒。",
      repo.license ? "许可为 " + repo.license.spdx_id + "，商用前核对条款。" : "未声明开源许可，默认保留所有权利，复用代码前先联系作者。"],
    forWhom: "Star " + fmtNum(repo.stargazers_count) + "、Fork " + fmtNum(repo.forks_count)
      + "。是否适合你，结合语言栈与 README 快速开始判断。",
    install: "通用方式：git clone " + repo.html_url + ".git 后按 README 操作。具体安装步骤以仓库文档为准。",
    activity: activityText(repo),
  };
}
function sectionsHtml(s) {
  const list = (arr) => Array.isArray(arr)
    ? "<ul>" + arr.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>"
    : "<p>" + esc(arr) + "</p>";
  return '<div class="section"><h3>它是什么</h3><p>' + esc(s.what) + "</p></div>"
    + '<div class="section"><h3>能做什么</h3>' + list(s.canDo) + "</div>"
    + '<div class="section"><h3>不能做什么 · 边界</h3>' + list(s.cannotDo) + "</div>"
    + '<div class="section"><h3>适合谁</h3><p>' + esc(s.forWhom) + "</p></div>"
    + '<div class="section"><h3>安装方式</h3><p>' + esc(s.install) + "</p></div>"
    + '<div class="section"><h3>活跃度判断</h3><p>' + esc(s.activity) + "</p></div>";
}

let detailRepo = null;
function openDetail(repo) {
  detailRepo = repo;
  const liked = store.likes.has(repo.full_name);
  const fav = store.favorites.has(repo.full_name);
  const followed = store.follows.has(repo.owner.login);
  const cached = aiCache()[repo.full_name];
  const useAi = store.lang === "zh" && cached && Date.now() - cached.at < AI_CACHE_TTL;
  $("#detail-body").innerHTML =
    '<div class="detail-head"><img class="avatar" src="' + esc(repo.owner.avatar_url) + '" alt="">'
    + '<div><h2 class="detail-title" id="detail-title">' + esc(repo.full_name) + "</h2>"
    + '<div class="detail-sub">作者 ' + esc(repo.owner.login) + " · 创建 " + repo.created_at.slice(0, 10) + "</div></div></div>"
    + (useAi && cached.titleZh ? '<p class="card-translated">' + esc(cached.titleZh) + "</p>" : "")
    + '<p class="detail-desc">' + esc(repo.description || "（暂无描述）") + "</p>"
    + ((repo.topics || []).length
      ? '<div class="topics">' + repo.topics.map((t) => '<button class="topic" data-topic="' + esc(t) + '" type="button">#' + esc(t) + "</button>").join("") + "</div>"
      : "")
    + '<div class="detail-stats"><span>★ ' + fmtNum(repo.stargazers_count) + "</span><span>⑂ " + fmtNum(repo.forks_count)
    + "</span><span>Issue " + fmtNum(repo.open_issues_count) + "</span>"
    + (repo.language ? "<span>" + esc(repo.language) + "</span>" : "")
    + "<span>" + (repo.license ? esc(repo.license.spdx_id) : "无许可声明") + "</span>"
    + "<span>最近推送 " + daysAgo(repo.pushed_at) + "</span></div>"
    + '<div class="detail-actions">'
    + '<a href="' + esc(repo.html_url) + '" target="_blank" rel="noopener">在 GitHub 打开</a>'
    + (repo.homepage ? '<a href="' + esc(repo.homepage) + '" target="_blank" rel="noopener">项目主页</a>' : "")
    + '<button data-action="like" class="' + (liked ? "on" : "") + '" type="button">' + (liked ? "♥ 已赞" : "♡ 点赞") + "</button>"
    + '<button data-action="fav" class="' + (fav ? "on" : "") + '" type="button">' + (fav ? "★ 已收藏" : "☆ 收藏") + "</button>"
    + '<button data-action="follow" class="' + (followed ? "on" : "") + '" type="button">' + (followed ? "已关注作者" : "关注作者") + "</button>"
    + '<button id="detail-ai" type="button">' + (hasAiConfig() ? "中文深读（模型生成）" : "中文深读（需先在设置填模型 key）") + "</button>"
    + "</div>"
    + '<div id="detail-sections">' + sectionsHtml(useAi ? cached : basicSections(repo)) + "</div>"
    + '<p class="ai-note">' + (useAi
      ? "以上六段由你配置的模型生成，本地缓存 7 天；与仓库 README 不一致时以 README 为准。"
      : "以上六段由仓库元数据拼成基础版。在「设置」填入 OpenAI 兼容接口与 key 后，可生成中文深读（本地缓存 7 天）。")
    + "</p>";
  $("#detail-overlay").classList.remove("hidden");
  const aiBtn = $("#detail-ai");
  aiBtn.addEventListener("click", async () => {
    if (!hasAiConfig()) { openSettings(); return; }
    aiBtn.disabled = true;
    aiBtn.textContent = "生成中…";
    try {
      const result = await aiDeepRead(repo);
      $("#detail-sections").innerHTML = sectionsHtml(result);
      aiBtn.textContent = "重新生成中文深读";
      renderCards(); // 卡片标题翻译同步出现
    } catch (e) {
      aiBtn.textContent = "生成失败，点此重试";
      alert(e.message);
    }
    aiBtn.disabled = false;
  });
}
function closeDetail() { $("#detail-overlay").classList.add("hidden"); detailRepo = null; }

/* ---------- 点赞 / 收藏 / 关注 ---------- */
function toggleAction(action, repo) {
  if (action === "like") {
    store.likes.has(repo.full_name) ? store.likes.delete(repo.full_name) : store.likes.add(repo.full_name);
  } else if (action === "fav") {
    store.favorites.has(repo.full_name)
      ? store.favorites.delete(repo.full_name)
      : store.favorites.set(repo.full_name, snapshot(repo));
  } else if (action === "follow") {
    store.follows.has(repo.owner.login) ? store.follows.delete(repo.owner.login) : store.follows.add(repo.owner.login);
  }
  persist();
  renderCards();
  if (detailRepo && detailRepo.full_name === repo.full_name) openDetail(repo);
  if (state.view === "favorites" || state.view === "following") loadList(true);
}

/* ---------- 分类栏 / 视图 / 搜索 ---------- */
function renderCategories() {
  $("#category-list").innerHTML = allCategories().map((c) =>
    '<button class="category-btn' + (state.view === "discover" && state.categoryId === c.id ? " active" : "")
    + '" data-category="' + esc(c.id) + '" type="button">' + esc(c.name) + "</button>"
  ).join("");
}
function switchView(view) {
  state.view = view;
  $$(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  renderCategories();
  loadList(true);
}
function doSearch(raw) {
  const text = raw.trim();
  if (!text) return;
  state.view = "search";
  state.queryLabel = text;
  // #topic 语法：#clash -> topic:clash；其余按关键词全文搜索
  state.query = text.startsWith("#")
    ? "topic:" + text.slice(1).trim().toLowerCase().replace(/\s+/g, "-")
    : text + " in:name,description,topics";
  $$(".nav-btn").forEach((b) => b.classList.remove("active"));
  renderCategories();
  loadList(true);
}

/* ---------- 设置 ---------- */
function openSettings() {
  $("#cfg-github-token").value = store.config.githubToken || "";
  $("#cfg-ai-base").value = store.config.aiBase || "";
  $("#cfg-ai-key").value = store.config.aiKey || "";
  $("#cfg-ai-model").value = store.config.aiModel || "";
  $("#settings-msg").textContent = "";
  $("#settings-overlay").classList.remove("hidden");
}
function closeSettings() { $("#settings-overlay").classList.add("hidden"); }
function saveSettings() {
  store.config = {
    githubToken: $("#cfg-github-token").value.trim(),
    aiBase: $("#cfg-ai-base").value.trim(),
    aiKey: $("#cfg-ai-key").value.trim(),
    aiModel: $("#cfg-ai-model").value.trim(),
  };
  persist();
  apiCache.clear();
  $("#settings-msg").textContent = "已保存到本地浏览器。";
  setTimeout(closeSettings, 500);
}

/* ---------- 事件绑定 ---------- */
function init() {
  renderCategories();
  $("#lang-toggle").textContent = store.lang === "zh" ? "中文" : "原文";
  loadList(true);

  $("#brand").addEventListener("click", () => switchView("discover"));
  $$(".nav-btn").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.view)));
  $("#category-list").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-category]");
    if (!btn) return;
    state.categoryId = btn.dataset.category;
    switchView("discover");
  });
  $("#add-category").addEventListener("click", () => {
    const name = prompt("自定义标签名称（如：我的工具箱）");
    if (!name) return;
    const query = prompt("搜索条件：关键词或 #topic（如 #self-hosted），也可写 GitHub 搜索语法", "#");
    if (!query) return;
    const q = query.trim().startsWith("#")
      ? "topic:" + query.trim().slice(1).toLowerCase().replace(/\s+/g, "-")
      : query.trim();
    store.customCategories.push({ name: name.trim(), query: q });
    persist();
    state.categoryId = "custom-" + (store.customCategories.length - 1);
    switchView("discover");
  });

  $("#search-btn").addEventListener("click", () => doSearch($("#search-input").value));
  $("#search-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") doSearch(e.target.value);
  });
  $("#load-more").addEventListener("click", () => { state.page += 1; loadList(false); });

  // 卡片点击：按钮优先，其次 topic，最后打开详情
  $("#cards").addEventListener("click", (e) => {
    const card = e.target.closest(".card");
    if (!card) return;
    const repo = state.repos.find((r) => r.full_name === card.dataset.repo);
    if (!repo) return;
    const topicBtn = e.target.closest("[data-topic]");
    if (topicBtn) { doSearch("#" + topicBtn.dataset.topic); return; }
    const actionBtn = e.target.closest("[data-action]");
    if (actionBtn) { toggleAction(actionBtn.dataset.action, repo); return; }
    openDetail(repo);
  });
  $("#detail-body").addEventListener("click", (e) => {
    if (!detailRepo) return;
    const topicBtn = e.target.closest("[data-topic]");
    if (topicBtn) { closeDetail(); doSearch("#" + topicBtn.dataset.topic); return; }
    const actionBtn = e.target.closest("[data-action]");
    if (actionBtn) toggleAction(actionBtn.dataset.action, detailRepo);
  });
  $("#detail-close").addEventListener("click", closeDetail);
  $("#detail-overlay").addEventListener("click", (e) => { if (e.target.id === "detail-overlay") closeDetail(); });

  $("#settings-btn").addEventListener("click", openSettings);
  $("#settings-close").addEventListener("click", closeSettings);
  $("#settings-overlay").addEventListener("click", (e) => { if (e.target.id === "settings-overlay") closeSettings(); });
  $("#settings-save").addEventListener("click", saveSettings);
  $("#settings-clear-cache").addEventListener("click", () => {
    LS.set(AI_CACHE_KEY, {});
    $("#settings-msg").textContent = "翻译缓存已清除。";
    renderCards();
  });

  // 中文 / 原文切换：中文显示已缓存的模型翻译，无缓存时保持原文并提示
  $("#lang-toggle").addEventListener("click", () => {
    store.lang = store.lang === "zh" ? "original" : "zh";
    persist();
    $("#lang-toggle").textContent = store.lang === "zh" ? "中文" : "原文";
    renderCards();
    if (store.lang === "zh" && !hasAiConfig()) {
      setStatus("中文模式：已生成过深读的项目会显示中文简介；未配置模型 key 时其余保持原文。点「设置」可配置。");
    } else if (store.lang === "original") {
      setStatus("");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeDetail(); closeSettings(); }
  });
}
document.addEventListener("DOMContentLoaded", init);
