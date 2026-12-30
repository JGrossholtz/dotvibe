module.exports = ({ type, name, input, settings, state, steps }) => {
  const title = settings.heading || 'Notes'
  const entries = state.entries || []
  if (type === 'context') {
    return { text: steps.map(step => step.title + ' — ' + step.fields.reference +
      ' (dotvibe plugin notes list)').join('\n') }
  }
  if (type === 'event') return { state: { ...state, saves: (state.saves || 0) + 1 } }
  if (name === 'add') {
    if (!input.trim()) throw new Error('Enter a note.')
    return { text: 'Note saved', state: { ...state, entries: [...entries, input] } }
  }
  return { text: [title, ...entries, 'Workflow saves: ' + (state.saves || 0)].join('\n') }
}
