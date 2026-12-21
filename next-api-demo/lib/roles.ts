// Staff and administrators both work on customer orders.
export function isTeamRole(role: string) {
  return role === "staff" || role === "admin";
}
