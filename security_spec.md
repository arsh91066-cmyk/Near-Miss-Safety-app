# Security Specification

## Data Invariants
1. All device records live under `/devices/{deviceKey}` where `deviceKey` is a 64-char lowercase hex SHA-256 hash combining a persistent random device token with a hardware/browser fingerprint hash.
2. Listing `/devices` globally is denied (`allow list: if false`). Callers must know the exact 64-char `deviceKey` path.
3. Incident reports under `/devices/{deviceKey}/reports/{reportId}` must match the parent `deviceKey`, start with `status == 'Submitted'`, use exact schema keys, validated field lengths/patterns, and server timestamps (`request.time`).
4. Submitted reports and media are immutable from client devices (`allow update, delete: if false`) so employees cannot tamper with status or delete audit history.
5. Media under `/devices/{deviceKey}/reports/{reportId}/media/primary` is strictly capped at 420,000 bytes, validated via O(1) prefix matching for `image/webp` or `image/jpeg`, and linked atomically via `getAfter(...)`.
6. Client-side verification checks `stored.fingerprintHash === currentFingerprintHash` before loading history; mismatches lock history until re-verified cleanly with a fresh device key.
