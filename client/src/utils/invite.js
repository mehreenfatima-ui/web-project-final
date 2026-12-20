// Finds the invite code in what a person pastes: the full link, "/join/CODE", or just the 8-character code.
export function extractInviteCode(text) {
  const t = String(text ?? "").trim();
  if (!t) return null;
  const inLink = t.match(/\/join\/([A-Za-z0-9_-]{8})(?![A-Za-z0-9_-])/);
  if (inLink) return inLink[1];
  return /^[A-Za-z0-9_-]{8}$/.test(t) ? t : null;
}
