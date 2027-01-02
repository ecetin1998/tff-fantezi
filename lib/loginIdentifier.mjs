// Server-side routing for existing synthetic legacy accounts only.
// This resolves an identifier, never verifies a password or grants a session.
const projectAliases=new Set(['emircan','baris','serhat','oguz','serdar','erdem','celil','ekin'])
const testAliases=new Map([
  ['adminfree','dummy.free.20261001@example.com'],
  ['adminpro','dummy.pro.20261001@example.com'],
])

export function resolveLoginEmail(value){
  if(typeof value!=='string')return null
  const identifier=value.trim()
  if(!identifier||identifier.length>254)return null
  if(identifier.includes('@'))return identifier
  const alias=identifier.toLowerCase()
  if(testAliases.has(alias))return testAliases.get(alias)
  if(projectAliases.has(alias))return `${alias}.pro@fanteziligrehberi.com`
  return null
}
