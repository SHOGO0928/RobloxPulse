const USER_SEARCH_API = "https://users.roblox.com/v1/usernames/users";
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

async function getJson(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`API error (${response.status})`);
  return response.json();
}

async function searchPlayer(username) {
  const search = await getJson(USER_SEARCH_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false })
  });

  if (!search.data || search.data.length === 0) {
    throw new Error("ユーザーが見つかりませんでした。入力したユーザー名を確認してください。");
  }

  const found = search.data[0];
  const profile = await getJson(USER_API + encodeURIComponent(found.id));
  let avatarUrl = "";

  try {
    const avatarData = await getJson(
      `${AVATAR_API}?userIds=${found.id}&size=150x150&format=Png&isCircular=false`
    );
    avatarUrl = avatarData.data?.[0]?.imageUrl || "";
  } catch (error) {
    console.warn("Avatar could not be loaded:", error);
  }

  return { found, profile, avatarUrl };
}

function renderProfile(data) {
  const { found, profile, avatarUrl } = data;
  document.querySelector("#display-name").textContent = profile.displayName || found.displayName || found.name;
  document.querySelector("#username").textContent = "@" + (profile.name || found.name);
  document.querySelector("#cover-id").textContent = "ID " + profile.id;
  document.querySelector("#user-id").textContent = profile.id;
  document.querySelector("#created").textContent = formatDate(profile.created);
  document.querySelector("#description").textContent = profile.description?.trim() || "このユーザーには自己紹介がありません。";
  document.querySelector("#avatar").src = avatarUrl;
  document.querySelector("#profile-link").href = `https://www.roblox.com/users/${profile.id}/profile`;
  document.querySelector("#verified").classList.toggle("hidden", !profile.hasVerifiedBadge);
  const presence = document.querySelector("#presence-status");
  const presenceNote = document.querySelector("#presence-note");
  presence.textContent = "取得できません";
  presence.className = "presence-locked";
  presenceNote.textContent = "2026年12月14日以降、Presence APIは認証必須です。現在のOpen Cloud APIキーはこのAPIに対応していません。";
  result.classList.remove("hidden");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = input.value.trim();
  if (!username) return;

  button.disabled = true;
  button.textContent = "Searching...";
  result.classList.add("hidden");
  showMessage("Robloxの公開APIに問い合わせています...");

  try {
    const data = await searchPlayer(username);
    renderProfile(data);
    showMessage("プロフィールを取得しました。");
  } catch (error) {
    console.error(error);
    showMessage(error.message || "検索に失敗しました。時間をおいて再度お試しください。", "error");
  } finally {
    button.disabled = false;
    button.innerHTML = 'Search <span>→</span>';
  }
});
