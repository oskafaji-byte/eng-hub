type Client = Pick<Navigator,'userAgent'|'platform'|'maxTouchPoints'> & {userAgentData?:{platform?:string}}

export function deviceClass(client:Client){
  const hints=[client.userAgentData?.platform,client.userAgent,client.platform].join(' ')
  if(/iphone|ipad|ipod|\bios\b/i.test(hints)||client.platform==='MacIntel'&&client.maxTouchPoints>1)return 'iOS'
  if(/android/i.test(hints))return 'Android'
  if(/windows|\bwin(32|64)\b/i.test(hints))return 'Windows'
  return 'Other'
}

// One tracker per student view. A reload restores a screen without opening it again.
export function viewTracker(restored:boolean){
  let last:string|undefined
  return (view:string)=>{
    if(view===last)return false
    const count=last!==undefined||!restored
    last=view
    return count
  }
}
