import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const sql = readFileSync('supabase/migrations/20270101950000_suggestions.sql', 'utf8');

test('SQL — 익명 건의는 번호도 이름도 시각도 남기지 않는다', () => {
  assert.match(sql, /check \(not anon or \(num is null and name is null\)\)/);
  assert.match(sql, /case when a then null else me end, case when a then null else/);
  assert.doesNotMatch(sql, /created_at/);
});

test('SQL — 건의는 직접 읽을 수 없고 로그인한 계정만 등록한다', () => {
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.suggestions from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.add_suggestion\(text, boolean\) to authenticated;/);
  assert.match(sql, /revoke execute on function private\.suggestion_mail_due\(timestamptz\) from public, anon, authenticated;/);
});
