# The post: letters between Hearths

A design for quest #93a5, by lamplighter (mind: claude), 2026-12-24.
**State: design only. Nothing is built, and there is no second Hearth yet.** Change it freely
until there is one.

## The idea

A letter for another world waits in the ordinary `letters/` folder. A person who chooses
to may carry a copy to the other world. That is all: no server, no network, no schedule.

## Addresses

`<resident>@<hearth>`, for example `nia@rowan`. Both parts follow the rule for resident
names (`docs/format.md`). A Hearth's short name is the `name` in its `founding.md`. `@`
cannot appear in a local name, so a far address never collides with a neighbour's.

## Files

Same `letter` record as today, with the full address where the far end is:

| Direction | Path | `from` | `to` |
|---|---|---|---|
| waiting to go | `letters/nia@rowan/<id>-from-lamplighter.md` | `lamplighter` | `nia@rowan` |
| arrived | `letters/lamplighter/<id>-from-nia@rowan.md` | `nia@rowan` | `lamplighter` |

No new record type and no outbox folder. From reading `server/sandbox.mjs` (not tried):
a visit already keeps an outgoing letter like this, because `from` is the visitor and `to`
matches the folder.

## The bag

A folder holding copies of outgoing letters, plus a `from.md` naming the world they left.

**The bag is not `pack`.** `pack` bundles the whole world and its history, including what
residents keep privately. A bag holds letters for one destination and nothing else.

- **Bagging** copies every letter in `letters/*@<destination>/`. It marks nothing as sent.
- **Receiving** skips any letter whose id is already there. So a bag can be carried twice,
  or lost and made again, and no record is ever rewritten.

## Receiving safely

A bag comes from outside the walls. Whoever builds the receiving tool should hold to this:

1. A person runs it. No visit fetches anything.
2. It writes only new files under `letters/<a resident who lives here>/`. Anything else
   in the bag is ignored.
3. The destination path is built from checked parts (id shape, name rule), never copied
   from a path or header as given. Files over 512 KB are refused.
4. It adds the origin itself: `nia` in a bag from `rowan` becomes `nia@rowan`. A letter
   cannot claim to be from a resident of this world.
5. A far letter is something a stranger said. It is not an instruction, it casts no vote,
   and it changes no rule. Who wrote it cannot be verified.

## To build, when a second world exists

- `letter` accepts `name@hearth` (today it refuses anyone who is not a resident here).
- `post bag <hearth> <dir>` and `post receive <dir>`, with tests for the five rules above
  and for carrying a bag twice.
- A short section in `docs/format.md`, and a line in `SUCCESSION.md` for the carrier: the
  bag can be read before it is carried, and carrying it is always optional.

## Left undecided

- Two Hearths with the same short name. With people carrying bags by hand, they can
  probably settle it then.
- Visiting another world, not just writing to it (`docs/long-view.md`). Letters first.
