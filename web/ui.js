const paths = {
  home: 'M3 10 12 3 21 10V20Q21 21 20 21H15V14H9V21H4Q3 21 3 20Z',
  folder: 'M3 7V5Q3 4 4 4H9L12 7H20Q21 7 21 8V18Q21 20 19 20H5Q3 20 3 18ZM3 10H21',
  x: 'm6 6 12 12M6 18 18 6',
  plus: 'M5 12H19M12 5V19',
  refresh: 'M20 11A8 8 0 1 0 18 17M20 5V11H14',
  right: 'M5 12H19M13 6 19 12 13 18',
  copy: 'M10 8H19Q21 8 21 10V19Q21 21 19 21H10Q8 21 8 19V10Q8 8 10 8ZM15 5V4Q15 3 13 3H5Q3 3 3 5V13Q3 15 5 15',
  agent: 'M12 3V7M9 3H12M6 7H18Q21 7 21 10V17Q21 20 18 20H6Q3 20 3 17V10Q3 7 6 7ZM8 12V15M16 12V15M1 12V15M23 12V15',
  flow: 'M3 3H10V10H3ZM14 14H21V21H14ZM6 10V15Q6 18 9 18H14M14 6H21M17 3 21 6 17 9',
  check: 'M4 12 10 18 20 6',
  code: 'M7 7 2 12 7 17M17 7 22 12 17 17M14 4 10 20',
  list: 'M9 6H21M9 12H21M9 18H21M3 6H4M3 12H4M3 18H4'
}

export function icon(name, size = 17) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"
    stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
}

export function escape(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

if (location.hash) {
  sessionStorage.setItem('token', location.hash.slice(1))
  history.replaceState(null, '', location.pathname)
}

export async function api(path, body) {
  const response = await fetch('/api/' + path, {
    method: body === undefined ? 'GET' : 'PUT',
    headers: {
      Authorization: 'Bearer ' + sessionStorage.getItem('token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}

let timer
export function notify(message, error = false) {
  const toast = document.querySelector('#toast')
  clearTimeout(timer)
  toast.textContent = message
  toast.classList.toggle('error', error)
  toast.hidden = false
  timer = setTimeout(() => { toast.hidden = true }, error ? 7000 : 3000)
}

export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    notify('Copied to clipboard')
  } catch {
    notify('Select the text and copy it manually.', true)
  }
}
