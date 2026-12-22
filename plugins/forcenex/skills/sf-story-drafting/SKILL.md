---
name: sf-story-drafting
description: Drafts Salesforce user stories from approved requirements, each linked to its requirement IDs, sized small enough for one sprint and flagged where scope or design is unclear. Use when turning a requirements baseline into backlog stories or epics for a Salesforce build, or when a story needs splitting or rewriting.
metadata:
  id: SF-DISC-005
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: harness-define:spec-driven-development
  risk-tier: T1
  authority: propose
  human-gate: business-analyst, client-product-owner
  data-classes: internal, confidential
  policies: ai-acceptable-use-policy
---

# Salesforce story drafting

## Overview

A story describes one change a user will notice, for one persona, linked to the requirements it delivers. Stories are drafts until the client product owner accepts them. Acceptance criteria come from sf-acceptance-criteria, which you can run straight after this skill.

## When to Use

- Approved requirements exist and the backlog needs stories
- A story is too large, vague or mixes personas
- Building epics for a release

## Process

1. Use approved requirements only. If a requirement is Draft, draft the story but mark it **Blocked: requirement not approved**.
2. Write each story as "As a <persona>, I want <capability>, so that <outcome>". Use the client's persona names (for example "branch onboarding officer"), not generic ones.
3. Link each story to one or more requirement IDs. Every approved requirement should end up in at least one story; list any that are not.
4. Keep stories small: one object or process change, or one screen. Split a story that needs a data model change, automation and a report into separate stories.
5. Add a short "Salesforce notes" line: the objects, fields, Flows or permissions likely affected. Say these are hints for design, not decisions.
6. Flag anything that looks outside the SOW for sf-sow-variance-check.
7. Group stories into epics only if the requirements suggest a natural grouping.

## Output

A list of stories: ID (`S-001`, ...), title, story statement, requirement links, Salesforce notes, status (Draft or Blocked). Then a coverage line: requirements with no story.

## Verification

- [ ] Every story links to at least one requirement ID
- [ ] Every approved requirement is covered, or listed as not covered
- [ ] No story mixes personas or spans several unrelated changes
- [ ] Stories based on unapproved requirements are marked Blocked
- [ ] All stories are marked Draft for the product owner
