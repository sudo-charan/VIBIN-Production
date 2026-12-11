# Implemented backend and decisions

Migration: `supabase/migrations/20261208120000_activities_chat_safety.sql`
Tests: `supabase/tests/database/activities_chat_safety.test.sql` (pgTAP, 134 assertions)

The owner approved the recommended option for every open decision in `OPEN_PRODUCT_DECISIONS.md`. What the code does:

| ID   | Decision applied                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------------------ |
| P-01 | Cancelled and completed activities stay readable by id.                                                      |
| P-02 | The exact venue is visible to the host always, and to approved members only while the activity is published. |
| P-03 | Only the coarse area is public.                                                                              |
| P-04 | Title 3-100, description 1-5000, instructions up to 3000, capacity 1-500.                                    |
| P-05 | 12 categories (see `constants/categories.ts` and the seeded `activity_categories`).                          |
| P-09 | Blocks are stored and manageable but do not change shared activities or chat.                                |
| P-10 | Reports can target a user, an activity or a message.                                                         |
| P-12 | No featured ordering. Explore sorts by Soonest or Recently added.                                            |
| S-06 | Chat is persisted and polled (about every 5 seconds). No Realtime yet.                                       |
| S-10 | The app calls RPCs only. Clients have no table privileges except reading the category list.                  |

## Behaviour to know

- A published activity is frozen except reschedule, capacity and cancel. Drafts are fully editable.
- Joining locks the activity row, then the member row, so capacity cannot be oversold.
- Pending requests for activities that have started are closed lazily when lists are read (no scheduler).
- Limits: 10 activities per hour, 20 messages per minute, 10 reports per hour.
- Chat is open while published, read only for 7 days after completion, otherwise closed.

## Not built yet

Image upload and Storage, Realtime, push notifications, keyset pagination (lists return at most 200 discovery rows plus the caller's own, up to 500), outbox/worker, retention schedules, legal holds, a scheduler.

## Applying it

Review the migration, then run it as the `postgres` role (`supabase db push`). It creates the NOLOGIN role `vibin_activity_owner` and removes its temporary privileges at the end.
