import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export async function roster(home, handler = '') {
  const folder = join(home, 'catalog/roster')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'plugin.json'), JSON.stringify({
    name: 'Roster', version: '1', context: true,
    projectTab: { title: 'Team', icon: 'M1 1L12 12' },
    assignments: {
      heading: 'People', create: 'New person', save: 'Save person', saved: 'Person saved',
      label: 'Seat', title: 'Seats', add: 'Add seat', newInstance: 'New seat', instanceName: 'Seat name',
      description: 'Choose a seat.', icon: 'M2 3L8 9',
      textColor: '#2547a2', supervisorTextColor: '#864319'
    }
  }))
  await writeFile(join(folder, 'index.cjs'), handler || `module.exports = request => {
    if (JSON.stringify(request).includes('Private text')) throw Error('Unexpected disclosure')
    if (request.type === 'editor') return {
      fields: [{ key: 'team', label: 'Team color', stepOverride: true, options: [{ value: 'blue', label: 'Blue' }] }]
    }
    if (request.type === 'profile') {
      if (request.name === 'Reserved') throw Error('Choose a different person.')
      return { metadata: { team: request.values.team || 'blue' } }
    }
    if (request.type === 'context') return { text: request.steps.map(step => step.instance).join(' ') }
    throw Error('Unexpected call')
  }`)
}
