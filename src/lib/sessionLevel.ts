// Display gate only. Server checks the bearer token independently.
export function sessionLevel(jwt:string){
  try{
    const segment=jwt.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')
    return JSON.parse(atob(segment)).aal
  }catch{return null}
}
