// Renderer creation takes place during module evaluation, before fighter loading starts.
import('./game').catch((error: unknown) => {
  const graphicsUnavailable = error instanceof Error && error.name === 'ArenaGraphicsError'
  const status = document.querySelector<HTMLElement>('.rules')!
  status.setAttribute('role', 'alert')
  status.textContent = graphicsUnavailable
    ? 'This game needs WebGL 2. Turn on graphics acceleration in your browser and restart it, or try another desktop browser.'
    : 'The arena could not start. Reload this page to try again.'
  for (const selector of ['.fighters', '.kit-brief', '.config', '.under', '.fighter-id']) {
    document.querySelector<HTMLElement>(selector)!.style.display = 'none'
  }
  const retry = document.querySelector<HTMLButtonElement>('#start')!
  retry.textContent = 'Reload game'
  retry.disabled = false
  retry.onclick = () => location.reload()
  console.error(error)
})
