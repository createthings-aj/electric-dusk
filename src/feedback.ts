// The in-game feedback form (lobby footer and pause menu). Sends the text plus where the player was in the game.
import { sendFeedback } from './telemetry'

const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector(q) as T
let context: () => Record<string, unknown> = () => ({})
let opener: HTMLElement | null = null

export function setupFeedback(where: () => Record<string, unknown>) {
  context = where
  $('#feedback-back').onclick = closeFeedback
  $('#feedback-form').onsubmit = async (e) => {
    e.preventDefault()
    const text = $<HTMLTextAreaElement>('#feedback-text').value.trim()
    if (!text) return
    const button = $<HTMLButtonElement>('#feedback-send')
    button.disabled = true
    $('#feedback-note').textContent = 'Sending…'
    const ok = await sendFeedback(text, context())
    button.disabled = false
    if (ok) {
      $<HTMLTextAreaElement>('#feedback-text').value = ''
      $('#feedback-note').textContent = 'Thanks! Sent.'
      setTimeout(closeFeedback, 900)
    } else $('#feedback-note').textContent = 'Could not send it. Check your connection and try again in a minute.'
  }
}

export function openFeedback() {
  opener = document.activeElement as HTMLElement | null
  $('#feedback-note').textContent = ''
  $('#feedback').hidden = false
  $<HTMLTextAreaElement>('#feedback-text').focus()
}
export function closeFeedback() {
  $('#feedback').hidden = true
  opener?.focus?.()
}
export const feedbackOpen = () => !$('#feedback').hidden
