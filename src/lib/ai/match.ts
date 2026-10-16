export type Member = { userId: string; name: string | null; email: string | null };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/** Match an extracted owner (name and/or email) to a workspace member. Returns null when ambiguous/unknown. */
export function matchMember(name: string | null | undefined, email: string | null | undefined, members: Member[]): Member | null {
  if (email) {
    const hit = members.find((m) => m.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit;
  }
  if (!name) return null;
  const n = norm(name);
  if (!n) return null;
  const exact = members.filter((m) => m.name && norm(m.name) === n);
  if (exact.length === 1) return exact[0];
  const first = n.split(" ")[0];
  const byFirst = members.filter((m) => {
    const mn = m.name ? norm(m.name) : norm((m.email ?? "").split("@")[0]);
    return mn.split(" ")[0] === first || mn === n || mn.startsWith(n);
  });
  return byFirst.length === 1 ? byFirst[0] : null;
}
