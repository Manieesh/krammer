# Krammer Database Schema Audit

**Audit scope:** source-code schema and query review on `fix/vscode-port-forwarding-cors`  
**Status:** design audit only; no production database records or collections were changed.

## Executive summary

Krammer currently has six Mongoose models:

- `User` → `users`
- `Organisation` → `organisations`
- `Device` → `devices`
- `DeviceCommand` → `devicecommands`
- `IncomingReply` → `incomingreplies`
- `FirmwareDeployment` → `firmwaredeployments`

The current structure is a reasonable starting point for organisation, account, device, command, reply, and firmware-plan data. It does not yet provide dedicated persistence models for telemetry samples, alarm occurrences, general device events, SMS delivery attempts, or administrative audit events.

MongoDB stores BSON documents in collections (not relational rows and columns). Each collection should have a clear ownership boundary and query/index strategy.

## 1. Existing collections and responsibilities

| Collection | Current responsibility | Assessment |
|---|---|---|
| `organisations` | Organisation name/status, account count, encrypted gateway settings | Appropriate organisation-level record |
| `users` | Identity, role, organisation membership, authentication and account status | Appropriate; sensitive authentication fields are excluded from normal reads |
| `devices` | Device identity, SIM, firmware, online/open state, valve limits and daily counters, four alarm configurations | Appropriate for current configuration/state; avoid putting growing event histories here |
| `devicecommands` | Command request, payload/parameters, actor/device snapshots, lifecycle status and timestamps | Appropriate command ledger; some redundant snapshots are deliberate historical context |
| `incomingreplies` | Provider reply, SIM/correlation matching, raw response and match status | Appropriate inbound message ledger |
| `firmwaredeployments` | Firmware version, URL/hash, creator, notes and pending/cancelled deployment state | Appropriate deployment-plan record; does not establish successful hardware installation |

## 2. Field and integrity findings

### Organisations and users

- Organisation name/status and account counter are stored on the organisation.
- User records hold organisation reference, role, email, password hash, Google identity, verification/reset token hashes and account status.
- `Organisation.userAccountCount` and `User.managedUserCount` represent overlapping count concepts. Confirm whether `managedUserCount` is still used; otherwise plan to deprecate it after checking existing data and code references.
- Organisation creation currently inserts an `apiKeyFingerprint` property directly through the native collection API, but that property is not declared in the Organisation Mongoose schema. Confirm whether it is still needed and either define it with a clear purpose or remove it in a controlled migration.
- User email is unique; Google ID is sparse unique. Organisation and role/status indexes support common filters.

### Devices

- Serial ID is stored as `hardwareId`; SIM is stored as `sim`.
- Organisation-scoped unique compound indexes exist for `(organisationId, hardwareId)` and `(organisationId, sim)`.
- Device configuration includes current valve state, firmware string, online flag, Night Mode, daily open/close limits and counters.
- Four alarm configurations are embedded in the device document. This is acceptable because the slots are bounded and form part of current device configuration.
- Do not embed an unbounded history of alarm triggers or telemetry samples in this document.
- The schema allows legacy hardware IDs up to 40 characters while API create/update validation enforces exactly 10 alphanumeric characters. Existing legacy values should be inventoried before any tightening migration.

### Commands and replies

- Command records store organisation/device references, device/serial/name and actor snapshots, command type/payload, parameters, status, provider correlation, simulation/provider metadata and lifecycle timestamps.
- Command history is intentionally retained after a device is deleted. Keep this retention behaviour.
- `providerCorrelationId` is indexed but not unique. Before adding uniqueness, check historical empty values and duplicate values. A partial unique index for non-empty correlation IDs may be appropriate after cleanup.
- `DeviceCommand` has both current lifecycle statuses and legacy status strings. Do not remove legacy enum values until existing records and all code consumers are checked and migrated.
- The route writes a `transport` property to command records, but `transport` is not declared in the strict Mongoose schema. It may be discarded by Mongoose. Decide whether it is required; if so, add a validated field and backfill/verify it.
- Incoming reply provider message ID is unique, which supports duplicate webhook protection.
- Incoming replies retain unmatched messages for Super Admin review. Preserve this behaviour.
- Reply matching uses SIM plus correlation ID (or a single pending command when no correlation ID exists). Keep correlation and SIM indexes aligned with this access pattern.

### Firmware

- Firmware deployment plans have organisation/device references, version, URL, SHA-256, creator, status and notes.
- Current statuses are `pending_hardware_integration` and `cancelled`. This is a plan record, not proof of successful firmware delivery or installation.
- A separate device-reported firmware/acknowledgement event will be needed when physical integration is available.

## 3. Recommended target collections

