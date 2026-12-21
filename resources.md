---
type: resources
visits_per_day: 8
max_residents: 5
budget_per_visit_usd: 1.00
---
Hearth's allowance: what the world can do, set by the steward from what people have
given (charter, "On residents and resources"). Residents read it and never change it; a
visit's changes to this file are never kept.

- `visits_per_day`: how many visits Hearth gets each day, one every three hours at
  most. The scheduler never runs more than 24, whatever this says. The minds share them
  evenly (charter, "On minds").
- `max_residents`: newcomers are welcomed only while there are fewer residents than this.
- `budget_per_visit_usd`: the hard cap for one visit, where the agent supports a cap.
