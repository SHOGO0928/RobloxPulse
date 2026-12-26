const ALLOWED_ORIGIN = "https://shogo0928.github.io";
const ROBLOX_SEARCH = "https://users.roblox.com/v1/users/search";
const ROBLOX_USERS = "https://users.roblox.com/v1/users/";
const ROBLOX_AVATAR = "https://thumbnails.roblox.com/v1/users/avatar-headshot";
const ROBLOX_GAMES = "https://games.roblox.com/v2/users/";

function json(data, status = 200, origin = ALLOWED_ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "public, max-age=30",
      "Vary": "Origin"
    }
  });
}

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin") || "";
    if (origin && origin !== ALLOWED_ORIGIN) return new Response("Forbidden", { status: 403 });

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400"
      }});
    }
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);

    const url = new URL(request.url);
    if (url.pathname === "/health") return json({ ok: true, service: "RobloxPulse API" });

    if (url.pathname === "/api/games") {
      const userId = (url.searchParams.get("userId") || "").trim();
      if (!/^\d{1,20}$/.test(userId)) return json({ error: "有効なユーザーIDが必要です。" }, 400);
      try {
        const gamesUrl = new URL(ROBLOX_GAMES + encodeURIComponent(userId) + "/games");
        gamesUrl.search = new URLSearchParams({ accessFilter: "Public", sortOrder: "Desc", limit: "10" });
        const response = await fetch(gamesUrl, { headers: { Accept: "application/json" } });
        if (!response.ok) return json({ error: "公開ゲームの取得に失敗しました。", upstreamStatus: response.status }, 502);
        const result = await response.json();
        const games = result.data || [];
        let iconMap = {};
        if (games.length) {
          try {
            const iconUrl = new URL("https://thumbnails.roblox.com/v1/games/icons");
            iconUrl.search = new URLSearchParams({
              universeIds: games.map(game => game.id).join(","),
              size: "256x144",
              format: "Png",
              isCircular: "false"
            });
            const iconResponse = await fetch(iconUrl, { headers: { Accept: "application/json" } });
            if (iconResponse.ok) {
              const iconData = await iconResponse.json();
              iconMap = Object.fromEntries((iconData.data || []).map(icon => [icon.targetId, icon.imageUrl]));
            }
          } catch {
            // Thumbnails are optional; keep the game list available if this request fails.
          }
        }
        return json({ games: games.map(game => ({
          id: game.id,
          rootPlaceId: game.rootPlaceId,
          name: game.name || "名称未設定",
          description: game.description || "",
          placeVisits: Number.isFinite(game.placeVisits) ? game.placeVisits : null,
          thumbnailUrl: iconMap[game.id] || ""
        })) });
      } catch {
        return json({ error: "ゲーム情報の取得中に通信エラーが発生しました。" }, 502);
      }
    }

    if (url.pathname !== "/api/search") return json({ error: "Not found" }, 404);
    const username = (url.searchParams.get("username") || "").trim();
    if (!username || username.length > 20) return json({ error: "有効なユーザー名を入力してください。" }, 400);

    try {
      const searchUrl = new URL(ROBLOX_SEARCH);
      searchUrl.search = new URLSearchParams({ keyword: username, limit: "10" });
      const searchResponse = await fetch(searchUrl, { headers: { Accept: "application/json" } });
      if (!searchResponse.ok) return json({ error: "Roblox検索APIエラー", upstreamStatus: searchResponse.status }, 502);
      const searchData = await searchResponse.json();
      const found = (searchData.data || []).find(user => (user.name || "").toLowerCase() === username.toLowerCase());
      if (!found) return json({ error: "完全一致するユーザーが見つかりませんでした。" }, 404);

      const [profileResponse, avatarResponse] = await Promise.all([
        fetch(ROBLOX_USERS + encodeURIComponent(found.id)),
        fetch(ROBLOX_AVATAR + "?" + new URLSearchParams({
          userIds: String(found.id), size: "150x150", format: "Png", isCircular: "false"
        }))
      ]);
      if (!profileResponse.ok) return json({ error: "プロフィール取得に失敗しました。" }, 502);
      const profile = await profileResponse.json();
      const avatarData = avatarResponse.ok ? await avatarResponse.json() : { data: [] };
      return json({
        found, profile, avatarUrl: avatarData.data?.[0]?.imageUrl || "",
        presence: { available: false, message: "オンライン状況は別途、公式にサポートされた認証方式の確認が必要です。" }
      });
    } catch {
      return json({ error: "API通信に失敗しました。時間をおいて再試行してください。" }, 502);
    }
  }
};