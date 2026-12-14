# Mac mini host: offline-first (required)

**Status: core requirement** for the Mac mini host and HINDSIGHT.

## Goal

The Mac mini keeps salaryman working with no internet. When it reconnects,
it syncs and pushes automatically, with no manual steps.

## Requirements

1. **Local AI brain.** Ollama runs on the Mac mini with an open-weights model.
   PABLO AI and PABLO PRIME call it first, on localhost. They use cloud models
   only when online and when the task needs them.
2. **Local data.** During an outage, the Data Vault database on the Mac mini is
   the source of truth. Every change is also written to an outbox queue.
3. **Local code.** Keep committing to git locally while offline.
4. **Auto-reconnect job.** A launchd job runs every 5 minutes and checks for
   internet. If it is back online, the job:
   1. runs `git push`,
   2. replays the outbox to Render (PTU),
   3. fetches inbound Twilio messages missed during the outage,
   4. pulls remote changes,
   5. redeploys.

   Every sync is logged. Failed steps retry with backoff.
5. **Conflicts.** The Mac mini wins for data written during the outage. Anything
   both sides changed is flagged for review in PABLO PRIME.
6. **Offline comms.** Outgoing Twilio and WhatsApp texts and calls are queued
   until reconnect. During an outage, LoRa through the Cardputer PABLO DECK is
   the comms channel.
7. **Status.** The Office shows an OFFLINE / SYNCING / ONLINE indicator with the
   number of queued items.

## Rules

- Every outbox item has a unique idempotency ID, so a replay can safely run
  more than once.
- "Mac mini wins" applies only to writes made during an outage. Outside an
  outage, normal sync rules apply.
- On reconnect, the sync job fetches inbound Twilio messages missed while
  offline.
