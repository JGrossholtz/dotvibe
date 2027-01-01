const paths = {
  history: 'M3 4V10H9M3 10A9 9 0 1 1 4 16M12 7V12L16 14',
  plugin: 'M8 3H4Q3 3 3 4V9A3 3 0 1 1 3 15V20Q3 21 4 21H9A3 3 0 1 0 15 21H19Q20 21 20 20V15A3 3 0 0 0 20 9V4Q20 3 19 3H15A3 3 0 1 1 9 3Z',
  home: 'M3 10 12 3 21 10V20Q21 21 20 21H15V14H9V21H4Q3 21 3 20Z',
  folder: 'M3 7V5Q3 4 4 4H9L12 7H20Q21 7 21 8V18Q21 20 19 20H5Q3 20 3 18ZM3 10H21',
  x: 'm6 6 12 12M6 18 18 6',
  minus: 'M5 12H19',
  fit: 'M9 4H4V9M15 4H20V9M20 15V20H15M9 20H4V15',
  plus: 'M5 12H19M12 5V19',
  refresh: 'M20 11A8 8 0 1 0 18 17M20 5V11H14',
  right: 'M5 12H19M13 6 19 12 13 18',
  back: 'M19 12H5M11 6 5 12 11 18',
  external: 'M5 19 19 5M6 5H19V18',
  copy: 'M10 8H19Q21 8 21 10V19Q21 21 19 21H10Q8 21 8 19V10Q8 8 10 8ZM15 5V4Q15 3 13 3H5Q3 3 3 5V13Q3 15 5 15',
  agent: 'M12 3V7M9 3H12M6 7H18Q21 7 21 10V17Q21 20 18 20H6Q3 20 3 17V10Q3 7 6 7ZM8 12V15M16 12V15M1 12V15M23 12V15',
  flow: 'M3 3H10V10H3ZM14 14H21V21H14ZM6 10V15Q6 18 9 18H14M14 6H21M17 3 21 6 17 9',
  play: 'M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z',
  save: 'M4 3H16L21 8V20Q21 21 20 21H4Q3 21 3 20V4Q3 3 4 3ZM7 3V9H16V3M7 21V14H17V21',
  trash: 'M3 6H21M9 6V3H15V6M5 6 6 21H18L19 6M10 10V17M14 10V17',
  up: 'M12 20V4M5 11 12 4 19 11',
  down: 'M12 4V20M5 13 12 20 19 13',
  transition: 'M3 6H7Q11 6 11 10V14Q11 18 15 18H21M17 14 21 18 17 22M3 2V10',
  flag: 'M5 21V4C10 0 14 8 20 4V14C14 18 10 10 5 14',
  search: 'M10 3A7 7 0 1 1 10 17A7 7 0 1 1 10 3M15 15 21 21',
  layers: 'M2 7 12 2 22 7 12 12ZM2 12 12 17 22 12M2 17 12 22 22 17',
  document: 'M5 3H14L19 8V21H5ZM14 3V8H19M9 12H15M9 16H13',
  check: 'M4 12 10 18 20 6',
  code: 'M7 7 2 12 7 17M17 7 22 12 17 17M14 4 10 20',
  list: 'M9 6H21M9 12H21M9 18H21M3 6H4M3 12H4M3 18H4'
}

export function icon(name, size = 17) {
  return pathIcon(paths[name], size)
}

export function pathIcon(path, size = 17) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"
    stroke-linejoin="round"><path d="${escape(path)}"/></svg>`
}

export function stepMarker(className, symbol, text, textColor) {
  const marker = document.createElement('span')
  marker.className = className
  marker.innerHTML = symbol + '<span>' + escape(text) + '</span>'
  if (textColor) marker.style.color = textColor
  return marker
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
    redirect: 'error',
    headers: {
      Authorization: 'Bearer ' + (sessionStorage.getItem('token') || localStorage.getItem('dotvibe')),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  })
  const data = await response.json()
  if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status })
  const session = response.headers.get('X-Dotvibe-Session')
  if (session) {
    localStorage.setItem('dotvibe', session)
    sessionStorage.removeItem('token')
  }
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
