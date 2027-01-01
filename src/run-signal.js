// The CLI returns a receipt through the provider's command channel. Only the
// daemon that issued the ticket can act on it after the supervisor finishes.
export function runSignal([ticket, action, exit, ...extra]) {
  const valid = action === 'advance' ? exit && /^[a-zA-Z0-9_-]+$/.test(exit)
    : (action === 'pause' || action === 'delegate') && exit === undefined
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(ticket) || !valid || extra.length) {
    throw new Error('Use dotvibe run signal TICKET pause, delegate or advance EXIT.')
  }
  return 'dotvibe signal ' + [ticket, action, exit].filter(Boolean).join(' ')
}
