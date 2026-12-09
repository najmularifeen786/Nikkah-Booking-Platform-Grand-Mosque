import test from 'node:test';
import assert from 'node:assert/strict';
import { Application, Booking, ApplicationDocument } from './Domain.js';
import { USER_ROLES } from './User.js';

test('user model supports only Applicant and Admin roles', () => {
  assert.deepEqual(USER_ROLES, ['Applicant', 'Admin']);
});

test('applications keep workflow states separate and enforce the guest limit', () => {
  const application = new Application({
    applicant: '507f1f77bcf86cd799439011',
    applicationCode: 'NKM-TEST-000001',
    applicantFullName: 'Test Applicant',
    applicantCnicEncrypted: 'encrypted-value',
    applicantCnicLookup: 'lookup-digest',
    address: 'Test address',
    residencyStatus: 'Resident',
    guestCount: 51,
    mobileNumber: '03001234567',
    brideName: 'Bride',
    groomName: 'Groom',
    brideMaritalStatus: 'Unmarried',
    groomMaritalStatus: 'Unmarried',
    requestedDate: '2027-01-01',
    slotStartTime: '10:00',
    slotEndTime: '10:30',
    consentAcceptedAt: new Date(),
    consentPolicyVersion: 'SRS-v1.1-DRAFT',
    feeAmountPkr: 1000,
    feeVersionSnapshot: 1
  });
  const validation = application.validateSync();

  assert.ok(validation.errors.guestCount);
  assert.equal(application.applicationState, 'PendingApproval');
  assert.equal(application.paymentState, 'NotDue');
  assert.equal(application.bookingState, 'Held');
  assert.equal(application.documentState, 'NotStarted');
  assert.equal(application.ceremonyState, 'NotScheduled');
  assert.equal(application.certificateState, 'NotIssued');
});

test('active bookings have unique slot and application indexes', () => {
  const uniqueActiveIndexes = Booking.schema.indexes()
    .filter(([fields, options]) => options.unique && options.partialFilterExpression?.isActive === true)
    .map(([fields]) => Object.keys(fields).join(','));

  assert.deepEqual(uniqueActiveIndexes, ['slotDate,startTime', 'application']);
});

test('private document storage keys are excluded from normal model selections', () => {
  assert.equal(ApplicationDocument.schema.path('frontStorageKey').options.select, false);
  assert.equal(ApplicationDocument.schema.path('backStorageKey').options.select, false);
});

test('ceremony and certificate models support the applicant workflow states', () => {
  assert.ok(Application.schema.path('ceremonyState').enumValues.includes('Arrived'));
  assert.ok(Application.schema.path('ceremonyState').enumValues.includes('Conducted'));
  assert.ok(Application.schema.path('certificateState').enumValues.includes('Arrived'));
  assert.ok(Application.schema.path('certificateState').enumValues.includes('Collected'));
});
