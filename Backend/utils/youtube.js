export const getYoutubeId = (input) => {
  if (!input) return null;

  let url;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^(www|m)\./, "");
  let id = null;

  if (host === "youtu.be") {
    id = url.pathname.slice(1);
  } else if (host === "youtube.com") {
    if (url.pathname === "/watch") {
      id = url.searchParams.get("v");
    } else {
      id = url.pathname.match(/^\/(?:embed|shorts)\/([\w-]{11})$/)?.[1];
    }
  }

  return /^[\w-]{11}$/.test(id ?? "") ? id : null; 
};