| Collection | Purpose | Suggested key fields |
|---|---|---|
| `telemetry` (time-series) | Sensor/health samples over time | `timestamp`, `organisationId`, `deviceId`, `metrics`, `source`, `simulated` |
| `alarmevents` | Each alarm trigger, clear, acknowledgement or failure | `organisationId`, `deviceId`, `alarmNumber`, `eventType`, `occurredAt`, `payload`, `source` |
| `deviceevents` | Connection changes, state reports and device lifecycle events | `organisationId`, `deviceId`, `eventType`, `occurredAt`, `details` |
| `smsdeliveries` | Outbound provider attempts and delivery receipts, separate from controller command semantics | `organisationId`, `deviceId`, `commandId`, `provider`, `providerMessageId`, `status`, timestamps |
| `auditlogs` | Administrative/security-sensitive changes | `organisationId`, `actorUserId`, `action`, `targetType`, `targetId`, `occurredAt`, redacted `changes` |
| `firmwaredeployments` | Continue using current model for deployment plan/history | Existing fields plus future hardware acknowledgement fields when supported |

Do not create empty collections just to match this list. Create each model when the corresponding feature is implemented and has a real source of data.

## 4. Index and scale recommendations

1. Keep tenant scope (`organisationId`) in every organisation-owned operational record and query.
2. Telemetry: use a MongoDB time-series collection with `timestamp` as the time field and a compact metadata object containing organisation/device identity. Choose retention only after agreeing the required history and checking the Atlas tier.
3. Alarm events: index `(organisationId, deviceId, occurredAt desc)` and `(organisationId, status, occurredAt desc)` if status-based queries are used.
4. Device events: index `(organisationId, deviceId, occurredAt desc)`.
5. SMS delivery: index `(organisationId, createdAt desc)`, plus provider message ID with uniqueness only if the provider guarantees global uniqueness.
6. Audit logs: index `(organisationId, occurredAt desc)` and `(actorUserId, occurredAt desc)`; do not place secrets, passwords, PINs, tokens or full gateway credentials in audit payloads.
7. Keep command history paginated and bounded. Existing endpoints already limit results; preserve this behaviour.
8. Review query plans and real document counts before adding more indexes. Every index increases write and storage cost.

## 5. Safe migration plan

### Phase 0 — inventory and backup (required before changes)
- Export or snapshot the Atlas database.
- Record collection names, document counts, indexes, validators, and approximate storage sizes.
- Sample documents from every collection, redacting secrets and personal data.
- Find duplicate SIMs/serial IDs, empty or duplicate correlation IDs, legacy command statuses, and missing tenant references.
- Confirm whether `apiKeyFingerprint`, `managedUserCount`, and command `transport` are used anywhere else.

### Phase 1 — low-risk schema consistency
- Resolve the undeclared `transport` field if it is needed.
- Resolve organisation counter duplication and the undeclared `apiKeyFingerprint` property.
- Add/adjust indexes only after checking existing data for conflicts.
- Keep backward-compatible reads while legacy command statuses and hardware IDs exist.

### Phase 2 — event collections
- Introduce alarm/device event models only when their write paths are ready.
- Keep current alarm configuration in `devices`; write event history to `alarmevents`.
- Keep current device state in `devices`; write state transitions to `deviceevents`.
- Do not backfill invented events from current state. Historical event data can only be migrated when a trustworthy source exists.

### Phase 3 — telemetry and delivery tracking
- Introduce time-series telemetry only after the real telemetry payload, units, sampling frequency, and retention requirement are defined.
- Introduce `smsdeliveries` when the actual Airtel IQ send/receipt contract is integrated. Current Airtel provider behaviour is not a live delivery integration.
- Maintain the distinction between simulated and real provider/device data.

### Phase 4 — verification and rollout
- Test migrations on a restored staging copy.
- Verify counts, references, indexes, tenant isolation, command history, reply matching and quota behaviour.
- Deploy additive schema changes first, then application reads/writes, then optional backfills.
- Keep rollback scripts and backups until production verification is complete.

## 6. Data governance rules

- Never store secrets, raw passwords, PINs, access tokens or full gateway credentials in logs.
- Keep organisation isolation in every read/update/delete query.
- Store timestamps as BSON Date values in UTC; convert to India local time only for display and business rules.
- Mark all simulated commands, replies, telemetry and device events clearly.
- Use bounded payload sizes and avoid unbounded arrays in device documents.
- Define retention separately for telemetry, operational events, command history, incoming replies and security audit logs.
- Do not automatically delete command/audit records without an approved retention policy.

## 7. Audit limitations and next inputs

This audit reviews the repository's current Mongoose models and application code. It does **not** connect to the user's MongoDB Atlas database and therefore cannot verify actual live collection names, document counts, existing indexes, malformed records, or production data quality.

Before writing migrations or changing live collections, collect a redacted Atlas inventory (collection names, counts, indexes and representative documents with credentials/tokens removed). No database schema or existing records have been changed by this audit.
