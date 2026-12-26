const API_BASE = "https://robloxpulse.s-sawano-2025.workers.dev";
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
  return new Intl.DateTimeFormat("ja-JP", { year: "numeric", month: "long", day: "numeric" }).format(date);
}
function formatNumber(value) {
  return Number.isFinite(value) ? new Intl.NumberFormat("ja-JP").format(value) : "—";
}
async function apiGet(path, params) {
  const url = new URL(path, API_BASE);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  const response = await fetch(url, { method: "GET", headers: { Accept: "application/json" } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `API通信エラー (${response.status})`);
  return data;
}
async function searchPlayer(username) {
  const data = await apiGet("/api/search", { username });
  if (!data.profile || !data.found) throw new Error("APIからプロフィール情報を受け取れませんでした。");
  return data;
}
async function searchGames(userId) {
  return apiGet("/api/games", { userId });
}
function renderGames(games) {
  const list = document.querySelector("#games-list");
  const note = document.querySelector("#games-note");
  list.replaceChildren();
  if (!Array.isArray(games) || games.length === 0) {
    note.textContent = "公開されている作成ゲームは見つかりませんでした。";
    return;
  }
  note.textContent = `公開ゲーム ${games.length} 件`;
  for (const game of games) {
    const card = document.createElement("a");
    card.className = "game-item";
    card.href = game.rootPlaceId ? `https://www.roblox.com/games/${encodeURIComponent(game.rootPlaceId)}` : "https://www.roblox.com";
    card.target = "_blank";
    card.rel = "noopener noreferrer";
    if (game.thumbnailUrl) {
      const thumbnail = document.createElement("img");
      thumbnail.className = "game-thumbnail";
      thumbnail.src = game.thumbnailUrl;
      thumbnail.alt = "";
      thumbnail.loading = "lazy";
      thumbnail.onerror = () => thumbnail.remove();
      card.append(thumbnail);
    }
    const details = document.createElement("div");
    details.className = "game-details";
    const info = document.createElement("div");
    info.className = "game-info";
    const title = document.createElement("b");
    title.textContent = game.name || "名称未設定";
    const description = document.createElement("p");
    description.textContent = game.description || "説明はありません。";
    info.append(title, description);
    const visits = document.createElement("span");
    visits.className = "game-visits";
    visits.textContent = `Visits  ${formatNumber(game.placeVisits)}`;
    details.append(info, visits);
    card.append(details);
    list.append(card);
  }
}
function renderProfile(data) {
  const { found, profile, avatarUrl, presence } = data;
  document.querySelector("#display-name").textContent = profile.displayName || found.displayName || found.name;
  document.querySelector("#username").textContent = "@" + (profile.name || found.name);
  document.querySelector("#cover-id").textContent = "ID " + profile.id;
  document.querySelector("#user-id").textContent = profile.id;
  document.querySelector("#created").textContent = formatDate(profile.created);
  document.querySelector("#description").textContent = profile.description?.trim() || "このユーザーには自己紹介がありません。";
  const avatar = document.querySelector("#avatar");
  if (avatarUrl) avatar.src = avatarUrl; else avatar.removeAttribute("src");
  document.querySelector("#profile-link").href = `https://www.roblox.com/users/${profile.id}/profile`;
  document.querySelector("#verified").classList.toggle("hidden", !profile.hasVerifiedBadge);
  const presenceStatus = document.querySelector("#presence-status");
  const presenceNote = document.querySelector("#presence-note");
  if (presence?.available && Number.isInteger(presence.userPresenceType)) {
    const statuses = ["Offline", "Online", "In Game", "In Studio"];
    presenceStatus.textContent = statuses[presence.userPresenceType] || "Unknown";
    presenceStatus.className = presence.userPresenceType === 0 ? "presence-locked" : "presence-online";
    presenceNote.textContent = presence.lastLocation || "Roblox Presence";
  } else {
    presenceStatus.textContent = "未取得";
    presenceStatus.className = "presence-locked";
    presenceNote.textContent = presence?.message || "Robloxのオンライン状況APIは認証が必要です。ログインCookieやAPIキーをここに入力しないでください。";
  }
  result.classList.remove("hidden");
  document.querySelector("#games-note").textContent = "公開ゲームを読み込んでいます...";
  document.querySelector("#games-list").replaceChildren();
}
form.addEventListener("submit", async event => {
  event.preventDefault();
  const username = input.value.trim();
  if (!username) return;
  button.disabled = true;
  button.textContent = "Searching...";
  result.classList.add("hidden");
  showMessage("RobloxPulse APIで検索しています...");
  try {
    const data = await searchPlayer(username);
    renderProfile(data);
    showMessage("プロフィールを取得しました。ゲーム情報を読み込んでいます...");
    try {
      const gamesData = await searchGames(data.profile.id);
      renderGames(gamesData.games);
      showMessage("プロフィールと公開ゲームを取得しました。");
    } catch (gamesError) {
      console.error(gamesError);
      document.querySelector("#games-note").textContent = "ゲーム情報を取得できませんでした。時間をおいて再度お試しください。";
      showMessage("プロフィールは取得できましたが、ゲーム情報の取得に失敗しました。");
    }
  } catch (error) {
    console.error(error);
    showMessage(error.message || "検索に失敗しました。時間をおいて再度お試しください。", "error");
  } finally {
    button.disabled = false;
    button.innerHTML = 'Search <span>→</span>';
  }
});