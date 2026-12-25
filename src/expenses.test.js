import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCents, report, csv} from './expenses.js';

test('Turkish amounts and optional notes', () => {
  for (const value of ['2.450,50','2450.5','2450,50']) assert.equal(parseCents(value),245050);
  assert.equal(parseCents(''),null);
  assert.equal(parseCents('0'),0);
  for (const value of ['-1','12,345','foo']) assert.ok(Number.isNaN(parseCents(value)));
});

const rows = [
  {date:'2026-11-01', category:'Akü', cents:10050, note:'Garanti'},
  {date:'2026-12-20', category:'Akü', cents:null, note:'Garanti belgesi'},
  {date:'2026-12-21', category:'Bakım', cents:20000, note:'=1+1'}
];

test('Month and category totals exclude unpriced notes', () => {
  const result = report(rows,{search:''});
  assert.equal(result.total,30050);
  assert.equal(result.count,2);
  assert.deepEqual(result.months,[['2026-12',20000],['2026-11',10050]]);
  assert.deepEqual(result.groups,[['Bakım',20000],['Akü',10050]]);
});

test('Inclusive filters, Turkish search and CSV', () => {
  const {records} = report(rows,{start:'2026-11-01',end:'2026-12-20',category:'Akü',search:'GARANTİ'});
  assert.deepEqual(records,[rows[1],rows[0]]);
  assert.match(csv(records),/"100,50"/);
  assert.doesNotMatch(csv(records),/Bakım/);
  assert.match(csv(rows),/"'=1\+1"/);
});
