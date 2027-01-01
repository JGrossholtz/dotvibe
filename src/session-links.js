export const codexThreadId = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

// Providers opt into reviewed desktop routes. Never accept arbitrary handler URLs.
export const resumeLinks = new Map([
  ['codex://threads/{sessionId}', codexThreadId]
])
