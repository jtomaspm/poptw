export function normalizeBackend(value) {
  const url = new URL(value.trim());
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:"))
    throw new Error("Use HTTPS, or HTTP on localhost.");
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/")
    throw new Error("Enter the backend origin without a path, credentials, or query.");
  return url.origin;
}
