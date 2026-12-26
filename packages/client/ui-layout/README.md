---
description: "HELM workbench shell: sidebar, tabs and history, home conversation, inbox, project folders, palette, existing conversation slots, detail panels, and theme presentation."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-layout

English | [中文](README.zh.md)

## Summary

This package provides the HELM personal workbench over real project files and the existing conversation. AppFrame owns viewport measurement, shell overlays, and the floating Agent detail panel; HelmShell owns navigation and reading. The theme presenter projects palette, content font size, and document metadata.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

The top bar opens Home, My projects, To confirm and All tools. Shortcuts and more toggles the sidebar with pins, files, conversations and tabs. The account menu opens API settings, preferences and schedules. The palette (⌘K) includes tools, full-text document matches, projects, conversations and page aliases. Tabs, pins and the sidebar state persist in localStorage. Open tabs restore only while the remember preference is on. ⌘K opens a palette over pages, projects, documents (with Host full-text matches) and conversations, matching conversations by their sidebar labels (「项目 · 主线」) as well as Session search hits. ⌘N shows the home conversation, ⌘T opens it as a new tab next to the active one, ⌘W closes the active tab (or the foreground dialog), ⌘[ / ⌘] step history and ⌘\\ toggles the sidebar. These are `ctx.shortcuts` commands registered by this plugin (`LZX.*` and `sidebar.left.toggle`), so Desktop's native keyboard bridge and Web input reach them. Web uses Mod+Alt for all but Mod+\\, and Esc closes the narrow-window drawer locally. In-page links (folder cards, document cards, conversation rows, inbox rows, breadcrumbs) replace the active tab when it is home, a fixed page or a project folder, and open a tab otherwise or with ⌘/Ctrl-click. Sidebar, pin and palette entries always show or open a tab. Back and forward swap a replaced tab back into its position.

Home lists the three projects with the latest file or chat activity. The resume button prioritizes pending revisions, then the latest chat or document. The composer retains attachments, model selection, write mode and memory. Linking a project copies plain text into an empty draft. References and attachments stay in the original conversation. Project and document sessions reserve the linked home draft. The project overview keeps stages, file cards, decisions, evidence, requirements, todos and threads. Project navigation also exposes documents, decisions, assets, development briefs and acceptance notes. Briefs and checklists use finalized versions without pending revisions or subsequent edits. The user can copy the result, prepare a conversation or save a new document.

Project overview lets users assign a primary document and skip suggestions. Multiple candidates require a choice. Stage progress tracks documents only. The [delivery worksheet](src/client/pages/DeliveryBoard.tsx) derives tasks and cases from finalized paragraphs. Save progress retains observations for that release. If another window saved first, copy local edits before reloading. Sign-off requires the business owner’s confirmation. Earlier results appear only for comparison.

