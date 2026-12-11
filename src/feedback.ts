// The in-game feedback form, styled like the rest of the game. The server forwards it to the owner's Google Form
// (server/src/beta.ts handleFeedback). Opened from the lobby footer, the menu panel and Settings.
import { sendFeedback } from './telemetry'
import { FEEDBACK_URL } from './links'

const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector(q) as T
let context: () => Record<string, unknown> = () => ({})
let opener: HTMLElement | null = null
let closeTimer = 0

const kind = () => document.querySelector<HTMLButtonElement>('#feedback-kinds [aria-pressed="true"]')?.dataset.kind ?? ''

export function setupFeedback(where: () => Record<string, unknown>) {
  context = where
  $<HTMLAnchorElement>('#feedback-fallback').href = FEEDBACK_URL
  $('#feedback-back').onclick = closeFeedback
  $('#feedback-done').onclick = closeFeedback
  for (const b of document.querySelectorAll<HTMLButtonElement>('#feedback-kinds button'))
    b.onclick = () => {
      for (const o of document.querySelectorAll('#feedback-kinds button')) o.setAttribute('aria-pressed', String(o === b))
      $('#feedback-note').textContent = ''
    }
  $('#feedback-form').onsubmit = async (e) => {
    e.preventDefault()
    const text = $<HTMLTextAreaElement>('#feedback-text').value.trim()
    const email = $<HTMLInputElement>('#feedback-email').value.trim()
    const note = $('#feedback-note')
    if (!kind()) { note.textContent = 'Pick what kind of feedback it is first.'; return }
    if (!text) { note.textContent = 'Write a little something first.'; $('#feedback-text').focus(); return }
    if (email && !$<HTMLInputElement>('#feedback-email').checkValidity()) { note.textContent = "That email doesn't look right. You can leave it empty."; return }
    const button = $<HTMLButtonElement>('#feedback-send')
    button.disabled = true
    note.textContent = 'Sending…'
    const ok = await sendFeedback({ kind: kind(), email, text }, context())
    button.disabled = false
    if (!ok) {
      note.innerHTML = 'Could not send it. Try again in a minute, or <a target="_blank" rel="noopener">use the web form</a>.'
      note.querySelector('a')!.href = FEEDBACK_URL
      return
    }
    note.textContent = ''
    $<HTMLTextAreaElement>('#feedback-text').value = ''
    $('#feedback').classList.add('sent')
    $('#feedback-done').focus()
    closeTimer = window.setTimeout(closeFeedback, 2600)
  }
}

export function openFeedback() {
  opener = document.activeElement as HTMLElement | null
  clearTimeout(closeTimer)
  $('#feedback').classList.remove('sent')
  $('#feedback-note').textContent = ''
  $('#feedback').hidden = false
  $<HTMLTextAreaElement>('#feedback-text').focus()
}
export function closeFeedback() {
  clearTimeout(closeTimer)
  $('#feedback').hidden = true
  opener?.focus?.()
}
export const feedbackOpen = () => !$('#feedback').hidden
