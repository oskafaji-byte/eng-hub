export type AuditEvent = {
  entry:number; actor:string|null; action:string; area:string; happened_at:string; record_id:string|null
}

export function denialDetails(row:AuditEvent){
  if(row.action!=='DENIED_BURST'||row.area!=='admin_api')return null
  const [version,id,n,operation,reason]=row.record_id?.split('|')??[]
  if(version!=='v1'||!id||!operation||!reason||!['5','12'].includes(n))return null
  return {id,count:Number(n),operation,reason}
}

// Input is newest entry first. Use database event times, never the device clock.
export function detectActivity(rows:AuditEvent[]) {
  const reported=new Set<string>()
  return rows.flatMap(row=>{
    if(row.area==='admin_api' && row.action==='DENIED_BURST'){
      const d=denialDetails(row)
      if(d && reported.has(d.id))return []
      if(d)reported.add(d.id)
      return [{row,count:d?.count??5,kind:'denied'}]
    }
    const sensitive=['platform_settings','discussion_settings'].includes(row.area)
    if(!sensitive && row.action!=='DELETE') return []
    if(sensitive) return [{row,count:1,kind:'settings'}]
    const count=rows.filter(other=>{
      const elapsed=Date.parse(row.happened_at)-Date.parse(other.happened_at)
      return other.entry<=row.entry && !!row.actor && other.actor===row.actor && other.action==='DELETE' && elapsed>=0 && elapsed<=300000
    }).length
    return count>=5 || row.area==='subjects' ? [{row,count,kind:count>=5?'burst':'subject'}] : []
  })
}

export function assessAlert(alert:ReturnType<typeof detectActivity>[number], rows:AuditEvent[]){
  const {row,kind,count}=alert
  const details=denialDetails(row)
  const priorDenial=!!row.actor && rows.some(other=>{
    const delta=Date.parse(row.happened_at)-Date.parse(other.happened_at)
    return (!details || denialDetails(other)?.id!==details.id) && other.entry<row.entry && other.actor===row.actor && other.action==='DENIED_BURST' && delta>=0 && delta<=600000
  })
  const level=kind==='denied'
    ? !details?'unknown':count>=12 || priorDenial?'high':['session','verification','temporary'].includes(details.reason)?'low':'medium'
    : priorDenial || kind==='burst' || kind==='subject'?'high':'medium'
  return {details,level,priorDenial} as const
}
