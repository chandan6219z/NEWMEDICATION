import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateServingsLeft,
  calculateStockPercent,
  compareScheduledTimes,
  formatServingLabel,
  formatTimeDisplay,
  getGreeting,
  getInitials,
  getStockStatus,
  normalizeTimeTo24h,
  validateMedicationForm,
  validateResidentForm,
} from './medicationLogic';

test('stock status classifies healthy, low, and out of stock thresholds', () => {
  assert.equal(getStockStatus(30, 1), 'healthy');
  assert.equal(getStockStatus(6, 1), 'healthy');
  assert.equal(getStockStatus(5, 1), 'low');
  assert.equal(getStockStatus(1, 1), 'low');
  assert.equal(getStockStatus(0, 1), 'out_of_stock');
  // Multi-unit serving: 10ml left at 5ml/serving = 2 servings (low)
  assert.equal(calculateServingsLeft(10, 5), 2);
  assert.equal(getStockStatus(10, 5), 'low');
  // Less than 1 full serving remaining is out_of_stock
  assert.equal(calculateServingsLeft(4, 5), 0);
  assert.equal(getStockStatus(4, 5), 'out_of_stock');
});

test('stock percentage clamps safely between 0 and 100', () => {
  assert.equal(calculateStockPercent(15, 30), 50);
  assert.equal(calculateStockPercent(40, 30), 100);
  assert.equal(calculateStockPercent(-3, 30), 0);
  assert.equal(calculateStockPercent(10, 0), 0);
});

test('time normalization, formatting, and sorting work for 12h and 24h strings', () => {
  assert.equal(normalizeTimeTo24h('08:30 AM'), '08:30');
  assert.equal(normalizeTimeTo24h('12:00 AM'), '00:00');
  assert.equal(normalizeTimeTo24h('12:15 PM'), '12:15');
  assert.equal(normalizeTimeTo24h('07:45 PM'), '19:45');
  assert.equal(formatTimeDisplay('08:00'), '08:00 AM');
  assert.equal(formatTimeDisplay('20:30'), '08:30 PM');

  const times = ['20:00', '08:00', '13:30'];
  times.sort(compareScheduledTimes);
  assert.deepEqual(times, ['08:00', '13:30', '20:00']);
});

test('serving labels and greeting helpers format cleanly', () => {
  assert.equal(formatServingLabel(1, 'Tablets'), '1 tablet');
  assert.equal(formatServingLabel(2, 'Tablets'), '2 tablets');
  assert.equal(formatServingLabel(5, 'ml'), '5 ml');
  assert.equal(formatServingLabel(1, 'Drops'), '1 drop');
  assert.equal(getGreeting(8), 'Good Morning');
  assert.equal(getGreeting(14), 'Good Afternoon');
  assert.equal(getGreeting(19), 'Good Evening');
  assert.equal(getInitials('Mr. Arthur Pendelton'), 'AP');
});

test('form validators reject empty names, out-of-range ages, and negative stock', () => {
  const badRes = validateResidentForm({
    fullName: '',
    age: '10',
    roomNumber: '',
    emergencyContact: '',
    patientPin: '12',
  });
  assert.ok(badRes.fullName);
  assert.ok(badRes.age);
  assert.ok(badRes.roomNumber);
  assert.ok(badRes.emergencyContact);
  assert.ok(badRes.patientPin);

  const okRes = validateResidentForm({
    fullName: 'Clara Bennett',
    age: '79',
    roomNumber: '204',
    emergencyContact: '555-0192',
    patientPin: '4821',
  });
  assert.deepEqual(okRes, {});

  const badMed = validateMedicationForm({
    medicineName: '',
    scheduledTime: '08:00',
    unitsPerServing: '0',
    availableQuantity: '-5',
  });
  assert.ok(badMed.medicineName);
  assert.ok(badMed.unitsPerServing);
  assert.ok(badMed.availableQuantity);

  const okMed = validateMedicationForm({
    medicineName: 'Lisinopril 10mg',
    scheduledTime: '08:00',
    unitsPerServing: '1',
    availableQuantity: '30',
  });
  assert.deepEqual(okMed, {});
});
