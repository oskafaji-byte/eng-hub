export type AuditEvent = {
  snapshotEntry?: number;
  entry: number;
  actor: string | null;
  action: string;
  area: string;
  happened_at: string;
  record_id: string | null;
};

export function denialDetails(row: AuditEvent) {
  if (row.action !== 'DENIED_BURST' || row.area !== 'admin_api') return null;
  const [version, id, n, operation, reason, encoded] = row.record_id?.split('|') ?? [];
  if (version !== 'v1' || !id || !operation || !reason || !['5', '12'].includes(n)) return null;
  const parts = (encoded || '').split(',').map((item) => {
    const [service, cause, total] = item.split(':');
    return { service, cause, total: Number(total) };
  });
  const valid = parts.every(
    (p) =>
      /^[a-z0-9-]{1,24}$/.test(p.service) &&
      /^[a-z]{1,16}$/.test(p.cause) &&
      Number.isInteger(p.total) &&
      p.total > 0,
  );
  const breakdown = valid && parts.reduce((sum, p) => sum + p.total, 0) === Number(n) ? parts : [];
  return { id, count: Number(n), operation, reason, breakdown };
}

// Input is newest entry first. Use database event times, never the device clock.
export function detectActivity(rows: AuditEvent[]) {
  // Asynchronous writes can place the 5-request snapshot after the 12-request snapshot.
  const strongest = new Map<string, AuditEvent>();
  for (const row of rows) {
    const d = denialDetails(row);
    if (!d) continue;
    const previous = strongest.get(d.id);
    if (!previous || d.count > denialDetails(previous)!.count) strongest.set(d.id, row);
  }
  const reported = new Set<string>();
  return rows.flatMap((row) => {
    if (row.area === 'admin_api' && row.action === 'DENIED_BURST') {
      const d = denialDetails(row);
      if (d && reported.has(d.id)) return [];
      if (d) reported.add(d.id);
      const snapshot = d ? strongest.get(d.id)! : row;
      return [
        {
          row: { ...snapshot, snapshotEntry: snapshot.entry, entry: row.entry },
          count: denialDetails(snapshot)?.count ?? 5,
          kind: 'denied',
        },
      ];
    }
    if (row.area==='behavior' && ['JOIN_SURGE','INVITE_SURGE','FILE_SURGE'].includes(row.action))
      return [{row,count:1,kind:'behavior'}]
    const sensitive = ['platform_settings', 'discussion_settings','eve_platform_settings','eve_discussion_settings'].includes(row.area);
    if (!sensitive && row.action !== 'DELETE') return [];
    if (sensitive) return [{ row, count: 1, kind: 'settings' }];
    const count = rows.filter((other) => {
      const elapsed = Date.parse(row.happened_at) - Date.parse(other.happened_at);
      return (
        other.entry <= row.entry &&
        !!row.actor &&
        other.actor === row.actor &&
        other.action === 'DELETE' &&
        elapsed >= 0 &&
        elapsed <= 300000
      );
    }).length;
    return count >= 5 || ['subjects','eve_subjects'].includes(row.area)
      ? [{ row, count, kind: count >= 5 ? 'burst' : 'subject' }]
      : [];
  });
}

export function assessAlert(alert: ReturnType<typeof detectActivity>[number], rows: AuditEvent[]) {
  const { row, kind, count } = alert;
  const details = denialDetails(row);
  const priorDenial =
    !!row.actor &&
    rows.some((other) => {
      const delta = Date.parse(row.happened_at) - Date.parse(other.happened_at);
      return (
        (!details || denialDetails(other)?.id !== details.id) &&
        other.entry < row.entry &&
        other.actor === row.actor &&
        other.action === 'DENIED_BURST' &&
        delta >= 0 &&
        delta <= 600000
      );
    });
  const level =
    kind === 'denied'
      ? !details
        ? 'unknown'
        : count >= 12 || priorDenial
          ? 'high'
          : ['session', 'verification', 'temporary'].includes(details.reason)
            ? 'low'
            : 'medium'
      : priorDenial || kind === 'behavior' || kind === 'burst' || kind === 'subject'
        ? 'high'
        : 'medium';
  return { details, level, priorDenial } as const;
}

export function groupAlerts(rows: AuditEvent[], seen: number) {
  const items = detectActivity(rows).map((a) => ({ ...a, ...assessAlert(a, rows) }));
  const groups = new Map<string, typeof items>();
  for (const item of items) {
    const { row, details, level, kind } = item;
    // Group by calendar day in Iraq. Similar events need not share a source.
    const day = Math.floor((Date.parse(row.happened_at) + 10800000) / 86400000);
    const key =
      kind === 'denied'
        ? JSON.stringify([day, level, details?.reason, details?.operation, row.actor, row.entry > seen])
        : String(row.entry);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  const order = { high: 0, medium: 1, unknown: 2, low: 3 };
  return [...groups.values()].sort(
    ([a], [b]) =>
      Number(b.row.entry > seen) - Number(a.row.entry > seen) ||
      order[a.level] - order[b.level] ||
      b.row.entry - a.row.entry,
  );
}
