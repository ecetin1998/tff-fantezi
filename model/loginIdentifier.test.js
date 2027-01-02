const fs=require('node:fs')
const assert=require('node:assert/strict')
;(async()=>{
  const {resolveLoginEmail}=await import('../lib/loginIdentifier.mjs')
  assert.equal(resolveLoginEmail(' ADMINPRO '),'dummy.pro.20261001@example.com')
  assert.equal(resolveLoginEmail('adminfree'),'dummy.free.20261001@example.com')
  for(const alias of ['emircan','baris','serhat','oguz','serdar','erdem','celil','ekin']){
    assert.equal(resolveLoginEmail(alias.toUpperCase()),alias+'.pro@fanteziligrehberi.com')
  }
  assert.equal(resolveLoginEmail(' regular@example.net '),'regular@example.net')
  for(const invalid of ['',null,{},'newuser','adminpro2','constructor','__proto__','x'.repeat(255)])assert.equal(resolveLoginEmail(invalid),null)
  const action=fs.readFileSync('app/actions.js','utf8')
  assert.match(action,/resolveLoginEmail\(formData\.get\('email'\)\)/)
  assert.match(action,/signInWithPassword\(\{email,password\}\)/)
  assert.doesNotMatch(action,/signInDummyAccount|functions\/v1\/dummy-login|generateLink|token_hash/)
  assert.doesNotMatch(fs.readFileSync('components/LoginForm.js','utf8'),/loginIdentifier/,'Resolver stays server-side')
  console.log('Existing username routes use normal Auth; invalid usernames fail closed.')
})().catch(error=>{console.error(error);process.exitCode=1})
