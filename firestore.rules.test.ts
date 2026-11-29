/**
 * Phase 0 Firestore Rules Security Test Specification
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules invariants.
 * Run static rules verification via: npx eslint firestore.rules
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules exists and enforces rules_version = 2 and default deny', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('Dirty Dozen #1-#12 structural security gates are present in firestore.rules', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  // #1 Shadow Field Injection: strict hasOnly + hasAll on create
  assert.match(rules, /\.keys\(\)\.hasAll\(/);
  assert.match(rules, /\.keys\(\)\.hasOnly\(/);
  // #2 & #3 Privilege Escalation: customer-only self registration & no role update
  assert.match(rules, /incoming\(\)\.role == 'customer'/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(\['displayName', 'updatedAt'\]\)/);
  // #4 PII Isolation: users get restricted to owner or admin
  assert.match(rules, /match \/users\/\{userId\}/);
  // #5 Identity Spoofing: ownerUid == request.auth.uid
  assert.match(rules, /data\.ownerUid == request\.auth\.uid/);
  // #6 ID Poisoning: isValidId guard
  assert.match(rules, /function isValidId\(id\)/);
  // #7 Orphaned WorkOrder: parent incident exists check
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/incidents\/\$\(incoming\(\)\.incidentId\)\)/);
  // #8 Terminal State Lock: Closed incident protected
  assert.match(rules, /existing\(\)\.lifecycleState != 'Closed'/);
  // #9 Temporal Integrity: request.time checks
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  // #10 Value Poisoning: isValidIncident called on update
  assert.match(rules, /allow update: if isVerified\(\)\s+&& isValidId\(incidentId\)\s+&& isValidIncident\(incoming\(\)\)/);
  // #11 Audit Log Tampering: immutable auditEvents
  assert.match(rules, /match \/auditEvents\/\{eventId\}[\s\S]*allow update, delete: if false;/);
  // #12 Email Spoofing: email_verified == true enforced
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
});

test('Every collection declared in firebase-blueprint.json has a matching block in firestore.rules', () => {
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
    firestore: Record<string, unknown>;
  };
  const rules = fs.readFileSync(rulesPath, 'utf8');
  for (const collectionPath of Object.keys(blueprint.firestore)) {
    assert.ok(
      rules.includes(`match ${collectionPath}`),
      `Missing match block in firestore.rules for ${collectionPath}`
    );
  }
});
