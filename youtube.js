/* Waqt: notices when you finish a video that belongs to a playlist, so the new tab can show your progress.
   It only reads the page you're on. Nothing is sent anywhere except to the extension itself. */
(() => {
  let current = "";
  const done = new Set();
  const send = msg => { try { chrome.runtime.sendMessage(msg).catch(() => {}); } catch (e) { /* extension was reloaded */ } };
  const meta = () => {
    const panel = document.querySelector("ytd-playlist-panel-renderer");
    const title = panel?.querySelector("#header-description h3 a, #header-description h3 yt-formatted-string, .title")?.textContent?.trim() || "";
    const total = panel ? panel.querySelectorAll("#items ytd-playlist-panel-video-renderer").length : 0;
    return { title, total };
  };
  setInterval(() => {
    if (location.pathname !== "/watch") return;
    const u = new URL(location.href), v = u.searchParams.get("v"), list = u.searchParams.get("list");
    if (!v || !list || list.startsWith("RD")) return; // skip auto-generated mixes
    const player = document.querySelector("#movie_player");
    if (player?.classList.contains("ad-showing")) return;
    const video = document.querySelector("video.html5-main-video") || document.querySelector("video");
    if (!video || !isFinite(video.duration) || video.duration < 20) return;
    const key = list + ":" + v;
    const videoTitle = document.title.replace(/^\(\d+\)\s*/, "").replace(/ - YouTube$/, "");
    if (key !== current) { current = key; const m = meta(); send({ type: "yt-seen", list, video: v, videoTitle, ...m }); }
    const near = video.currentTime / video.duration >= 0.8 || (video.duration - video.currentTime < 30 && video.currentTime > 60);
    if (near && !done.has(key)) { done.add(key); const m = meta(); send({ type: "yt-watched", list, video: v, videoTitle, ...m }); }
  }, 3000);
})();
