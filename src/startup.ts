// Renderer creation takes place during module evaluation, before fighter loading starts.
import('./game').catch((error: unknown) => {
  const graphicsUnavailable = error instanceof Error && error.name === 'ArenaGraphicsError'
  const status = document.querySelector<HTMLElement>('.rules')!
  status.setAttribute('role', 'alert')
  status.textContent = graphicsUnavailable
    ? 'This game needs 3D graphics (WebGL 2). Ask a grown-up to turn on graphics acceleration in the browser settings, or try another browser on a computer.'
    : 'The arena could not start. Reload this page to try again.'
  for (const selector of ['.fighters', '.kit-brief', '.config', '.fighter-id', '#tutorial-start']) {
    document.querySelector<HTMLElement>(selector)!.style.display = 'none'
  }
  const retry = document.querySelector<HTMLButtonElement>('#start')!
  retry.textContent = 'Try again'
  retry.disabled = false
  retry.onclick = () => location.reload()
  console.error(error)
})
