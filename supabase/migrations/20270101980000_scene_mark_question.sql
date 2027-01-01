-- 피드백 평가에 「질문」을 더한다(2027-01-01 사용자 결정). 앞의 두 값은 그대로다.
alter table public.scenes drop constraint if exists scenes_mark_check;
alter table public.scenes add constraint scenes_mark_check check (mark in ('', '잘한 점', '아쉬운 점', '질문'));
