# Project method and tools (#4)

**Method: Kanban**, on a GitHub Project, with the three milestones of the subject as fixed dates.

## Method

| | How we work |
| --- | --- |
| Board | [AREA 51](https://github.com/orgs/EpitechPGE3-2026/projects/694), with table, Kanban and roadmap views. Columns: Todo, In Progress, Needs Review, Done |
| Task | One GitHub issue, with a milestone and a MoSCoW priority (Must, Should, Could, Won't) |
| Milestones | M1 Plan (2026-11-30), M2 MVP (2026-12-21), M3 Final (2027-01-17) |
| Assignment | By scope: a member takes the issues of the part they work on, e.g. @gankkai404 takes most back-end issues. The rest is split between us in meetings |
| Meetings | Once or twice a week, online or hybrid |
| Review | Our rule: one approval from another member and green checks before merging into `dev` ([rules](../HOWTOCONTRIBUTE.md#pull-requests)) |
| Done | The issue is closed when its change reaches `main` through a pull request |

### Why it fits

- The subject already sets the delivery dates. A continuous flow of tasks between them needs no
  second calendar of sprints.
- Issues can be added, split or reordered at any time, as the project becomes clearer.
- Assigning by scope lets each member go deep in one part, and meetings balance the rest.
- MoSCoW priorities show what each milestone cannot do without.

## Tools

| Need | Tool | Why |
| --- | --- | --- |
| Tasks and planning | GitHub Issues, Milestones and Projects | Next to the code: a pull request closes its issue |
| Code and review | Git and GitHub pull requests | Changes and their reviews are in one place, and the history shows each member's work |
| Checks | GitHub Actions ([CI](ci.md)) | Lint, tests and build on every push, with the results on the pull request |
| Documentation and decisions | Markdown in `docs/`, decisions in `docs/adr/` | Versioned and reviewed with the code it describes |
| Communication | Discord, every day | Quick questions and answers between meetings |
| Design | Figma and Claude Design | Mockups the whole group can see and comment on |

For the design, one member (@PHILIPPEEwan) is in charge: they take inspiration from existing
websites, then send a mockup to the group for approval.
