<!-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com> -->
<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->

# Security policy

## Supported versions

Only the latest release of each driver receives security fixes. There
is no backport promise for older 1.0.x tags.

## Reporting a vulnerability

Report privately, not in a public issue:

- GitHub private vulnerability reporting on this repository
  (Security tab → "Report a vulnerability"), or
- email to saimonflor@gmail.com with "collyrida security" in the
  subject.

Please include the driver and version, a minimal reproduction, and
what the impact is. You should get an acknowledgement within a week.
Fixes land as a new patch release of both drivers, and the changelog
names the issue once it is public.

## Scope notes

Collyrida is a pacing library. The failures that matter most here are
silent ones: an input that makes pacing report no delay, a count that
poisons the accounting, a declaration that buys past a fence. Reports
of that shape — with a measured reproduction — are especially
welcome; three were found by seeded probes in the 1.0.2 cycle and are
recorded in the changelog.
