module.exports = ({ type, name, state }) => {
  const events = state.events ?? []
  if (type === 'event') return { state: { events: [...events, name] } }
  if (type === 'view') return { text: events.join(',') }
  throw new Error('Unsupported request.')
}
