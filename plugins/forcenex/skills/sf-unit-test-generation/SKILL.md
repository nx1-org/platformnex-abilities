---
name: sf-unit-test-generation
description: Writes Apex test classes that prove behaviour with real assertions, creating their own test data, covering single and bulk records, negative cases and restricted-user access, and reports coverage honestly. Use when Apex needs tests, when coverage is below the deployment threshold, or when existing tests have no assertions or use SeeAllData.
metadata:
  id: SF-QA-027
  version: 0.1.0
  owner: unassigned
  practice: salesforce
  extends: harness-verify:test-driven-development
  risk-tier: T2
  authority: write-branch
  human-gate: senior-salesforce-engineer, qa-lead
  data-classes: internal
  policies: secure-sdlc-and-change-management
---

# Apex unit test generation

## Overview

Salesforce requires at least 75% Apex code coverage to deploy to production, but coverage is the floor, not the goal. A test that runs code without asserting the result proves nothing. Tests are written from the acceptance criteria, so they show the behaviour the client asked for.

## When to Use

- New or changed Apex needs tests
- Coverage is below 75%, or a trigger has no coverage
- Existing tests have no assertions, depend on org data or are flaky

## Process

1. Read the class under test, its acceptance criteria and any existing tests.
2. Create test data in the test, using a `@TestSetup` method or a test data factory the org already has. Never use `@isTest(SeeAllData=true)`; never rely on records that exist in an org.
3. Write tests for:
   - The happy path for one record
   - **Bulk**: 200 records, to prove no limits are hit
   - **Negative**: invalid input, missing data, expected exceptions
   - **Access**: run as a user without the permission (`System.runAs`) and assert they cannot see or change what they should not
   - **Async**: wrap Queueable, future or batch calls in `Test.startTest()` and `Test.stopTest()`
   - **Callouts**: use `HttpCalloutMock`; never call real endpoints
4. Assert specific outcomes: field values, record counts, error messages. Each test has a clear name that says what it proves.
5. Commit the tests to the feature branch. Do not deploy.
6. Report the coverage only if you saw a test run result; otherwise say coverage is **not measured**.

## Verification

- [ ] No `SeeAllData=true`; all data created in the test
- [ ] Bulk, negative and restricted-user tests exist
- [ ] Every test asserts a specific outcome
- [ ] No real callouts
- [ ] Coverage is reported from a real run, or marked not measured
