module.exports = ({ name, input }) => {
  if (!/^[a-z][a-z0-9-]*$/.test(input)) throw new Error('Enter a lowercase agent name.')
  const folder = 'agents/' + input
  const path = folder + '/AGENT.md'
  const original = 'Review the change.\n'
  const file = name === 'create'
    ? { path, text: original }
    : { path, previous: original, text: 'Review the change and its tests.\n' }
  return { directories: [folder + '/reports'], files: [file], text: 'Saved .vibe/' + path }
}
