import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compressionSavingsPercent,
  computeTargetVideoBitrate,
  estimateDataUrlBytes,
  filterReports,
  filterReportsByDateRange,
  fitDimensions,
  formatBytes,
  generateReferenceId,
  hasAnyReportContent,
  sanitizeFileName,
  sortReportsByNewest,
  validateIncidentForm,
} from './incident';
import type { IncidentReport } from '../types';

test('validateIncidentForm treats employee entry fields as optional and checks format when filled', () => {
  const emptyErrs = validateIncidentForm({
    empName: '',
    empId: '',
    department: '',
    mobileNo: '',
    location: '',
    machineName: '',
    description: '',
  });
  assert.deepEqual(emptyErrs, {});
  assert.equal(
    hasAnyReportContent(
      {
        empName: '',
        empId: '',
        department: '',
        mobileNo: '',
        location: '',
        machineName: '',
        description: '',
      },
      false
    ),
    false
  );
  assert.equal(
    hasAnyReportContent(
      {
        empName: '',
        empId: '',
        department: '',
        mobileNo: '',
        location: '',
        machineName: '',
        description: '',
      },
      true
    ),
    true
  );

  const badFormatErrs = validateIncidentForm({
    empName: '',
    empId: 'bad id!',
    department: '',
    mobileNo: '12345',
    location: '',
    machineName: '',
    description: '',
  });
  assert.equal(badFormatErrs.empName, undefined);
  assert.ok(badFormatErrs.empId);
  assert.equal(badFormatErrs.department, undefined);
  assert.ok(badFormatErrs.mobileNo);
  assert.equal(badFormatErrs.location, undefined);
  assert.equal(badFormatErrs.machineName, undefined);
  assert.equal(badFormatErrs.description, undefined);
});

test('validateIncidentForm passes valid employee submission and partial edits', () => {
  const errs = validateIncidentForm({
    empName: 'Rohan Sharma',
    empId: 'EMP-2041',
    department: 'Extrusion',
    mobileNo: '9876543210',
    location: 'Plant 2 Line B',
    machineName: 'Extruder EX-04',
    description: 'Water leak spotted near loading bay gate 3.',
  });
  assert.deepEqual(errs, {});

  const partialErrs = validateIncidentForm({
    empName: '',
    empId: '',
    department: '',
    mobileNo: '',
    location: 'Plant 2',
    machineName: '',
    description: '',
  });
  assert.deepEqual(partialErrs, {});
});

test('fitDimensions and video bitrate stay within safe bounds', () => {
  assert.deepEqual(fitDimensions(4000, 3000, 1280), { width: 1280, height: 960 });
  assert.deepEqual(fitDimensions(800, 600, 1280), { width: 800, height: 600 });
  assert.ok(computeTargetVideoBitrate(8, 300_000) >= 120_000);
  assert.ok(computeTargetVideoBitrate(2, 300_000) <= 550_000);
});

test('byte helpers compute accurate savings and labels', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.00 MB');
  assert.equal(compressionSavingsPercent(1_000_000, 180_000), 82);
  assert.equal(compressionSavingsPercent(500, 600), 0);
  assert.equal(estimateDataUrlBytes('data:image/jpeg;base64,AAAA'), 3);
});

test('generateReferenceId and sanitizeFileName honor schema patterns', () => {
  assert.match(generateReferenceId(42), /^INC-000042$/);
  assert.equal(sanitizeFileName('site photo (1)@home.jpg'), 'site photo _1_home.jpg');
});

test('filterReports and filterReportsByDateRange cover new fields and export bounds', () => {
  const sample: IncidentReport[] = [
    {
      id: '1',
      deviceKey: 'a'.repeat(64),
      deviceLabel: 'Chrome on Android',
      referenceId: 'INC-100001',
      empName: 'Asha Verma',
      empId: 'EMP-101',
      department: 'Extrusion',
      mobileNo: '9876500001',
      location: 'Bay 1',
      machineName: 'Coiler C-02',
      description: 'Loose railing on stairwell B',
      status: 'Working',
      hasMedia: false,
      mediaKind: 'none',
      mediaName: '',
      originalBytes: 0,
      compressedBytes: 0,
      createdAt: new Date('2026-01-05T10:00:00Z'),
      updatedAt: null,
    },
    {
      id: '2',
      deviceKey: 'a'.repeat(64),
      deviceLabel: 'Chrome on Android',
      referenceId: 'INC-100002',
      empName: 'Karan Mehta',
      empId: 'EMP-202',
      department: 'Maintenance',
      mobileNo: '9876500002',
      location: 'Plant 2',
      machineName: 'Extruder EX-04',
      description: 'Exit light flickering in corridor',
      status: 'Resolved',
      hasMedia: true,
      mediaKind: 'image',
      mediaName: 'light.jpg',
      originalBytes: 900000,
      compressedBytes: 120000,
      createdAt: new Date('2026-01-15T10:00:00Z'),
      updatedAt: null,
    },
  ];
  assert.equal(filterReports(sample, 'Resolved', '').length, 1);
  assert.equal(filterReports(sample, 'Working', '').length, 1);
  assert.equal(filterReports(sample, 'All', 'coiler')[0].id, '1');
  assert.equal(filterReports(sample, 'All', 'maintenance')[0].id, '2');
  assert.equal(filterReports(sample, 'Submitted', 'corridor').length, 0);
  assert.equal(sortReportsByNewest(sample)[0].id, '2');
  assert.equal(filterReportsByDateRange(sample, '2026-01-01', '2026-01-10').length, 1);
  assert.equal(filterReportsByDateRange(sample, '2026-01-01', '2026-01-31').length, 2);
  assert.equal(filterReportsByDateRange(sample, '2026-02-01', '2026-02-28').length, 0);
});
