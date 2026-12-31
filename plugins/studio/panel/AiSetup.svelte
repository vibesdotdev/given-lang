<script lang="ts">
  // First-run AI / ACP setup, and editing AI settings later.
  import type { AiStatus } from '../host/state.ts'

  let { ai, canCancel = false, onSave, onCancel }: {
    ai: AiStatus
    canCancel?: boolean
    onSave: (mode: 'acp' | 'command', command: string, model: string) => Promise<string>
    onCancel?: () => void
  } = $props()

  const active = $derived(ai.ais.find((a) => a.name === ai.default) ?? ai.ais[0])
  let mode = $state<'acp' | 'command'>('acp')
  let command = $state('')
  let model = $state('')
  let saving = $state(false)
  let error = $state('')
  let initialized = $state(false)

  $effect(() => {
    if (initialized) return
    if (active) {
      mode = active.acp ? 'acp' : 'command'
      command = active.command
      model = active.model
      initialized = true
    } else if (ai.presets.length) {
      mode = ai.presets[0].acp ? 'acp' : 'command'
      command = ai.presets[0].command
      model = ai.presets[0].model ?? ''
      initialized = true
    }
  })

  function pickPreset(p: { command: string; acp: boolean; model?: string }) {
    mode = p.acp ? 'acp' : 'command'
    command = p.command
    model = p.model ?? ''
    error = ''
  }

  async function submit(e: Event) {
    e.preventDefault()
    if (!command.trim()) { error = 'Enter the command for your AI.'; return }
    saving = true
    error = ''
    const why = await onSave(mode, command.trim(), mode === 'acp' ? model.trim() : '')
    saving = false
    if (why) error = why
  }
</script>

<main class="setup">
  <h1>{ai.configured ? 'AI settings' : 'Connect an AI first'}</h1>
  <p>Given uses an ACP agent or any command that reads a question and writes an answer. Your choice is saved in <code>{ai.config || '~/.config/given/config.toml'}</code>.</p>

  {#if ai.presets.length}
    <div class="presets" role="group" aria-label="Detected on this computer">
      <span class="label">Found on this computer</span>
      <div class="chips">
        {#each ai.presets as p (p.command)}
          <button type="button" class={['chip', { chosen: command === p.command && (mode === 'acp') === p.acp }]} onclick={() => pickPreset(p)}>
            {p.label}
          </button>
        {/each}
      </div>
    </div>
  {/if}

  <form onsubmit={submit}>
    <div class="modes" role="radiogroup" aria-label="Connection type">
      <button type="button" class={['plain', { active: mode === 'acp' }]} aria-pressed={mode === 'acp'} onclick={() => (mode = 'acp')}>ACP agent</button>
      <button type="button" class={['plain', { active: mode === 'command' }]} aria-pressed={mode === 'command'} onclick={() => (mode = 'command')}>CLI command</button>
    </div>

    <label for="ai-cmd">{mode === 'acp' ? 'ACP command' : 'AI command'}</label>
    <input id="ai-cmd" bind:value={command} placeholder={mode === 'acp' ? 'e.g. agy acp' : 'e.g. claude -p --tools ""'} autocomplete="off" spellcheck="false" />

    {#if mode === 'acp'}
      <label for="ai-model">Model <span>(optional — leave empty for the agent’s default)</span></label>
      <input id="ai-model" bind:value={model} placeholder="e.g. gemini-4-carbon" autocomplete="off" spellcheck="false" />
    {/if}

    {#if error}<p class="took" role="alert">{error}</p>{/if}

    <div class="go">
      <button type="submit" disabled={saving || !command.trim()}>{saving ? 'Saving…' : ai.configured ? 'Save AI settings' : 'Save and continue'}</button>
      {#if canCancel && onCancel}<button type="button" class="plain" onclick={onCancel}>Cancel</button>{/if}
    </div>
  </form>
</main>

<style>
  .setup { grid-column: 1 / -1; display: grid; align-content: center; gap: 1rem; padding: 2rem 1.25rem; width: 100%; max-width: 36rem; margin-inline: auto; overflow: auto; color: var(--quiet); }
  h1 { margin: 0; font: 400 2rem/1.15 var(--book); letter-spacing: -.02em; color: var(--ink); }
  p { margin: 0; }
  form { display: grid; gap: .625rem; }
  label { font-weight: 600; color: var(--ink); margin-top: .25rem; }
  label span { font-weight: 400; color: var(--quiet); }
  .modes { display: flex; gap: .5rem; }
  .modes button.active { background: var(--tint); border-color: var(--go); color: var(--ink); }
  .presets { display: grid; gap: .375rem; }
  .label { font-size: .875rem; font-weight: 500; color: var(--ink); }
  .chips { display: flex; flex-wrap: wrap; gap: .375rem; }
  .chip { min-height: 2rem; padding: .25rem .75rem; font-size: .875rem; font-weight: 400; color: var(--ink); background: var(--pane); border: 1px solid var(--line); }
  .chip:hover { border-color: var(--go); background: var(--tint); }
  .chip.chosen { border-color: var(--go); background: var(--tint); font-weight: 500; }
  .go { margin-top: .5rem; }
</style>
