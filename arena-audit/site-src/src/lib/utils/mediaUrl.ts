// Accept absolute http(s) URLs AND our own relative hosted-media paths
// (/api/image/<file_id>, /video/<uuid>) produced by the admin media buttons.
export function isUrlish(v: string): boolean {
  if (/^\/?(api\/image|video)\//.test(v)) return true;
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}
