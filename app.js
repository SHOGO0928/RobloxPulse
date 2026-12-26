const PROXY = "https://proxy.cors.dev/";
const USER_SEARCH_API = "https://users.roblox.com/v1/users/search";
const USER_API = "https://users.roblox.com/v1/users/";
const AVATAR_API = "https://thumbnails.roblox.com/v1/users/avatar-headshot";

const form = document.querySelector("#search-form");
const input = document.querySelector("#username-input");
const button = document.querySelector("#search-button");
const message = document.querySelector("#message");
const result = document.querySelector("#profile-result");

function showMessage(text, type = "") {
  message.textContent = text;
  message.className = type ? `message ${type}` : "message";
}

function formatDate(value) {
  if (!value) return "Unknown";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return new Intl.DateTimeFormat("ja-JP", {
    year: "numeric", month: "long", day: "numeric"
  }).format(date);
}

// Roblox Web API responses do not provide browser CORS headers.
// This proxy is used only for public GET requests; never send secrets or cookies.
async function getJson(url) {
  const response = await fetch(PROXY + url);
  if (response.status === 429) {
    throw new Error("アクセスが集中しています。少し待ってから再検索してください。");
  }
  if (!response.ok) {
    throw new Error(`API通信エラー (${response.status})`);
  }
  return response.json();
}

async function searchPlayer(username) {
  const searchUrl = new URL(USER_SEARCH_API);
  searchUrl.search = new URLSearchParams({ keyword: username, limit: "10" });
  const search = await getJson(searchUrl.href);

  const users = Array.isArray(search.data) ? search.data : [];
  const found = users.find(user =>
    (user.name || "").toLowerCase() === username.toLowerCase()
  );

  if (!found) {
    throw new Error("完全一致するユーザーが見つかりません。正確なユーザー名を確認してください。");
  }

  const profileUrl = USER_API + encodeURIComponent(found.id);
  const avatarUrl = new URL(AVATAR_API);
  avatarUrl.search = new URLSearchParams({
    userIds: String(found.id),
    size: "150x150",
    format: "Png",
    isCircular: "false"
  });

  const [profile, avatarData] = await Promise.all([
    getJson(profileUrl),
    getJson(avatarUrl.href).catch(error => {
      console.warn("Avatar could not be loaded:", error);
      return { data: [] };
    })
  ]);

  return {
    found,
    profile,
    avatarUrl: avatarData.data?.[0]?.imageUrl || ""
  };
}

function renderProfile(data) {
  const { found, profile, avatarUrl } = data;
  document.querySelector("#display-name").textContent =
    profile.displayName || found.displayName || found.name;
  document.querySelector("#username").textContent = "@" + (profile.name || found.name);
  document.querySelector("#cover-id").textContent = "ID " + profile.id;
  document.querySelector("#user-id").textContent = profile.id;
  document.querySelector("#created").textContent = formatDate(profile.created);
  document.querySelector("#description").textContent =
    profile.description?.trim() || "このユーザーには自己紹介がありません。";

  const avatar = document.querySelector("#avatar");
  if (avatarUrl) avatar.src = avatarUrl;
  else avatar.removeAttribute("src");

  document.querySelector("#profile-link").href =
    `https://www.roblox.com/users/${profile.id}/profile`;
  document.querySelector("#verified").classList.toggle("hidden", !profile.hasVerifiedBadge);

  const presence = document.querySelector("#presence-status");
  const presenceNote = document.querySelector("#presence-note");
  if (presence && presenceNote) {
    presence.textContent = "未取得";
    presence.className = "presence-locked";
    presenceNote.textContent =
      "オンライン状況の取得は別の認証対応が必要です。ログインCookieやAPIキーは入力しないでください。";
  }

  result.classList.remove("hidden");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = input.value.trim();
  if (!username) return;

  button.disabled = true;
  button.textContent = "Searching...";
  result.classList.add("hidden");
  showMessage("Robloxの公開プロフィールを検索しています...");

  try {
    const data = await searchPlayer(username);
    renderProfile(data);
    showMessage("プロフィールを取得しました。");
  } catch (error) {
    console.error(error);
    showMessage(
      error.message || "検索に失敗しました。時間をおいて再度お試しください。",
      "error"
    );
  } finally {
    button.disabled = false;
    button.innerHTML = 'Search <span>→</span>';
  }
});
