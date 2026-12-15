export function roomPath(role, code, adminKey) {
   const params = new URLSearchParams({ room: code });
   if (role === "panel" && adminKey) params.set("key", adminKey);
   return `/${role}?${params}`;
}
