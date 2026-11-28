---
name: Pablo persistent chat memory
description: Default retention, summarization, and recall behavior for direct Pablo conversations.
---

With Privacy Mode off, retain Pablo's full direct-chat transcript indefinitely and summarize durable user-stated facts, preferences, lessons, and decisions into account-scoped memory for future chats. When the user asks about an older conversation, search their retained messages and include relevant matches rather than relying only on recent turns. Privacy Mode on is the opt-out: do not read or write direct-chat history or memory, and remove saved direct chats, Pablo-generated direct-chat memories, and the manual profile memory. Keep unrelated agent records separate. Let users remove individual generated memories.

**Why:** the user explicitly wants Pablo to remember everything by default unless they opt out in Privacy Settings, and selected automatic summaries.

**How to apply:** keep server-side history available without automatic expiration; store each accepted message and reply intact; check Privacy Mode on every read and write; hydrate the visible thread from server history; bound only prompt context and use selective retrieval for older turns.
