export function isAdmin(claims){
  return Boolean(claims?.sub && claims.app_metadata?.role === 'admin')
}
