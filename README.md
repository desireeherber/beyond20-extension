# Beyond20 Roll20 Interceptor

A Firefox add-on that intercepts rolls sent by the [Beyond20](https://beyond20.here-for-more.info/) extension to Roll20 and reformats them before they reach the chat.

## Behavior

- Rolls originating from an **NPC sheet** are intercepted: the original message is suppressed and a reformatted version is sent to Roll20 chat instead. The reformatted message always includes the full description text of the ability, attack, spell, or item alongside the attack roll, damage roll, or save DC.
- Rolls from **player character sheets** are forwarded to Roll20 completely unchanged.

NPC sheets are detected via the message's `attack-source` field (`monster-action` etc.), when the character is flagged as NPC/monster, or when the character name matches the configurable NPC name list in the add-on options.

## How it works

- On `dndbeyond.com`, Beyond20 dispatches a `Beyond20_roll` DOM `CustomEvent` carrying the full roll request (the same mechanism owl20 uses on VTT pages). `ddb.js` captures it and sends it to `background.js`, which forwards it to every open Roll20 tab via `tabs.sendMessage`.
- `content.js` on `*.roll20.net` receives the roll and, if it is an NPC roll (detected via `attack-source` containing `monster`/`npc`, `character.type` being `Monster`/`Vehicle`, or the character name matching the options-page list) that carries an attack roll, save DC, or damage, posts the full `description` as a second, plain-text chat message ~800ms later (after the original message), driving the same `#textchat-input` textarea and send button that Beyond20 uses.
- Player-character rolls and rolls whose template already shows the description (traits, spell cards) produce no extra message.

## Install (temporary, for development)

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. "Load Temporary Add-on" and select `manifest.json`.

## Debug log

The options page has a **Download debug log from active Roll20 tab** button. With a Roll20 campaign tab active, clicking it saves a `b20i-debug-log.txt` file from that tab containing every intercepted/forwarded Beyond20 message with its full payload — useful for reporting what the add-on actually sees.

## Configure

Open the add-on's options page and list NPC character names, one per line, that should be treated as NPC sheets even if the message does not flag them.
