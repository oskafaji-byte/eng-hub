export type AuditEvent = {
  entry:number; actor:string|null; action:string; area:string; happened_at:string; record_id:string|null
}

// Input is newest entry first. Use database event times, never the device clock.
export function detectActivity(rows:AuditEvent[]) {
  return rows.flatMap(row=>{
    const sensitive=['platform_settings','discussion_settings'].includes(row.area)
    if(!sensitive && row.action!=='DELETE') return []
    if(sensitive) return [{row,count:1,kind:'settings'}]
    const count=rows.filter(other=>{
      const elapsed=Date.parse(row.happened_at)-Date.parse(other.happened_at)
      return other.entry<=row.entry && other.actor===row.actor && other.action==='DELETE' && elapsed>=0 && elapsed<=300000
    }).length
    return count>=5 || row.area==='subjects' ? [{row,count,kind:count>=5?'burst':'subject'}] : []
  })
}