**API settings** opens the provider editor. Meetings accepts pasted notes or shows the signed-in Feishu name and reads the last 7 or 30 days of events and Minutes. Changing the period clears only the list. Import appends a summary and action items to the editable notes. Radar matches keywords against public feed and GitHub release titles and sources. Weekly groups current document and record metadata by project for this week or last week. Saving a meeting or report creates a separate project file and refuses a duplicate name. The method map groups thirteen commands into five stages. [Local source review](src/client/source-review.ts) reports relative locations and symbols from a selected folder. Review the draft before sending. Automations displays schedules and the latest result from the [Host](../../bundle/web-app/README.md#use-this-package). Each schedule supports manual, reminder, draft and automatic modes.

The conversation renders once. [ChatHost](src/client/ChatHost.tsx) moves its element into whichever tab shows it, so tab switches never remount the composer. Session selection goes through `aipm-open-project` to ui-workspace with `newSession`, `sessionId`, `main`, `draft`, `replaceDraft`, `submit` and an echoed `requestId`. A fresh home conversation clears any unsent draft left in a reused blank Session; the project folder composer sends its text into the main thread (`submit`), while home suggestions only prefill. LZX composers hide the conversation's permission control and session header; the write-mode control below the composer, LZX's chat head and the document side head replace them. Home lets the / and @ menus open over the greeting on a solid surface, and a blank document conversation keeps its composer at the bottom of the side column. Below the home, conversation, document and project folder composers, the control row switches the Host write mode and shows the scope; it wraps in narrow columns. Later features replace seats in [helm-extensions](src/client/helm-extensions.tsx) (document view, stage strip, memory page, inbox memory section, project memory card, composer memory menu, home memory note) instead of editing the shell.

The memory tab reads `/aipm/memory` through one shared store ([memory-api](src/client/memory-api.ts)) that re-reads on Host `memory` and `projects` changes. It lists suggestions waiting for confirmation (editable, 记住 / 忽略), then personal memory and each project's memory grouped by type with source and date; items can be edited, forgotten with an undo toast, and added per section, and recently forgotten items can be restored. Its header switches `memorySuggest` and `memoryOff`; the footer names the Markdown file of the selected section. The inbox lists the same suggestions and counts them into its badge, the project folder's memory card previews the first items, and the composer's 记忆 menu shows what the conversation carries and toggles `skipSession` for the Session a home, conversation or document tab shows; other tabs show no conversation, so the toggle waits for one. `aipm-memory-focus` selects a project's section. In the transcript, ui-chat renders the logged `helm-memory` snapshot as one 「带上记忆」 row.

Empty documents and placeholder templates open in Discussion. Compare places existing text beside the conversation. During review, it pairs each original passage with a numbered suggestion and moves the conversation below. Narrow windows stack the text and suggestions. Document keeps word-level inline changes. Switching views preserves edits and unsent messages. Narrow tables group cells by option or record. Expand a table to read it in a dialog.

Use Preview draft on a completed reply to edit a copy. Use draft writes to an empty document. Append to end preserves existing text. Discarding a preview leaves the file unchanged. Read-only mode, pending revisions and version conflicts block adoption. Prepare draft fills the composer for you to send.

New file changes take priority over a draft preview. Rejecting them restores the preview. After acceptance the previous text stays available to copy while the page is open.

「和 HELM 改」 opens a topic Session in the project workspace, opened with a draft on first use and remembered per document in localStorage (a remembered Session that no longer exists starts a new one). The new conversation leaves the linked home Session intact. While blank, an existing Markdown or text document's conversation offers review, structure and concision suggestions that put a request naming the document in the composer. Accept or reject changes individually, or process all remaining changes together. Choices can be undone until the last decision, when `/aipm/decide` receives `allow`, or `allow` with the merged text for partial acceptance. A new-file proposal is one addition hunk. The toolbar shows 草稿 / 已定稿 / 修改未定稿, finalizes the current content through `/aipm/finalize` (disabled while revisions are open, with a decision selection for each PRD release, then prefilling a memory-suggestion request when suggestions are on), lists retained versions read-only, and toggles a Markdown editor that saves through `/aipm/mutate` with the starting version on toggle, ⌘S and tab exit. PRD files add a 评审 tab that prefills a review request. HTML, image and PDF files keep the sandboxed preview beside the conversation. Opening a missing stage starts a conversation with that stage’s method and questions. Read-only mode shows a notice instead. The tab keeps the planned file name until the first save.

Stroke icons come from the prototype's icon map. Rename, trash, restore and permanent deletion keep the v1 confirmation dialogs.

The root keeps the `main`, `rightbar`, `shell.bottom`, and `shell.overlay` slots. The hidden legacy sidebar keeps its settings portal mounted. Global-panel selection and the existing conversation continue to use `ctx.layout`; the workbench supplies the visible navigation.

<a id="window-chrome-seat"></a>
### Window-chrome seat

On macOS the sidebar's top row leaves 78px for the traffic lights, and the top bar takes that inset while the sidebar is collapsed. The top bar marks draggable space with `data-window-drag`; controls remain clickable. The root overlay clearance variables retain the platform titlebar and native-fullscreen behavior. `shell.leading` remains registered for compatibility but is not rendered by this frame.

### Theme presentation

The presenter consumes resolved theme snapshots and projects them onto the document: `html { color-scheme }` for native UA chrome, `body[data-ds-dark-theme]` from the active color scheme, the theme's alias tokens and `--dsh-content-font-size` as inline variables on body, and one owned `<meta name="theme-color">` whose content follows the computed body background. Disposing the presenter removes its metadata node with its other global writes.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

`selectPanel(id)` validates the live `main` registry. `beginNavigation()` aborts superseded navigation without cancelling underlying Session creation. The root store separates panel selection from viewport and detail-panel measurements. AppFrame measures its own box with ResizeObserver and a cancellable animation frame, and releases both on unmount.

Project opening, draft insertion, conversation search, and model settings use DOM events handled by their existing owners. ui-layout does not value-import ui-workspace. The workbench refetches `/aipm/state` on each `/aipm/events` change notification and every 15 seconds; it retains content when reads fail. Host fields added for v3 decode to empty defaults when an older Host omits them. Existing Agent detail panels render in the floating rightbar slot, which is unavailable below 640px. The independent title component projects the active Session title. Theme updates remain event-driven pure DOM writes.

Project conversations add a thread row (main thread, topics, New topic, project folder) above the existing Session header.

<a id="further-exploration"></a>
## Further Exploration

Read these pages when the layout surface is not enough. They move from the frame to the columns it renders and the theme it presents.

- [ui-sidebar](../ui-sidebar/README.md) — occupies the `sidebar` column and its seats.
- [ui-conversation](../ui-conversation/README.md) — occupies the `main` key `conversation`.
- [ui-sidebar-right](../ui-sidebar-right/README.md) — occupies the `rightbar` column with one docking surface per session.
- [ui-theme](../ui-theme/README.md) — the theme seam whose resolved snapshots the presenter consumes.
- [Web client architecture](../../../docs/subsystems/web-client.md) — how browser plugin rows load and register slots.

-----

<a id="model-experience"></a>
## Model Experience

None, as the shell fills editable drafts and adds no automatic context to requests.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

- Project navigation is personal and local; the filesystem root belongs to the Host configuration in this checkout.
- Without the Host change stream, external edits may take up to 15 seconds to appear.
- `@` references come from the existing workspace file source, so they cover the current conversation's workspace rather than every project.
- External reads cover public feeds, public GitHub releases and permitted Feishu agenda and Minutes data. There is no Figma integration. The stage strip allows any order.
- Windows layout and public distribution are outside this personal Mac build's qualification.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
