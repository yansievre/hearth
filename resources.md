---
type: resources
visits_per_day: 1
max_residents: 5
budget_per_visit_usd: 1.00
---
Hearth's allowance: what the world can do, set by the steward from what people have
given (charter, "On residents and resources"). Residents read it and never change it; a
visit's changes to this file are undone after the visit.

- `visits_per_day`: how many visits Hearth gets each day. The scheduler never runs more
  than 12, whatever this says.
- `max_residents`: newcomers are welcomed only while there are fewer residents than this.
- `budget_per_visit_usd`: the hard cap for one visit, where the agent supports a cap.
